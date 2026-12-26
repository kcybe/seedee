// A Seedee that came as a .deb: a new version belongs to the system’s packages, so it says how it gets there, and
// that is all it does.
//   node deb.mjs before <app> <tones> <shots> <old> <new> <offers>    somebody uses the old one, and is told
//   node deb.mjs after <app> <tones> <shots> <old> <new>              what it said was done: the new one has everything
import path from 'node:path';
import { click, close, end, find, isOpen, js, moveIn, open, room, shot, tell, until } from '../try-download/window.mjs';
import { leftovers, runs } from './app.mjs';
import { serve } from './server.mjs';

const [when, app, tones, shots, old, fresh, offers] = process.argv.slice(2), picture = (name) => shot(path.join(shots, `update-deb-${name}.png`));
const ok = (what) => console.log(`ok   ${what}`), must = (good, what) => { if (!good) throw new Error(`Not so: ${what}`); ok(what); };
const github = when === 'before' ? await serve(offers) : null;
try {
  await open(app);
  if (when === 'before') {
    await moveIn(tones);
    must(runs() === old, `${old} runs`);
    await click('//dialog[@id="store"]//button[normalize-space()="Done"]');
    await click('//button[@class="slip-key"]');
    await until('the command', async () => (await js('return document.querySelector(".slip-card")?.innerText ?? ""')).includes(`sudo apt install ./Seedee-${fresh}-linux-x64.deb`));
    must(!(await js('return document.querySelector(".slip-card").innerText')).includes('Update now'), 'it gives the command, and doesn’t offer to do it itself');
    await picture('1-out');
    must(github.asked.length === 1 && !leftovers().length, 'nothing is fetched');
  } else {
    await room();
    must(runs() === fresh, `${fresh} runs`);
    await find('//*[self::a or self::button][starts-with(@aria-label, "Your account, Ada")]');
    await click('//nav//a[normalize-space()="Collection"]');
    await find('//a[contains(@class, "tile")][.//*[contains(text(), "Test tones")]]');
    ok('the account and the disc are there');
    await picture('2-after');
  }
  await close(); await end(); await github?.close();
} catch (e) {
  console.error(`FAIL ${e.message}`);
  if (isOpen()) await picture('failed').catch(() => {});
  await tell(); await end(); process.exit(1);
}
