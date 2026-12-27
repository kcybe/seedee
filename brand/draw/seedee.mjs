// Seedee: the logo, the word and the icon, all drawn from the same parts. `node brand/draw/seedee.mjs` writes the SVGs in brand/ again,
// and pictures.mjs makes the PNGs and the app's icons from them.
import fs from 'node:fs';
import { word } from './letters.mjs';
import { bend, move, oval, r1, slice } from './paths.mjs';
export const PINK = '#ff4aa2', INK = '#0a0a0a', W = '#ffffff';
const p = (d, fill, more = '') => `<path d="${d}" fill="${fill}"${more}/>`, line = (d, c, w) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const eo = ' fill-rule="evenodd"', flat = (b) => [b].flat(9).filter(Boolean).join('\n');
let ids = 0; const within = (d, body) => { const id = `s${++ids}`; return [`<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">`, body, '</g>']; };
const file = (name, w, h, body, x = 0, y = 0) => fs.writeFileSync(new URL(`../${name}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" role="img" aria-label="Seedee">\n<title>Seedee</title>\n${flat(body)}\n</svg>\n`);

// ---------- the parts ----------
const set = word('SEEDEE', 5), cx = 332, dy = 424;
const env = ([x, y]) => { const u = x / set.w - 0.5, k = 1 - 4 * u * u; return [cx + u * 512, 176 - 24 * k + y * (1.12 + 0.24 * k)]; };
const LETTERS = set.map((g) => bend(move(g.d, g.at, 0), env));
const BODY = 'M62 128 C150 96 514 96 602 128 C640 142 646 200 644 260 C642 330 634 366 596 376 C500 398 164 398 68 376 C30 366 22 330 20 260 C18 200 24 142 62 128 Z';
const MOUTH = 'M150 338 C230 358 434 358 514 338', UNDER = 'M0 320 L150 338 C230 358 434 358 514 338 L664 320 L664 640 L0 640 Z';
const EYES = [[218, 'M150 -20 L290 -20 L290 78 L150 98 Z'], [446, 'M376 -20 L516 -20 L516 98 L376 78 Z']];
const disc = (x, y, r, c = PINK, light = W, ink = INK) => [p(oval(x, y, r * 1.154), ink), p(oval(x, y, r), c), [160, -20].map((a) => p(slice(x, y, r * 0.3, r, a - 11, a + 11), light)), p(oval(x, y, r * 0.346), ink), p(oval(x, y, r * 0.177), light)];
const eye = (x, lid, o = '', l = '') => [p(oval(x, 104, 64), INK), within(oval(x, 102, 45), [p(`M${x - 60} 40 L${x + 60} 40 L${x + 60} 170 L${x - 60} 170 Z`, W), `<g${o}>`, p(oval(x + 9, 110, 21, 24), INK), p(oval(x + 17, 100, 6.5), W), '</g>', `<g${l}>`, p(lid, INK), '</g>']), line(oval(x, 102, 46), INK, 7)];
const logo = (moving) => { const c = (n) => (moving ? ` class="${n}"` : ''); return [
  `<g${c('all')}>`, p(BODY, INK), EYES.map(([x, lid]) => eye(x, lid, c('look'), c('lid'))),
  LETTERS.map((d, i) => p(d, PINK, eo + (moving ? ` class="letter" style="animation-delay:${(i * 0.07).toFixed(2)}s"` : ''))),
  within(UNDER, [`<g${c('disc')}>`, disc(cx, dy, 130), '</g>']), line(MOUTH, W, 11), '</g>']; };
const rim = (c, w) => [BODY, ...EYES.map(([x]) => oval(x, 104, 64)), oval(cx, dy, 150)].map((d) => `<path d="${d}" fill="${c}" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`);

// ---------- the logo ----------
// on #0a0a0a the player is as black as what is behind it, so only its face is seen. The outline is for pictures and other dark colours
file('logo', 664, 590, logo()); file('logo-outline', 704, 630, [rim(W, 32), logo()], -20, -10);
// one colour: what is white or pink above is cut out here, so that it takes the colour of whatever is behind it
const one = (c) => { const id = `m${++ids}`; return [`<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="664" height="590"><g>`,
  [BODY, ...EYES.map(([x]) => oval(x, 104, 64)), oval(cx, dy, 150)].map((d) => p(d, '#fff')), LETTERS.map((d) => p(d, '#000', eo)),
  EYES.map(([x, lid], i) => (c === W
    ? [within(oval(x, 102, 45), [p(oval(x + 9, 110, 21, 24), '#000'), p(oval(x + 17, 100, 6.5), '#fff'), p(lid, '#fff'), line(i ? 'M376 78 L516 98' : 'M150 98 L290 78', '#000', 8)]), line(oval(x, 102, 45), '#000', 8)]
    : within(oval(x, 102, 45), [p(oval(x, 102, 50), '#000'), p(oval(x + 9, 110, 21, 24), '#fff'), p(oval(x + 17, 100, 6.5), '#000'), p(lid, '#fff')]))),
  within(UNDER, disc(cx, dy, 130, '#000', '#fff', '#fff').slice(0, 4)), within(UNDER, p(oval(cx, dy, 23), '#000')), line(MOUTH, '#000', 11), '</g></mask>', `<rect width="664" height="590" fill="${c}" mask="url(#${id})"/>`]; };
file('logo-black', 664, 590, one(INK)); file('logo-white', 664, 590, one(W));

// ---------- the word by itself ----------
const word1 = (c) => LETTERS.map((d) => p(d, c, eo));
file('word', 524, 148, word1(INK), 70, 146); file('word-pink', 524, 148, word1(PINK), 70, 146); file('word-white', 524, 148, word1(W), 70, 146);

// ---------- the icon: the player's face fills it ----------
// the whole face sits inside the icon, with room under the disc: `up` lifts eyes and mouth, then comes the disc's middle and size
const up = 64, my = 692, mr = 196;
const face = (skin, ink, tongue, light, edge) => { const ex = [330, 694], ey = 372 - up, r = 150, a = 604 - up, m = `M196 ${a} C330 ${a + 36} 694 ${a + 36} 828 ${a}`, under = `M0 ${a - 14} L196 ${a} C330 ${a + 36} 694 ${a + 36} 828 ${a} L1024 ${a - 14} L1024 1100 L0 1100 Z`;
  const cut = (x, i) => (i ? `${x - 170} ${ey - 80} L${x + 170} ${ey - 8}` : `${x - 170} ${ey - 8} L${x + 170} ${ey - 80}`);
  return [p('M0 0 L1024 0 L1024 1024 L0 1024 Z', skin),
    ex.map((x, i) => [within(oval(x, ey, r), [p(`M${x - 170} ${ey - 172} L${x + 170} ${ey - 172} L${x + 170} ${ey + 188} L${x - 170} ${ey + 188} Z`, W), p(oval(x + 26, ey + 26, 70, 80), INK), p(oval(x + 50, ey + (edge ? 12 : 0), 22), W), p(`M${x - 170} ${ey - 272} L${x + 170} ${ey - 272} L${cut(x, i).split(' L').reverse().join(' L')} Z`, skin), edge && line(`M${cut(x, i)}`, ink, 26)]), line(oval(x, ey, r + 1), edge ? ink : skin, edge ? 26 : 6)]),
    within(under, disc(512, my, mr, tongue, light, INK)), line(m, edge ? ink : W, 30)]; };
const SHAPE = 'M232 0 L792 0 C950 0 1024 74 1024 232 L1024 792 C1024 950 950 1024 792 1024 L232 1024 C74 1024 0 950 0 792 L0 232 C0 74 74 0 232 0 Z', round = (body) => within(SHAPE, body);
const black = face(INK, W, PINK, W, false), pink = face(PINK, INK, W, PINK, true);
file('icon-black', 1024, 1024, round(black));
file('icon-square', 1024, 1024, pink); file('icon', 1024, 1024, round(pink));

// ---------- it eats the disc, plays, and gives it back ----------
const css = `<style>
.disc,.look,.lid,.letter,.all{animation:5.2s infinite both;transform-box:view-box}
.disc{animation-name:disc}.look{animation-name:look}.lid{animation-name:lid}.letter{animation-name:hop}.all{animation-name:gulp;transform-origin:332px 376px}
@keyframes disc{0%,14%{transform:none;animation-timing-function:cubic-bezier(.5,-.35,.8,.6)}26%,66%{transform:translateY(-300px);animation-timing-function:cubic-bezier(.2,1.5,.45,1)}77%,100%{transform:none}}
@keyframes look{0%,7%{transform:none}12%,25%{transform:translate(-8px,14px)}31%,64%{transform:none}68%,76%{transform:translate(-8px,14px)}84%,100%{transform:none}}
@keyframes lid{0%,24%{transform:none}27%,30%{transform:translateY(74px)}35%,63%{transform:translateY(-22px)}67%,86%{transform:none}88.5%{transform:translateY(74px)}91%,100%{transform:none}}
@keyframes gulp{0%,23%{transform:none}27%{transform:scale(1.035,.95)}31%{transform:scale(.985,1.025)}35%,65%{transform:none}69%{transform:scale(1.02,.975)}74%,100%{transform:none}}
@keyframes hop{0%,35%{transform:none}38%{transform:translateY(-15px)}41%,44%{transform:none}47%{transform:translateY(-15px)}50%,53%{transform:none}56%{transform:translateY(-15px)}59%,100%{transform:none}}
@media (prefers-reduced-motion:reduce){.disc,.look,.lid,.letter,.all{animation:none}}
</style>`;
file('logo-moving', 704, 640, [css, logo(true)], -20, -20);

// ---------- the top of the README: the same on GitHub's light and dark pages, because it brings its own black ----------
file('banner', 1280, 560, [p('M28 0 L1252 0 Q1280 0 1280 28 L1280 532 Q1280 560 1252 560 L28 560 Q0 560 0 532 L0 28 Q0 0 28 0 Z', INK), '<svg x="376" y="54" width="528" height="480" viewBox="-20 -20 704 640">', css, logo(true), '</svg>']);

// ---------- the tray: the disc by itself, pink with an ink edge, for a panel of either shade ----------
const ring = (r0, r) => oval(512, 512, r) + oval(512, 512, r0);
file('tray', 1024, 1024, [p(ring(96, 512), INK, eo), p(ring(170, 436), PINK, eo), [160, -20].map((a) => p(slice(512, 512, 170, 436, a - 17, a + 17), W))]);

// ---------- the menu bar of a Mac: the icon's face without its square ----------
// Drawn on the 44 pixels it is shown at, with fewer and thicker parts than the icon. The Mac paints its own colour over the black, so
// pupils and glints are holes. The face is 30 high: 44 is the whole bar, and the icons beside it leave about as much room
const lip = 'M6.5 22.2 Q22 25 37.5 22.2';
file('tray-template', 44, 44, [
  [13.3, 30.7].map((x, i) => within(`M${r1(x - 9)} ${i ? 8 : 10} L${r1(x + 9)} ${i ? 10 : 8} L${r1(x + 9)} 44 L${r1(x - 9)} 44 Z`, p(oval(x, 12.8, 7.8) + oval(x + 1.2, 14.5, 3.1, 3.4), INK, eo))),
  within(`${lip} L37.5 44 L6.5 44 Z`, p(oval(22, 28, 9.6) + oval(22, 28, 2.5) + [160, -20].map((a) => slice(22, 28, 4, 8.4, a - 17, a + 17)).join(''), INK, eo)), line(lip, INK, 2.2)]);
