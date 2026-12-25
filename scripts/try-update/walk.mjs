// Seedee updating itself, through its real window (window.mjs says what that needs): an old version that somebody uses,
// with a song on, turns down what isn’t right, takes what is, and the new one goes on with everything.
//   node walk.mjs <installed app> <tones> <offers> <shots> <old> <new>
import fs from 'node:fs';
import path from 'node:path';
import { click, close, end, find, heard, isOpen, js, moveIn, open, shot, tell, until, wait } from '../try-download/window.mjs';
import { at, comesUp, folder, leftovers, runs, tidy } from './app.mjs';
import { serve } from './server.mjs';

const [app, tones, offers, shots, old, fresh] = process.argv.slice(2), begun = Date.now();
at.place = app;
fs.mkdirSync(shots, { recursive: true });
const ok = (what) => console.log(`ok   ${what} (${Math.round((Date.now() - begun) / 1000)} s)`), must = (good, what) => { if (!good) throw new Error(`Not so: ${what}`); ok(what); };
const picture = (name) => shot(path.join(shots, `update-${name}.png`));
const words = () => js('return document.body.innerText'), says = (text, ms) => until(`“${text}”`, async () => (await words()).includes(text), ms);
const button = (name) => `//button[normalize-space()="${name}"]`, slip = '//button[@class="slip-key"]';
const now = async () => { const [m, s] = (await js('return document.querySelector("#t-now").textContent')).split(':').map(Number); return m * 60 + s; };
/** That it plays: the time moves on by itself twice, a little each time, and there is a tone to be heard where that can be told. A disc that was in the player jumps to where it goes on from before it plays. */
const plays = () => until('the song to play', async () => {
  const times = [await now()];
  for (let i = 0; i < 2; i++) { await wait(1500); times.push(await now()); if (!(times[i + 1] > times[i] && times[i + 1] - times[i] <= 4)) return false; }
  heard('the song'); return true;
});
/** That the song went on, or the next one began: the longest that the time it shows stood still. */
async function playing(job, during) {
  await js('clearInterval(window.__looks); let was, at = Date.now(); window.__stood = 0; window.__looks = setInterval(() => { const is = document.querySelector("#t-now").textContent; if (is !== was) { was = is; at = Date.now(); } window.__stood = Math.max(window.__stood, Date.now() - at); }, 100)');
  const then = Date.now();
  await job();
  if (Date.now() - then < 3000) await wait(3000);
  const stood = await js('return window.__stood') / 1000;
  if (stood > 4) throw new Error(`The song stood still for ${stood} s while ${during}`);
  ok(`the song goes on while ${during} (its time stands still for ${stood} s at most)`);
}
const shelf = async () => { await until('the player', () => js('return document.body.dataset.view === "playing"')); await click('//button[@id="back"]'); await until('the shelf', () => js('return document.body.dataset.view === "browse"')); };
const settings = () => js('return JSON.stringify(Object.entries({ ...localStorage }).filter(([k]) => k.startsWith("seedee")).sort())');

const github = await serve(offers);
try {
  await open(app);
  await moveIn(tones);
  must(runs() === old, `${old} runs`);
  await click('//a[contains(@class, "tile")][.//*[contains(text(), "Test tones")]]');
  await click('//article//button[normalize-space()="Play disc"]');
  await plays();

  await shelf();
  await playing(async () => { await find(slip); await says(`Seedee ${fresh} is out`); }, 'it looks for a new version by itself');
  must(github.asked.length === 1 && github.asked[0].name === 'latest.json' && github.asked[0].after > 60_000, 'it asked once, after a minute, for the list and nothing else');
  await picture('1-out');
  await click(slip); await says('Something new to try.'); await picture('2-new');
  await click(button('Later'));
  await until('the slip to go', () => js('return !document.querySelector(".slip-key")'));
  ok('Later puts it away');

  // ---------- what isn’t right ----------
  await click('//a[starts-with(@aria-label, "Your account")]');
  await click('//button[@class="row"][starts-with(normalize-space(), "Version")]');
  const look = async (is, text) => {
    github.is = is;
    await until('something to press', () => js('return [...document.querySelectorAll(".version button")].some((b) => b.textContent === "Look now" && !b.disabled)'));
    await click(button('Look now')); await says(text); ok(`${is}: “${text}”`);
  };
  // what it found is on the page already, so it is fetched wrongly first
  const fetched = async (is, text) => { github.is = is; await click(button('Update now')); await says(text, 90_000); must(!fs.existsSync(path.join(folder, 'ready')), `${is}: “${text}”`); };
  await playing(async () => {
    await fetched('changed', 'What came isn’t what Seedee signed');
    await fetched('cut', 'The download broke off');
    await fetched('big', 'far too big');
  }, 'three downloads go wrong');
  await picture('3-wrong');
  must(runs() === old, `${old} still runs`);
  // a list that is no good, for which the page has to be opened anew
  await js('location.reload()'); await until('the page again', () => js('return document.body.dataset.view === "browse" && !!document.querySelector(".row")'), 120_000);
  await click('//button[@class="row"][starts-with(normalize-space(), "Version")]');
  await look('strange', 'can’t tell whether it really comes from Seedee');
  await look('lying', 'can’t tell whether it really comes from Seedee');
  await look('older', 'This is the newest version.');
  await github.close();
  await look('nobody there', 'Could not find out whether there is a new version.');
  await picture('4-no-network');
  must(!leftovers().length, 'nothing of all that is left');

  // ---------- what is ----------
  const again = await serve(offers);
  await click(button('Look now')); await says('Something new to try.');
  await click('//nav[@class="tabs"]//a[normalize-space()="Collection"]');
  await click('//a[contains(@class, "tile")][.//*[contains(text(), "Test tones")]]');
  await click('//article//button[normalize-space()="Play disc"]');
  await plays();
  await shelf();
  await playing(async () => { await click(slip); await click(button('Update now')); await picture('5-getting'); await says(`Seedee ${fresh} is ready`, 180_000); }, 'the new version is fetched');
  await picture('6-ready');
  must(runs() === old, `${old} runs until somebody says otherwise`);
  const kept = await settings();
  // “Later” put it away before, and it is folded out here: the card changed under the pointer
  await until('Restart now', async () => { if (!(await js('return !!document.querySelector(".slip-card")'))) await click(slip); return js('return [...document.querySelectorAll(".slip-card button")].some((b) => b.textContent === "Restart now")'); });
  const went = Date.now();
  const pressed = click(button('Restart now')).catch(() => {}); // the window may be gone before it has answered
  await comesUp(fresh);
  ok(`${fresh} is open ${((Date.now() - went) / 1000).toFixed(1)} s after “Restart now”`);
  await pressed; await end();
  must(await tidy(), 'nothing is left over');
  await close();

  // ---------- and everything is as it was ----------
  await open(app);
  await until('the room', () => js('return document.body.dataset.view === "browse"'), 120_000);
  must(runs() === fresh, `${fresh} runs`);
  await find('//a[starts-with(@aria-label, "Your account, Ada")]'); ok('the account is still signed in');
  const is = await settings(), differ = JSON.parse(kept).filter(([k, v]) => !JSON.parse(is).some(([l, w]) => k === l && v === w)).map(([k]) => k);
  console.log(`     kept on this computer: ${JSON.parse(kept).map(([k]) => k).join(', ')}; changed since: ${differ.join(', ') || 'nothing'}`);
  await click('//nav//a[normalize-space()="Collection"]');
  await click('//a[contains(@class, "tile")][.//*[contains(text(), "Test tones")]]');
  await click('//article//button[normalize-space()="Play disc"]');
  await plays(); ok('and the disc plays');
  await picture('7-new');
  await shelf();
  await click('//a[starts-with(@aria-label, "Your account")]');
  await click('//button[@class="row"][starts-with(normalize-space(), "Version")]');
  await look('ok', 'This is the newest version.');
  await picture('8-version');
  await close(); await end(); await again.close();
} catch (e) {
  console.error(`FAIL ${e.message}`);
  if (isOpen()) await picture('failed').catch(() => {});
  await tell(); console.error('left over:', leftovers());
  await end();
  process.exit(1);
}
