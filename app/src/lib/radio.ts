// A radio has no end: when only a few songs are left, more are asked for.
import { goOn } from './discovery';
import { cd } from './player';
import { link } from './server';

const LEFT = 4;
let asked = ''; // once for each song, unless nothing came back
async function look() {
  const { loaded, track } = cd.now, now = `${loaded?.id} ${track}`;
  if (!loaded?.radio || !link.now.up || now === asked || loaded.tracks.length - track > LEFT) return;
  asked = now;
  const more = await goOn(loaded.id!).catch(() => null);
  if (!more) asked = '';
  // one that was kept meanwhile is a disc like any other
  if (more && loaded.radio) { loaded.tracks.push(...more.tracks); if (cd.now.loaded === loaded) cd.set({ songs: loaded.tracks.length }); }
}
export const followRadio = () => { const stops = [cd.follow(look), link.follow(look)]; return () => stops.forEach((stop) => stop()); };
