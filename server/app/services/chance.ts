// Chance that comes out the same for the same words, so a day's mixes can be made again as they were.
import { createHash } from 'node:crypto'

export type Dice = () => number // from 0 up to 1
export function dice(words: string): Dice {
  let block = Buffer.alloc(0), n = 0
  return () => {
    if (block.length < 4) block = createHash('sha256').update(`${words} ${n++}`).digest()
    const v = block.readUInt32LE() / 2 ** 32
    block = block.subarray(4)
    return v
  }
}
/** Draws `n` of a list, one after another. What weighs more is likely to come sooner; what weighs nothing never comes. */
export function draw<T>(roll: Dice, list: T[], n: number, weigh: (t: T) => number): T[] {
  const left = list.map((t) => ({ t, w: Math.max(0, weigh(t)) })).filter((x) => x.w > 0), out: T[] = []
  while (left.length && out.length < n) {
    let at = roll() * left.reduce((s, x) => s + x.w, 0), i = 0
    while (i < left.length - 1 && (at -= left[i].w) >= 0) i++
    out.push(left.splice(i, 1)[0].t)
  }
  return out
}
