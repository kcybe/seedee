// What comes next (lib/line.ts): the button beside a song or a disc that puts it there, and the list beside
// the player, where it is put in order and thinned out.
import { useEffect, useRef, useState } from 'react';
import { idOf } from '~/lib/collection';
import { clearLine, inLine, leave, move, useLine, type Waiting } from '~/lib/line';
import { Live, useLive } from '~/lib/live';
import type { Disc } from '~/lib/types';
import { say, useDiscs } from '~/lib/use';
import { Cross, Down, Queue, Up } from './icons';
import './line.css';

/** A disc, or one song of it. `name` is what is said of it. */
export interface Asked { disc: Disc; song?: { at: number } | { id: string; title: string }; name: string }
const asked = new Live({ what: null as Asked | null });

export function QueueButton(what: Asked) {
  // Its name starts with neither “Play” nor “Next”, which the buttons beside it and on the player go by.
  // Beside a song it waits to be pointed at, as the other buttons of a row do; a disc's own stands with its heart
  return <button type="button" className={what.song ? 'dot add queue' : 'dot queue'} aria-label={`Put ${what.name} in line`} title="Play next or later" onClick={() => asked.set({ what })}><Queue /></button>;
}

// One for the whole app, above whatever the button was on.
export function Queuer() {
  const { what } = useLive(asked);
  return what && <Choice key={`${idOf(what.disc)} ${JSON.stringify(what.song)}`} {...what} />; // each has a dialog of its own: the one before may have shut and not be gone yet
}

function Choice({ disc, song, name }: Asked) {
  const box = useRef<HTMLDialogElement>(null), { queue } = useDiscs();
  useEffect(() => { if (!box.current!.open) box.current!.showModal(); }, []);
  const close = () => box.current?.close();
  const put = (next: boolean) => { close(); queue(disc, song, next).catch((e: Error) => say(e.message)); };
  return (
    <dialog className="picker" aria-labelledby="queue-title" ref={box} onClose={() => asked.set({ what: null })} onClick={(e) => { if (e.target === box.current) close(); }}>
      <div className="picker-card">
        <h2 id="queue-title">{name}</h2>
        <button type="button" className="cta" onClick={() => put(true)}>Play next</button>
        <button type="button" className="cta quiet" onClick={() => put(false)}>Play later</button>
        <button type="button" className="text-btn" onClick={close}>Cancel</button>
      </div>
    </dialog>
  );
}

const named = (w: Waiting) => w.song?.title ?? w.album.title;

export function Line() {
  const all = useLine(), [told, setTold] = useState('');
  const focus = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());
  const step = (w: Waiting, by: number) => {
    move(w.key, by);
    setTold(`${named(w)} is ${inLine().findIndex((x) => x.key === w.key) + 1} of ${inLine().length} in line`);
    focus(`${by < 0 ? 'up' : 'down'}-${w.key}`);
  };
  const off = (w: Waiting, n: number) => {
    leave(w.key);
    setTold(`${named(w)} is out of the line`);
    const next = inLine()[Math.min(n, inLine().length - 1)];
    focus(next ? `off-${next.key}` : 'line-empty');
  };
  return (
    <div className="queued" id="queued">
      {all.length ? <>
        <ol className="changing" aria-label="What comes next">
          {all.map((w, n) => (
            <li key={w.key}>
              <i>{n + 1}</i><span>{named(w)}<small>{w.song ? w.song.by ?? w.album.artist : `Whole disc, ${w.album.artist}`}</small></span>
              <button type="button" className="dot" id={`up-${w.key}`} aria-label={`Move ${named(w)} up`} title="Move up" aria-disabled={n === 0} onClick={() => step(w, -1)}><Up /></button>
              <button type="button" className="dot" id={`down-${w.key}`} aria-label={`Move ${named(w)} down`} title="Move down" aria-disabled={n === all.length - 1} onClick={() => step(w, 1)}><Down /></button>
              <button type="button" className="dot" id={`off-${w.key}`} aria-label={`Take ${named(w)} out of the line`} title="Take out" onClick={() => off(w, n)}><Cross /></button>
            </li>
          ))}
        </ol>
        <button type="button" className="text-btn" onClick={() => { clearLine(); setTold('The line is empty'); focus('line-empty'); }}>Clear all</button>
      </> : <p className="none" id="line-empty" tabIndex={-1}>Nothing is waiting. The disc goes on as it is.</p>}
      <p className="sr" role="status">{told}</p>
    </div>
  );
}
