// The pieces the settings are made of.
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { say } from '~/lib/use';
import { Right } from './icons';

// Something that is on or off, and changes at once. `note` is for what its name leaves open, in a few words. As long as it isn’t `known` which of them it is, it shows neither and can’t be pressed.
export function Switch({ on, known = true, change, note, id: own, children }: { id?: string; on: boolean; known?: boolean; change(on: boolean): Promise<unknown>; note?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <div className="switch">
      <label><span>{children}</span><input id={own} type="checkbox" role="switch" checked={on} disabled={!known} aria-describedby={note ? id : undefined} onChange={(e) => { change(e.target.checked).catch((x: Error) => say(x.message)); }} /></label>
      {note && <p id={id}>{note}</p>}
    </div>
  );
}

// Rows that open in place, one at a time, in whichever part they are.
const Open = createContext<[string, (title: string) => void]>(['', () => {}]);
export function Rows({ children }: { children: ReactNode }) { return <div className="settings"><Open value={useState('')}>{children}</Open></div>; }

/** Opens the row of this name. */
export const useOpen = () => useContext(Open)[1];

export const Part = ({ title, children }: { title: string; children: ReactNode }) => <section><h2>{title}</h2><div className="rows">{children}</div></section>;

/** `now` is how it is, next to the name of the row. The keyboard goes in when it opens and back to the row when it closes. */
export function Row({ title, now, children }: { title: string; now?: string; children(close: () => void): ReactNode }) {
  const [open, setOpen] = useContext(Open), box = useRef<HTMLDivElement>(null), row = useRef<HTMLButtonElement>(null), here = open === title;
  const close = () => { row.current?.focus(); setOpen(''); };
  useEffect(() => {
    if (!here) return;
    // to what can be filled in, to what is chosen, or else to a button that does no harm
    box.current!.querySelector<HTMLElement>('div :is(input:not([type=hidden]), [aria-pressed=true], .quiet)')?.focus({ preventScroll: true });
    box.current!.scrollIntoView({ block: 'nearest' });
  }, [here]);
  return (
    <div ref={box} onKeyDown={(e) => { if (e.key === 'Escape' && here) { e.preventDefault(); close(); } } /* or the sheet would close */}>
      <button className="row" type="button" ref={row} aria-expanded={here} onClick={() => (here ? close() : setOpen(title))}>{title}{' '}<span>{now}</span><Right /></button>
      {here && <div>{children(close)}</div>}
    </div>
  );
}

// Something to fill in and save, in a row.
export function Form({ action, done, job, close, children }: { action: string; done: string; job(f: FormData): Promise<unknown>; close(): void; children: ReactNode }) {
  const [busy, setBusy] = useState(false), [trouble, setTrouble] = useState('');
  return (
    <form method="post" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true); setTrouble('');
      try { await job(new FormData(e.currentTarget)); say(done); close(); } catch (x) { setTrouble((x as Error).message); } finally { setBusy(false); }
    }}>
      {children}
      <p className="trouble" role="alert">{trouble}</p>
      <button className="cta" type="submit" aria-busy={busy || undefined}>{action}</button>
    </form>
  );
}
