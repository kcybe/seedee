// Uses the installed app the way somebody new would, through its real window (window.mjs says what that needs).
//   node drive.mjs first <app> <tones> <shots>    choose this computer, make an account, add files, play, close
//   node drive.mjs again <app> <tones> <shots>    open once more: the account and the disc are still there, close
import fs from 'node:fs';
import path from 'node:path';
import { SONGS, click, close, end, find, heard, isOpen, js, moveIn, open, packedServer, room, shot, tell, trayLibrary, until } from './window.mjs';

const [run, application, tones, shots] = process.argv.slice(2), picture = (name) => shot(path.join(shots, `${run}-${name}.png`));
fs.mkdirSync(shots, { recursive: true });

// For when a song doesn't start: everything the page's audio elements were told and said, from inside the page.
const LISTEN = `
  const log = window.__log = [], seen = [], note = (el, what) => log.push([new Date().toISOString().slice(11, 23), 'element ' + seen.indexOf(el), what, el.src.split('?')[0].slice(-40), 't=' + el.currentTime.toFixed(2), 'ready=' + el.readyState, 'net=' + el.networkState, el.paused ? 'paused' : 'going', el.error ? 'error=' + el.error.code : '', document.hidden ? 'hidden' : ''].join(' '));
  const watch = (el) => { if (seen.includes(el)) return; seen.push(el); for (const e of ['loadstart', 'loadedmetadata', 'canplay', 'play', 'playing', 'pause', 'waiting', 'stalled', 'suspend', 'abort', 'emptied', 'error', 'ended']) el.addEventListener(e, () => note(el, 'event ' + e)); };
  for (const call of ['play', 'pause', 'load']) { const was = HTMLMediaElement.prototype[call]; HTMLMediaElement.prototype[call] = function (...a) { watch(this); note(this, call + '()'); const r = was.apply(this, a); r?.catch((e) => note(this, call + '() rejected: ' + e.name)); return r; }; }`;

// ---------- what somebody does ----------
async function first() {
  await moveIn(tones, async () => { packedServer(); trayLibrary(); await picture('1-room'); });
  await picture('2-collection');
  await click('//a[contains(@class, "tile")][.//*[contains(text(), "Test tones")]]');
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
}
async function again() {
  await room();
  packedServer();
  await find('//a[starts-with(@aria-label, "Your account, Ada")]');
  console.log('ok   the account is still signed in');
  await click('//nav//a[normalize-space()="Collection"]');
  await find('//a[contains(@class, "tile")][.//*[contains(text(), "Test tones")]]');
  console.log('ok   the disc is still on the shelf');
  await picture('4-again');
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
