// Where to begin with a song when there is only half a minute for it: at the part people play again most.
export const CLIP = 30; // seconds of it that are played
const OPENING = 20; // the first seconds are heard by everybody, so they say nothing

/** In seconds. `played` is how often each part is played again (youtube.js), if that is known. */
export function bestPart(played, seconds) {
  const last = Math.max(0, seconds - CLIP), otherwise = Math.min(last, Math.round(seconds * 0.3));
  if (!played || !played.step) return otherwise;
  const at = (i) => (i * played.step) / 1000, heat = played.heat.map((_, i, all) => mean(all.slice(Math.max(0, i - 1), i + 2)));
  const from = heat.findIndex((_, i) => at(i) >= OPENING), to = heat.findLastIndex((_, i) => at(i) <= last);
  if (from < 0 || to - from < 3) return otherwise;
  // People leave as a song goes on, so the curve falls all the way. What counts is how far a part stands
  // out from the straight line down, over the seconds that would be played.
  const line = trend(heat.slice(from)), above = heat.map((h, i) => h - line(i - from)), wide = Math.max(1, Math.round((CLIP * 1000) / played.step / 2));
  const worth = (i) => mean(above.slice(i, i + wide));
  let top = from;
  for (let i = from; i <= to; i++) if (worth(i) > worth(top)) top = i;
  if (worth(top) < 0.02) return otherwise; // nothing stands out
  // and begin where that part begins, not in the middle of it
  const enough = worth(top) * 0.6;
  while (top > from && above[top - 1] >= enough) top--;
  return Math.min(last, Math.round(at(top)));
}
const mean = (list) => list.reduce((s, v) => s + v, 0) / (list.length || 1);
// The straight line that is closest to all points.
function trend(list) {
  const x = (list.length - 1) / 2, y = mean(list), slope = list.reduce((s, v, i) => s + (i - x) * (v - y), 0) / (list.reduce((s, _, i) => s + (i - x) ** 2, 0) || 1);
  return (i) => y + slope * (i - x);
}
