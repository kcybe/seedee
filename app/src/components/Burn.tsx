// Burning a disc: the button beside a song, the list of somebody's own discs it can go on, and changing one on its page.
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { addSong, burnDisc, editDisc, getAlbum, takeSong, type From } from '~/lib/api';
import { today } from '~/lib/discovery';
import { Live, useLive } from '~/lib/live';
import { link } from '~/lib/server';
import type { Album, Track } from '~/lib/types';
import { say, useCollection, useUser } from '~/lib/use';
import { Job } from './discs';
import { Cross, Down, ToDisc, Up } from './icons';
import './burn.css';
import { isBurned, ROOMS, ROOM_ON_DISC, SONGS, TITLE, taken } from '../../../server/app/services/cd.js';

export const roomLeft = (tracks: Track[]) => (tracks.length >= SONGS ? 'Full' : `${Math.max(0, Math.floor((ROOM_ON_DISC - taken(tracks)) / 60_000))} min left`);

// The song somebody wants on a disc.
type Wanted = From & { title: string };
const wanted = new Live({ song: null as Wanted | null });

// Only for those with an account, and it is the server that burns.
export function AddToDisc({ from }: { from: Wanted }) {
  const user = useUser(), { up } = useLive(link);
  if (!user || !up) return null;
  return <button type="button" className="dot add" aria-label={`Add ${from.title} to a disc`} title="Add to a disc" onClick={() => wanted.set({ song: from })}><ToDisc /></button>;
}

// One for the whole app, above whatever the song was on.
export function Burner() {
  const { song } = useLive(wanted);
  return song && <Picker key={`${song.disc} ${song.song}`} song={song} />; // each has a dialog of its own: the one before may have shut and not be gone yet
}

function Picker({ song }: { song: Wanted }) {
  const box = useRef<HTMLDialogElement>(null), collection = useCollection(), busy = useRef(false), [trouble, setTrouble] = useState('');
  const discs = collection.discs.filter(isBurned).sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  useEffect(() => { if (!box.current!.open) box.current!.showModal(); }, []);
  const close = () => box.current?.close();

  async function put(job: () => Promise<Album>) {
    if (busy.current) return;
    busy.current = true; setTrouble('');
    try {
      const disc = collection.put(await job());
      close();
      say(`${song.title} is on ${disc.title}`);
    } catch (e) { setTrouble((e as Error).message); }
    busy.current = false;
  }
  const burn = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const name = String(new FormData(e.currentTarget).get('name')); void put(() => burnDisc(name, song, today())); };

  return (
    <dialog className="picker" aria-labelledby="picker-title" ref={box} onClose={() => wanted.set({ song: null })} onClick={(e) => { if (e.target === box.current) close(); }}>
      <div className="picker-card">
        <h2 id="picker-title">Add {song.title} to a disc</h2>
        {discs.length > 0 && <ul>
          {discs.map((d) => {
            const there = d.tracks.some((t) => t.yt.includes(song.song));
            return <li key={d.id}><button type="button" disabled={there} onClick={() => void put(() => addSong(d.id!, song))}><span className="spot" style={{ '--c': d.room } as React.CSSProperties} /><span>{d.title}</span><small>{there ? 'Already on it' : roomLeft(d.tracks)}</small></button></li>;
          })}
        </ul>}
        <form onSubmit={burn}>
          <label>New disc<input name="name" required maxLength={TITLE} placeholder="Give it a title" autoComplete="off" /></label>
          <button className="cta">Burn</button>
        </form>
        <p className="trouble" role="alert">{trouble}</p>
        <button type="button" className="text-btn" onClick={close}>Cancel</button>
      </div>
    </dialog>
  );
}

const COLOURS = ['Tomato', 'Blue', 'Mustard', 'Green', 'Plum', 'Pink'];

/** What is on a burned disc in which order, what it is called and its colour. The same object is written again with every change. */
export function Changing({ disc }: { disc: Album }) {
  const collection = useCollection(), navigate = useNavigate(), [asked, setAsked] = useState<boolean | null>(null), [told, setTold] = useState('');
  // One after the other, and each goes by what is on the disc by then, so that pressing twice moves a song two places.
  const queue = useRef(Promise.resolve());
  const change = (job: () => Promise<Album>, done?: () => void) => {
    queue.current = queue.current.then(async () => { collection.put(await job()); done?.(); }).catch(async (e: Error & { status?: number }) => {
      say(e.message);
      if (e.status === 409) await getAlbum(disc.id!).then((now) => collection.put(now), () => {}); // it was changed on another device: show that
    });
  };
  const focus = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());
  const place = (t: Track) => disc.tracks.findIndex((o) => o.yt[0] === t.yt[0]);

  const move = (t: Track, by: number) => change(async () => {
    const order = disc.tracks.map((o) => o.yt[0]), from = place(t), to = from + by;
    if (from < 0 || to < 0 || to >= order.length) return disc;
    order.splice(to, 0, ...order.splice(from, 1));
    return editDisc(disc.id!, { order });
  }, () => { setTold(`${t.title} is song ${place(t) + 1} of ${disc.tracks.length}`); focus(`${by < 0 ? 'up' : 'down'}-${t.yt[0]}`); });

  const off = (t: Track) => { let at = 0; change(() => { at = place(t); return takeSong(disc.id!, t.yt[0]); }, () => {
    setTold(`${t.title} is off the disc`);
    const next = disc.tracks[Math.min(at, disc.tracks.length - 1)];
    if (next) focus(`off-${next.yt[0]}`);
  }); };

  const rename = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const title = String(new FormData(e.currentTarget).get('title')); change(() => editDisc(disc.id!, { title }), () => setTold('Renamed')); };
  // The colour that was pressed is marked at once, not when the server has answered.
  const [picked, setPicked] = useState(''), room = picked || disc.room;
  const paint = (c: string) => { setPicked(c); change(() => editDisc(disc.id!, { room: c })); queue.current = queue.current.then(() => setPicked('')); };
  // The fields go on being the same ones, or the keyboard would lose its place; they say what the disc says once it is written.
  const name = useRef<HTMLInputElement>(null), own = useRef<HTMLInputElement>(null);
  useEffect(() => { name.current!.value = disc.title; }, [disc.title]);
  useEffect(() => { own.current!.value = room!; }, [room]);
  // A colour picker says something with every move of the pointer; only what is settled on counts.
  useEffect(() => { const el = own.current!, pick = () => paint(el.value); el.addEventListener('change', pick); return () => el.removeEventListener('change', pick); });

  const bin = async () => {
    const { title } = disc;
    await collection.remove(disc);
    say(`${title} is thrown away`);
    await navigate({ to: '/collection', replace: true });
  };

  return (
    <div className="editing">
      <form onSubmit={rename}>
        <label>Title<input type="text" name="title" ref={name} defaultValue={disc.title} required maxLength={TITLE} autoComplete="off" /></label>
        <button className="cta quiet">Rename</button>
      </form>
      <fieldset>
        <legend>Colour</legend>
        {ROOMS.map((c, n) => <input key={c} type="radio" name="room" aria-label={COLOURS[n]} title={COLOURS[n]} style={{ '--c': c } as React.CSSProperties} checked={room === c} onChange={() => paint(c)} />)}
        <input ref={own} type="color" aria-label="A colour of your own" title="A colour of your own" defaultValue={disc.room} />
      </fieldset>
      <ol className="changing" aria-label="Songs on this disc">
        {disc.tracks.map((t, n) => (
          <li key={t.yt[0]}>
            <i>{n + 1}</i><span>{t.title}<small>{t.by}</small></span>
            <button type="button" className="dot" id={`up-${t.yt[0]}`} aria-label={`Move ${t.title} up`} title="Move up" aria-disabled={n === 0} onClick={() => move(t, -1)}><Up /></button>
            <button type="button" className="dot" id={`down-${t.yt[0]}`} aria-label={`Move ${t.title} down`} title="Move down" aria-disabled={n === disc.tracks.length - 1} onClick={() => move(t, 1)}><Down /></button>
            <button type="button" className="dot" id={`off-${t.yt[0]}`} aria-label={`Take ${t.title} off this disc`} title="Take off" onClick={() => off(t)}><Cross /></button>
          </li>
        ))}
      </ol>
      <p className="sr" role="status">{told}</p>
      {asked
        ? <div>
            <p>Throw {disc.title} away? Its songs stay on their own records.</p>
            <div className="buttons"><Job className="cta" job={bin}>Throw it away</Job><button type="button" className="cta quiet" autoFocus onClick={() => setAsked(false)}>Keep it</button></div>
          </div>
        : <button type="button" className="text-btn alarm" autoFocus={asked === false} onClick={() => setAsked(true)}>Throw this disc away</button>}
    </div>
  );
}
