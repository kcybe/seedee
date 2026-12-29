// What finding new music adds to the pages: mixes, radio, and keeping a disc that was only lent.
import { Link, type LinkProps } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import { burnedCover } from '~/cd/burned.js';
import { getMixes, type RadioFrom } from '~/lib/discovery';
import { recordOf } from '~/lib/collection';
import { isWritten } from '../../../server/app/services/cd.js';
import { useLive } from '~/lib/live';
import { cd } from '~/lib/player';
import { link } from '~/lib/server';
import type { Album, Disc, Track } from '~/lib/types';
import { useCollection, useDiscs, useUser } from '~/lib/use';
import { Job, Jewel, Picture, PlayButton, Section, albumLink } from './discs';
import { Radio } from './icons';
import { More, menuOf } from './More';
import './discovery.css';

// The cover of a mix is drawn, the same way as on the shelf.
export function Burned({ disc, big }: { disc: Disc; big: boolean }) {
  const { id, title, room } = disc;
  const draw = useCallback((c: HTMLCanvasElement | null) => {
    if (!c || !room) return;
    const paint = () => { const from = burnedCover({ id, title, room }, c.width); c.getContext('2d')!.drawImage(from, 0, 0); };
    paint(); // the letters may still be on their way
    void document.fonts.load('600 34px "Instrument Sans Variable"').then(paint, () => {});
  }, [id, title, room]);
  return <canvas className="cover" aria-hidden="true" ref={draw} width={big ? 1000 : 480} height={big ? 1000 : 480} />;
}

// ---------- the store ----------
export type Mixes = Promise<Album[] | Error>;
export const findMixes = (): Mixes => getMixes().catch((e: Error) => e);
// They can take a few seconds the first time each day. The row is as high as it will be from the start.
export function MadeForYou({ mixes }: { mixes: Mixes }) {
  const [asked, ask] = useState(mixes), [found, setFound] = useState<Album[] | Error | null>(null);
  useEffect(() => { ask(mixes); }, [mixes]);
  useEffect(() => { let on = true; void asked.then((m) => { if (on) setFound(m); }); return () => { on = false; }; }, [asked]);
  if (Array.isArray(found) && !found.length) return null; // nothing to go by yet
  return (
    <Section title="Made for you">
      {!found && <p className="sr" role="status">Making your mixes</p>}
      {found instanceof Error
        ? <p className="mixes sorry">Your mixes didn’t load. <button className="text-btn" type="button" onClick={() => { setFound(null); ask(findMixes()); }}>Try again</button></p>
        : <ul className={found ? 'grid mixes' : 'grid mixes waiting'} aria-hidden={!found}>
            {found?.map((m) => <li key={m.id} ref={menuOf({ disc: m, paged: true })}><Link className="tile" {...albumLink(brief(m))}><Jewel disc={m} /><strong>{m.title}</strong><span>{m.artist}</span></Link><PlayButton disc={m} /><More of={{ disc: m, paged: true }} mouse /></li>)
              ?? Array.from({ length: 5 }, (_, i) => <li key={i}><span className="case"><span className="shell" /></span><i /><i /></li>)}
          </ul>}
    </Section>
  );
}
// Without its songs, for the history of the browser
const brief = ({ id, title, artist, kind, room }: Album): Disc => ({ id, title, artist, kind, room });

// ---------- radio ----------
export const songRadio = (t: Track, artist: string): RadioFrom => ({ song: t.yt[0], title: t.title, artist: t.by ?? artist });
// Only for those with an account: it is made for them, and kept with it. And it is the server that makes it.
const useRadio = () => { const user = useUser(), { up } = useLive(link); return !!user && up; };
export function StartRadio({ from }: { from: RadioFrom }) {
  const { radio } = useDiscs();
  return useRadio() && <Job className="cta quiet" job={() => radio(from)}>Start radio</Job>;
}
export function SongRadio({ from }: { from: RadioFrom & { title: string } }) {
  const { radio } = useDiscs();
  return useRadio() && <Job className="dot tune" aria-label={`Start radio from ${from.title}`} title="Start radio" job={() => radio(from)}><Radio /></Job>;
}

// ---------- a mix, and a disc that was lent ----------
// The record a song on a mix is from.
export function Origin({ mix, track }: { mix: Album; track: Track }) {
  const { id, title = '', art } = recordOf(mix, track), { by: artist = '' } = track, cover = <Picture className="cover" name={title || artist} src={art} />;
  return id ? <Link className="origin" aria-label={`${title} by ${artist}`} title={title} {...albumLink({ id, title, artist, art }) as LinkProps}>{cover}</Link> : <span className="origin">{cover}</span>;
}
export function Keep({ disc }: { disc: Album | null }) {
  const collection = useCollection(), user = useUser(), { up } = useLive(link);
  if (!user || !up || !disc || !collection.visitors.includes(disc) || isWritten(disc)) return null; // a burned one that was thrown away is gone, and loved songs without hearts
  const keep = () => collection.add(disc).catch((e: Error) => { cd.set({ note: e.message }); });
  return <Job className="text-btn keep" job={keep}>Add to collection</Job>;
}
