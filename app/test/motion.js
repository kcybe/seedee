// For motion.test.js and shelf.test.js. Everything in the room is solid. There time goes on in steps of 1/120 s, and after every
// step everything that is there is held against everything else (solids.js): nothing goes through anything, the camera included,
// nothing jumps, and in the end it is all where it belongs. A failure says what met what, how deep, and when.
import assert from 'node:assert/strict';
import { collection } from './steps.js';

const DISCS = ['MPREb_okcomp', 'MPREb_amber00', 'MPREb_birch00', 'MPREb_cedar00', 'MPREb_dune00', 'MPREb_ember00', 'MPREb_fjord00']; // and Kid A, which is there already
export const WIDE = { width: 1280, height: 800 }, TALL = { width: 390, height: 844 };
export const JOLT = { disc: 1, glass: 0.5, base: 10, cover: 10, camera: 1 }; // how much faster or slower something may go from one step to the next, in units a second. The shelf is about four units wide; a case is one of up to eighteen that go by in a second.

// In the page, before the app: takes hold of the room as soon as it is there, and knows how to use it.
export const first = () => {
  let room; Object.defineProperty(window, '__cd', { get: () => room, set(v) { room = v; import('/test/solids.js').then((m) => m.hold(v)); } });
  const films = [], view = () => document.body.dataset.view, wrong = (what) => films.push({ name: 'at rest', wrong: what });
  window.does = {
    films, go: (s) => room.hold.go(s), cut(name) { films.push({ name, ...room.hold.cut() }); },
    // Until the sequence is over, which takes so long at most, and a little longer. Then everything is in its place.
    ends(most) {
      const { S, hold, player, cases } = room, begin = hold.time();
      if (!hold.go(30, () => !S.busy)) wrong('it never ends');
      if (hold.time() - begin > most) wrong(`it took ${(hold.time() - begin).toFixed(2)} s`);
      hold.go(2.2);
      const places = (o) => [...o.position.toArray(), o.quaternion.x, o.quaternion.y, o.quaternion.z].every((v) => Math.abs(v) < 1e-3), on = S.loaded;
      if (S.hero !== on) wrong(`case ${S.hero} is out, disc ${on} is in the player`);
      if (player.lid) wrong(`the lid is ${player.lid} open`);
      if (S.part !== (view() === 'playing' ? 1 : 0)) wrong(`the shelf is ${S.part} open`);
      cases.forEach((c, i) => {
        if (c.open || c.slip || c.above || c.away || c.k !== (i === on && view() === 'playing' ? 1 : 0)) wrong(`the case of ${c.album.title}: ${JSON.stringify({ open: c.open, slip: c.slip, above: c.above, away: c.away, k: c.k })}`);
        const d = c.disc?.group; if (d && (i === on ? d.parent !== player.platter || Math.hypot(...d.position.toArray()) > 1e-3 : d.parent !== c.slot || !places(d))) wrong(`the disc of ${c.album.title} is not where it belongs`);
      });
      const sees = () => Object.entries(room.stage.view).filter(([, v]) => typeof v === 'number'), saw = sees(); dispatchEvent(new Event('resize')); // which puts the camera where it should be
      if (sees().some(([, v], i) => Math.abs(v - saw[i][1]) > 0.05)) wrong(`the camera sees ${saw.join(' ')} instead of ${sees().join(' ')}`);
      if (room.collection.visitors.some((v) => cases[on]?.album !== v)) wrong('a visitor is still there');
    },
    async load(i, most = 7.9) { room.load(i); await room.hold.ready(); this.ends(most); },
    async visit(id, most = 7.9) {
      const { collection, cases, S, catalog } = room, { play } = await import('/src/lib/player.ts');
      await play(collection.lend({ ...catalog.find((a) => a.id), id, title: `Visitor ${id}` }, cases[S.focus]?.album, cases[S.loaded]?.album), 0); await room.hold.ready(); this.ends(most);
    },
    eject(most = 5.4) { room.eject(); this.ends(most); },
    // Another player stands there from now on.
    async wears(model) {
      const [{ tryOn }, { readLook }] = await Promise.all([import('/src/lib/look.ts'), import('/src/lib/looks.ts')]); tryOn(readLook(`studio-${model}`));
      if (!room.hold.go(5, () => room.player.model === model)) wrong(`the player is still the ${room.player.model}`); room.hold.go(2.5);
    },
    key: (key) => dispatchEvent(new KeyboardEvent('keydown', { key })),
  };
};
const told = ({ pair, from, to, space, at }) => `${pair}: ${space < 0 ? `${(-space).toFixed(3)} deep` : `only ${space.toFixed(3)} apart`} at ${at.toFixed(2)} s (${from.toFixed(2)}–${to.toFixed(2)} s)`;
// Does something in the room, in the page, and looks at the films of it.
export async function see(a, job, arg, jolts = JOLT) {
  await a.page.evaluate(job, arg);
  const films = await a.page.evaluate(() => { does.cut('after that'); return does.films.splice(0); });
  assert.deepEqual(films.flatMap(({ name, wrong, hits = [], jolts: found = {} }) => [...(wrong ? [`${name}, ${wrong}`] : []), ...hits.map((h) => `${name}, ${told(h)}`), ...Object.entries(found).filter(([kind, j]) => j.jolt > (jolts?.[kind] ?? Infinity)).map(([, j]) => `${name}, ${j.name} jumps at ${j.t.toFixed(2)} s: ${j.jolt.toFixed(1)}`)]), []);
}
// Somebody with so many discs, in a room that is held still.
export async function room({ s, on }, count = 8, how = {}) {
  const ada = await s.member('Ada'); s.yt.lasting(600);
  for (const id of DISCS.slice(0, count - 1)) await collection(s, ada, id);
  const a = await on({ as: ada, viewport: WIDE, calm: false, first, ...how });
  await a.page.waitForFunction((n) => window.__cd?.hold && __cd.cases.length === n, count);
  return a;
}
export const settled = async (it, how, count = 8) => { const a = await room(it, count, how); await see(a, () => { does.go(4); does.cut('the room comes in'); }); return a; };
