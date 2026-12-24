// Connecting ListenBrainz and Last.fm on the account page, with made-up ones behind the server. Nothing here
// ever opens a page of theirs.
import assert from 'node:assert/strict';
import { after } from 'node:test';
import { LASTFM, scrobblers } from '../../server/tests/scrobblers.js';
import { suite } from './device.js';
import { row, until } from './steps.js';

const made = await Promise.all([scrobblers(), scrobblers()]);
after(() => made.forEach((m) => m.close()));

const focused = (a, what) => a.page.waitForFunction((what) => { const e = document.activeElement; return [e.labels?.[0]?.textContent, e.textContent].some((t) => t?.trim().startsWith(what)); }, what);
const named = (a, name) => a.page.locator('.rows .row', { hasText: name }).textContent();
const toast = (a, text) => a.page.getByText(text, { exact: true }).waitFor();
const press = (a, name) => a.page.getByRole('button', { name, exact: true }).click();
// four minutes, all heard, a moment from now: it counts for both, and is over
const play = (title) => ({ at: Date.now(), song: 'airbag00000', title, artist: 'Radiohead', album: 'OK Computer', disc: 'MPREb_okcomp', ms: 240_000, heard: 240_000 });
const send = async (s, person, title) => {
  const me = s.call.as(person), user = (await me('/api/home')).data.user.id;
  assert.equal((await me('/api/plays', { method: 'POST', body: { user, plays: [play(title)] } })).status, 200);
};

suite('scrobbling', (it) => [
  it('ListenBrainz is connected with a token, pauses with the history and is disconnected', async ({ s, on }) => {
    const [lb] = made, ada = await s.member('Ada'), a = await on({ as: ada, at: '/account' }), { keyboard } = a.page;
    assert.equal(await a.page.locator('.rows .row', { hasText: 'Last.fm' }).count(), 0, 'this server has no key for it');
    await row(a, 'ListenBrainz'); await focused(a, 'User token');
    await keyboard.type('not-a-token-they-know'); await keyboard.press('Enter');
    await a.page.getByRole('alert').getByText('ListenBrainz doesn’t know that token').waitFor();
    await a.page.getByLabel('User token').fill('token-ada'); await a.page.getByLabel('User token').press('Enter');
    await toast(a, 'Connected to ListenBrainz'); await focused(a, 'ListenBrainz');
    assert.equal(await named(a, 'ListenBrainz'), 'ListenBrainz ada_lb');
    assert.ok(!(await a.page.content()).includes('token-ada'));
    await a.page.getByText('For Replay, your mixes and scrobbling').waitFor();
    await row(a, 'ListenBrainz'); await focused(a, 'Keep it');
    assert.equal(await a.page.getByRole('link', { name: 'ada_lb' }).getAttribute('href'), 'https://listenbrainz.org/user/ada_lb');
    await row(a, 'Clear history'); await a.page.getByText('What was scrobbled elsewhere stays there.', { exact: false }).waitFor();

    await a.page.getByRole('switch', { name: 'Remember what I play' }).click();
    await until(async () => await named(a, 'ListenBrainz') === 'ListenBrainz Paused');
    await row(a, 'ListenBrainz'); await a.page.getByText('Nothing is scrobbled while Remember what I play is off.').waitFor();
    await a.page.getByRole('switch', { name: 'Remember what I play' }).click();
    await until(async () => await named(a, 'ListenBrainz') === 'ListenBrainz ada_lb');

    await send(s, ada, 'Airbag'); await until(() => lb.plays.length === 1);
    delete lb.users['token-ada']; await send(s, ada, 'Lucky'); // taken back over there
    await until(async () => (await s.call.as(ada)('/api/scrobbling')).data.listenbrainz.refused);
    await a.page.reload(); await a.page.locator('.rows .row').first().waitFor();
    assert.equal(await named(a, 'ListenBrainz'), 'ListenBrainz Stopped');
    await row(a, 'ListenBrainz'); await a.page.getByText('ListenBrainz no longer takes this connection, so nothing is sent. 1 play waiting.').waitFor(); await focused(a, 'User token');
    await press(a, 'Disconnect'); await toast(a, 'ListenBrainz is disconnected'); await focused(a, 'ListenBrainz');
    assert.equal(await named(a, 'ListenBrainz'), 'ListenBrainz ');
  }, { FAKE_SCROBBLERS: made[0].url }),

  it('Last.fm is connected by allowing it there and saying so, on a narrow screen too', async ({ s, on }) => {
    const [, fm] = made, ada = await s.member('Ada'), a = await on({ as: ada, at: '/account', viewport: { width: 390, height: 700 } }), { keyboard } = a.page;
    await row(a, 'Last.fm'); await focused(a, 'Not now');
    await press(a, 'Connect'); await focused(a, 'Open Last.fm'); // and goes on by keyboard from there
    const link = a.page.getByRole('link', { name: 'Open Last.fm' }), url = new URL(await link.getAttribute('href'));
    assert.deepEqual([url.origin + url.pathname, await link.getAttribute('target'), await link.getAttribute('rel')], ['https://www.last.fm/api/auth/', '_blank', 'noreferrer']);
    await press(a, 'I’ve allowed it'); await toast(a, 'Allow Seedee at Last.fm first, then press this again');
    fm.allow(url.searchParams.get('token'), 'ada_fm');
    await link.focus(); await keyboard.press('Tab'); await focused(a, 'I’ve allowed it'); await keyboard.press('Enter'); // the link is left alone: it goes to Last.fm
    await toast(a, 'Connected to Last.fm'); await focused(a, 'Last.fm');
    assert.equal(await named(a, 'Last.fm'), 'Last.fm ada_fm');
    await send(s, ada, 'Airbag'); await until(() => fm.plays.length === 1);
    fm.down = true; await send(s, ada, 'Lucky'); await until(async () => (await s.call.as(ada)('/api/scrobbling')).data.lastfm.waiting === 1);
    await a.page.reload(); await a.page.locator('.rows .row').first().waitFor();
    await row(a, 'Last.fm'); await a.page.getByText('1 play waiting, because Last.fm can’t be reached.').waitFor();
    assert.ok(await a.page.evaluate(() => document.querySelector('#store').scrollWidth <= innerWidth), 'nothing runs off the side');
    await press(a, 'Disconnect'); await toast(a, 'Last.fm is disconnected'); assert.equal(await named(a, 'Last.fm'), 'Last.fm ');
  }, { FAKE_SCROBBLERS: made[1].url, ...LASTFM }),
]);
