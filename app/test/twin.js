// For twin.test.js and songs.test.js: somebody's room with the player in it, seen beside the one on the shelf.
import assert from 'node:assert/strict';
import { until } from './steps.js';

export const OK = 'MPREb_okcomp', DAMN = 'MPREb_damnce', ODD = 'MPREb_oddone', post = (body, method = 'POST') => ({ method, body }), songs = 'Songs on this disc';
export const button = (a, name) => a.page.locator('.lounge').getByRole('button', { name, exact: true }), inside = (a) => { a.page.setDefaultTimeout(40_000); return a.page.waitForFunction(() => document.body.dataset.lounge === 'room' && window.__visit.world.shows); };
export const furnished = async (s, name, ...discs) => { const p = await s.member(name), ask = s.call.as(p); for (const id of discs) await ask('/api/shelf', post({ id })); assert.equal((await ask('/api/profile', post({ seen: true }, 'PATCH'))).status, 200); return p; };
// Close by, with this disc in front.
export const front = async (a, title) => { await a.page.evaluate((title) => { const { world: w } = window.__visit; if (!w.close) window.__visit.reach(1); window.__visit.leaf(w.row.cases.findIndex((c) => c.album.title === title) - Math.round(w.row.aim)); }, title); await a.page.waitForFunction((title) => document.querySelector('.front strong')?.textContent === title && window.__visit.world.close === 1, title); };
export const play = async (a, title) => { await front(a, title); await a.page.click('.front .cta'); }, there = (a, title) => a.page.waitForFunction((title) => __cd.deck.playing && !__cd.S.busy && __cd.cases[__cd.S.loaded]?.album.title === title, title);
// What the one in the room shows, beside what the one on the shelf does.
export const both = (a) => a.page.evaluate(() => { const { twin, player: p } = window.__visit.world, { S, cases, player: q } = __cd, c = cases[S.loaded], d = twin.disc.group; twin.follow(window.__visit.world.shows(), performance.now(), window.__visit.world.calm);
  return { disc: d.visible, lies: d.visible && d.parent === p.platter, label: !!c?.disc && twin.disc.mat.map === c.disc.mat.map, turned: p.platter.rotation.y === q.platter.rotation.y, says: p.display.cols === q.display.cols && p.display.mode === q.display.mode, lamps: `${p.display.lamps}` === `${q.display.lamps}`, lit: p.light === q.light, lid: p.lid, pause: p.pauseGlyph.visible, play: p.playGlyph.visible, out: twin.porters.filter((o) => o.of).length }; });
export const SAME = { disc: true, lies: true, label: true, turned: true, says: true, lamps: true, lit: true, lid: 0, out: 0 }, EMPTY = { ...SAME, disc: false, lies: false, label: false };
export const like = async (a, how) => { const now = async () => JSON.stringify(await both(a)), want = JSON.stringify({ ...await both(a), ...how }); await until(async () => await now() === want).catch(async () => assert.equal(await now(), want)); };
// Where a key of the player is in the window.
export const spot = (a, key) => a.page.evaluate((key) => { const w = window.__visit.world, h = w.player.hits.find((h) => h.userData.key === key), [x, y] = w.screen(h.getWorldPosition(w.camera.position.clone())), f = document.querySelector('.floor').getBoundingClientRect(); return [x + f.left, y + f.top]; }, key);
// A pointer there moves the eye a little, so the key is looked for again before it is pressed.
export const press = async (a, key) => { let was; await until(async () => { const at = await spot(a, key), same = `${at.map(Math.round)}` === was; was = `${at.map(Math.round)}`; await a.page.mouse.move(...at); await a.page.waitForTimeout(60); return same; }); await a.page.mouse.click(...await spot(a, key)); };
// Writes down, picture by picture, where the disc is and what is out of the row.
export const watch = (a, slow = 1) => a.page.evaluate((slow) => { const { twin, row } = window.__visit.world, real = twin.follow; __cd.gsap.globalTimeline.timeScale(slow); window.film = []; twin.follow = function (...by) {
  const news = real.apply(this, by), d = this.disc.group, one = { at: !d.visible ? 'nowhere' : d.parent === row.group ? 'air' : d.parent === this.player.platter ? 'player' : 'case', out: this.porters.filter((o) => o.of).map((o) => o.of.album.title).sort(), twice: this.porters.some((o) => o.of && row.cases[o.at]?.group?.visible), lid: this.player.lid > 0, playing: __cd.deck.playing, y: this.porters.map((o) => o.group.position.y), up: this.porters.filter((o) => o.of).map((o) => o.group.position.y), x: this.porters.filter((o) => o.of).map((o) => o.group.position.x) };
  window.film.push(one); return news; }; }, slow);
export const film = (a) => a.page.evaluate(() => window.film.splice(0)), steps = (f, of) => f.map(of).filter((v, i, all) => `${v}` !== `${all[i - 1]}`);
