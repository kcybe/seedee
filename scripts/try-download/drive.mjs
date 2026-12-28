// Uses the installed app the way somebody new would, through its real window (window.mjs says what that needs).
//   node drive.mjs first <app> <tones> <shots>    choose this computer, make an account, add files, play, put a sofa into the room, close
//   node drive.mjs again <app> <tones> <shots>    open once more: the account, the disc and the sofa are still there, close
import fs from 'node:fs';
import path from 'node:path';
import { DISC, SONGS, click, close, end, find, heard, isOpen, js, moveIn, onTheShelf, open, packedServer, room, shot, tell, trayLibrary, until, wait } from './window.mjs';

const [run, application, tones, shots] = process.argv.slice(2), picture = (name) => shot(path.join(shots, `${run}-${name}.png`));
fs.mkdirSync(shots, { recursive: true });

// For when a song doesn't start: everything the page's audio elements were told and said, from inside the page.
const LISTEN = `
  const log = window.__log = [], seen = [], note = (el, what) => log.push([new Date().toISOString().slice(11, 23), 'element ' + seen.indexOf(el), what, el.src.split('?')[0].slice(-40), 't=' + el.currentTime.toFixed(2), 'ready=' + el.readyState, 'net=' + el.networkState, el.paused ? 'paused' : 'going', el.error ? 'error=' + el.error.code : '', document.hidden ? 'hidden' : ''].join(' '));
  const watch = (el) => { if (seen.includes(el)) return; seen.push(el); for (const e of ['loadstart', 'loadedmetadata', 'canplay', 'play', 'playing', 'pause', 'waiting', 'stalled', 'suspend', 'abort', 'emptied', 'error', 'ended']) el.addEventListener(e, () => note(el, 'event ' + e)); };
  for (const call of ['play', 'pause', 'load']) { const was = HTMLMediaElement.prototype[call]; HTMLMediaElement.prototype[call] = function (...a) { watch(this); note(this, call + '()'); const r = was.apply(this, a); r?.catch((e) => note(this, call + '() rejected: ' + e.name)); return r; }; }`;

// What the way into a room was like: gone or faded, and how evenly.
const WATCH = `
  const pictures = [], ways = new Set(); let before = 0;
  const each = (t) => { const w = document.body.dataset.lounge; if (w === 'going' || w === 'fade') { ways.add(w); pictures.push(t - before); } before = t; if (w !== 'room') requestAnimationFrame(each); };
  requestAnimationFrame(each); window.__way = () => { const p = pictures.slice(1).sort((a, b) => a - b); return [...ways].join() + ', ' + p.length + ' pictures, ' + Math.round(p[p.length >> 1]) + ' ms each and ' + Math.round(p.at(-1)) + ' at most'; };`;
const still = async (name) => { await wait(1200); await picture(name); }; // once everything has come in
const lounge = (is) => js('return document.body.dataset.lounge ?? ""').then((now) => now === is);

// ---------- what somebody does ----------
/** From wherever one is to one's own profile, and in through the small room beside the name. */
async function intoTheRoom() {
  await click('(//button[starts-with(@aria-label, "Your account")])[last()]'); // with the sheet open there is one behind it
  await click('//*[@role="menuitem"][normalize-space()="Profile"]');
  await until('the small room', () => js('return !!document.querySelector(".room-cube[data-drawn]")'), 120_000);
  await still('5-profile');
  await js(WATCH);
  await click('//a[contains(@class, "room-cube")]');
  await until('the room to open', () => lounge('room'), 120_000);
  console.log(`ok   the room opens (${await js('return window.__way()')})`);
  await still('6-room');
  await click('//button[normalize-space()="Decorate"]');
  await find('//button[contains(@class, "deco-done")]');
}
const SOFA = '//*[@aria-label="In this room"]//button[starts-with(normalize-space(), "Chesterfield")]';
async function decorate() {
  await intoTheRoom();
  await click('//*[@aria-label="Pieces to add"]/button[normalize-space()="Chesterfield"]');
  await find('//*[contains(@class, "deco-chosen")]/b[normalize-space()="Chesterfield"]');
  await still('7-sofa');
  await click('//button[contains(@class, "deco-done")]');
  await find('//button[normalize-space()="Decorate"]');
  await still('8-done');
  await click('//button[@id="store-back"]');
  await until('the profile to come back', () => lounge(''));
  await still('9-back');
  console.log('ok   the room has a sofa more, and one comes back out');
}
async function first() {
  await moveIn(tones, async () => { packedServer(); trayLibrary(); await picture('1-room'); });
  await picture('2-collection');
  await click(DISC);
  await js(LISTEN);
  await click('//article//button[normalize-space()="Play disc"]');
  for (const [i, [song]] of SONGS.entries()) {
    if (i) await click('//button[@id="next"]');
    // time that goes on under the right title, with nothing to complain about, means the web view decodes the format
    let shown;
    await until(`${song} to play`, async () => {
      shown = await js('return ["#t-title", "#t-now", "#t-note"].map((s) => document.querySelector(s).textContent)');
      const [title, now, note] = shown;
      return title === song && !/^0:0[01]$/.test(now) && !note;
    }, 120_000).catch((e) => { throw new Error(`${e.message} It shows ${JSON.stringify(shown)}.`); });
    console.log(`ok   ${song} plays`);
    heard(song);
    await picture(`3-playing-${i + 1}`);
  }
  await click('//button[@id="back"]');
  await room();
  await decorate();
}
async function again() {
  await room();
  packedServer();
  await find('//*[self::a or self::button][starts-with(@aria-label, "Your account, Ada")]');
  console.log('ok   the account is still signed in');
  await click('//nav//a[normalize-space()="Collection"]');
  await onTheShelf();
  console.log('ok   the disc is still on the shelf, with its cover');
  await picture('4-again');
  await intoTheRoom();
  await click('//button[normalize-space()="In this room"]');
  await find(SOFA);
  console.log('ok   the sofa is still in the room');
}

try {
  await open(application);
  await (run === 'first' ? first() : again());
  await close();
  await end();
} catch (e) {
  console.error(`FAIL ${e.message}`);
  if (isOpen()) await picture('failed').catch(() => {});
  if (isOpen()) console.error(await js('return (window.__log ?? []).slice(-60).join("\\n")').catch(() => ''));
  await tell();
  await end();
  process.exit(1);
}
