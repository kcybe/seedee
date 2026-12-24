// The letters of the name, drawn by hand: swelling strokes and flared ends, each 100 high. The hole in the D is a play button.
const LETTERS = {
  S: { w: 76, d: 'M69 7 C70 17 68 26 64 35 C56 30 47 27 40 28 C33 29 33 35 40 38 C54 43 76 48 76 70 C76 92 56 102 34 102 C22 102 11 100 2 95 C2 85 5 75 10 66 C18 72 28 75 36 75 C44 74 44 68 37 65 C22 60 1 54 1 32 C1 10 20 -1 42 -1 C52 -1 61 2 69 7 Z' },
  E: { w: 72, d: 'M2 3 C23 -1 45 -1 67 2 C69 11 69 20 66 30 C56 27 46 26 37 27 C38 31 38 35 38 39 C45 38 53 38 60 40 C62 47 61 54 58 61 C51 59 44 59 38 60 C38 64 38 69 37 73 C48 74 58 73 69 69 C72 79 72 89 69 98 C47 102 24 102 2 98 C7 67 7 35 2 3 Z' },
  D: { w: 90, d: 'M2 3 C17 0 32 -1 45 1 C74 5 91 24 90 51 C89 80 68 99 38 101 C26 101 14 100 2 98 C7 67 7 35 2 3 Z M35 30 C35 26 38 25 41 27 L62 46 C65 49 65 53 62 56 L41 74 C38 76 35 75 35 71 Z' },
};
/** A word: each letter with its place, before anything is bent. */
export function word(text, gap) { let x = 0; const out = [...text].map((l) => { const g = LETTERS[l], at = x; x += g.w + gap; return { at, ...g }; }); return Object.assign(out, { w: x - gap }); }
