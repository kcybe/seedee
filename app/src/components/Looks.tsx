// Choosing how the room looks, making a look of one's own, and passing one on.
import { useEffect, useRef, useState } from 'react';
import { useLive } from '~/lib/live';
import { keep, tryOn, worn } from '~/lib/look';
import { FINISHES, MODELS, MODEL_IDS, THEMES, THEME_IDS, codeOf, isOwn, nameOf, readLook, withModel, type Changes, type Finish, type Look } from '~/lib/looks';
import { picture } from '~/lib/player';
import { isApp } from '~/lib/server';
import { say } from '~/lib/use';
import { Job, Section, Sorter } from './discs';
import { Plus } from './icons';
import { StartSwitch } from './Start';
import { PixelsRow } from './Pixels';
import { Part } from './settings';
import './looks.css';

const AS_IT_COMES = THEME_IDS.map((id) => readLook(id)!);

export function Looks() {
  const { look, mine } = useLive(worn), [from, setFrom] = useState<Look | null>(null), row = useRef<HTMLDivElement>(null), made = useRef(false);
  // Where they are one row, the one that is worn may be further on. The one before it looks in, so that it is seen to be a row.
  useEffect(() => { const r = row.current, l = r?.querySelector<HTMLElement>('.look:has(:checked)'); if (r && l && (l.offsetLeft < r.scrollLeft || l.offsetLeft + l.offsetWidth > r.scrollLeft + r.clientWidth)) r.scrollLeft = l.offsetLeft - 64; }, [from, look.code]);
  // After making one, the keyboard goes on from there.
  useEffect(() => { if (from) made.current = true; const now = made.current && row.current?.querySelector<HTMLElement>(':checked'); if (now) { now.focus({ preventScroll: true }); made.current = false; } }, [from, look.code]);
  if (from) return <Section title={isOwn(from) ? 'Change your look' : 'Make your own'}><Make from={from} done={() => setFrom(null)} /></Section>;
  return (
    <Part title="Look">
      <div className="looks" role="radiogroup" aria-label="Look" ref={row}>
        {[...AS_IT_COMES, ...mine].map((l) => (
          <div className="look" key={l.code}>
            <label>
              <input type="radio" name="look" value={l.code} checked={l.code === look.code} onChange={() => { keep(l).catch((e: Error) => say(e.message)); }} />
              {isOwn(l) ? <Picture look={l} /> : <img className="view" src={`/looks/${l.theme}.webp`} alt="" width={640} height={400} />}
              <span>{nameOf(l)}</span>
            </label>
            {l.code === look.code && <Share look={l}>{isOwn(l) && <button className="text-btn" type="button" aria-label="Change this look" onClick={() => setFrom(l)}>Change</button>}</Share>}
          </div>
        ))}
        <button className="look" type="button" onClick={() => setFrom(readLook(look.theme))}><span className="view"><Plus /></span><span>Make your own</span></button>
      </div>
      <PixelsRow />
      <StartSwitch />
    </Part>
  );
}

// The player in that look, drawn by the room itself.
export function Picture({ look }: { look: Look }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const to = canvas.current!, wide = Math.round(to.clientWidth * Math.min(2, devicePixelRatio));
    if (!wide) return;
    if (to.width !== wide) Object.assign(to, { width: wide, height: Math.round(wide * 5 / 8) });
    void picture(look, to);
  }, [look.code]);
  return <canvas className="view" ref={canvas} aria-hidden="true" />;
}

const SWATCH: Record<Finish, string> = { aluminium: '#cfd0d4', black: '#33343a', white: '#f4f3ef', walnut: '#7a4b2c', concrete: '#a3a29d', jelly: '#8fd3e4', piano: '#0b0c0e', cobalt: '#1d1ff2', ivory: '#ece2c8', grey: '#8f8f8b', mint: '#a3d8c3', yellow: '#f6c80a', red: '#c4170f' };

const readIn = (linkOrCode: string) => readLook(linkOrCode.trim().split('/').at(-1));

// The room, the page and the picture are in the new look while it is being made. Leaving goes back to the one before.
function Make({ from, done }: { from: Look; done(): void }) {
  const [look, setLook] = useState(from), [given, setGiven] = useState(''), [wrong, setWrong] = useState(false), theme = THEMES[look.theme], { mine } = worn.now;
  const change = (c: Changes) => setLook((l) => readLook(codeOf(l.theme, { ...l.changes, ...c }))!);
  // One that somebody else made is there as soon as its code is complete, and can be changed like any other.
  const take = (text: string, pasted: boolean) => { const l = readIn(text); setGiven(text); setWrong(pasted && !l); if (l) setLook(l); };
  useEffect(() => { tryOn(look); return () => tryOn(null); }, [look.code]);
  const save = async () => { if (wrong) return; await keep(look, mine.map((m) => (m.code === from.code ? look : m))); say('Your look is saved'); done(); };
  return (
    <div className="making">
      <Picture look={look} />
      <div>
        <label className="row"><span>Room</span><input type="color" autoFocus value={look.changes.room ?? theme.room} onChange={(e) => change({ room: e.target.value })} /></label>
        <Players look={look} pick={change} />
        <div className="row" role="radiogroup" aria-label="Made of">
          <span>Made of</span>
          <div className="finishes">
            {(Object.keys(FINISHES) as Finish[]).map((f) => <input key={f} type="radio" name="finish" title={FINISHES[f]} aria-label={FINISHES[f]} style={{ background: SWATCH[f] }} checked={f === look.finish} onChange={() => change({ finish: f })} />)}
          </div>
        </div>
        <label className="row"><span>Display</span><input type="color" value={look.display} onChange={(e) => change({ display: e.target.value })} /></label>
        <div className="row"><span>Pages</span><Sorter label="Pages" options={{ light: 'Light', dark: 'Dark' }} now={look.dark ? 'dark' : 'light'} pick={(k) => change({ dark: k === 'dark' })} /></div>
        {isApp && !isOwn(from) && <label className="row"><span>Shared look</span><input type="text" placeholder="Paste a link or code" autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={300} value={given} aria-invalid={wrong || undefined} onChange={(e) => take(e.target.value, (e.nativeEvent as InputEvent).inputType === 'insertFromPaste')} onBlur={() => setWrong(!!given.trim() && !readIn(given))} /></label>}
        <p className="trouble" role="alert">{wrong && 'This link or code isn’t complete.'}</p>
        <div className="buttons">
          <Job className="cta" job={save}>Save</Job><button className="cta quiet" type="button" onClick={done}>Cancel</button>
          {isOwn(from) && <Job className="text-btn" job={async () => { await keep(readLook(from.theme)!, mine.filter((m) => m.code !== from.code)); done(); }}>Remove</Job>}
        </div>
      </div>
    </div>
  );
}

// Which player it is. There are more than fit, so they are a row that goes on at the side; the one that is chosen is brought into sight.
function Players({ look, pick }: { look: Look; pick(c: Changes): void }) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { const r = row.current!, l = r.querySelector<HTMLElement>(':checked')!.parentElement!, over = Math.min(0, l.offsetLeft - 40 - r.scrollLeft) || Math.max(0, l.offsetLeft + l.offsetWidth + 40 - r.scrollLeft - r.clientWidth); if (over) r.scrollLeft += over; }, [look.model]);
  return (
    <div className="players">
      <div className="row"><span>Player</span></div>
      <div role="radiogroup" aria-label="Player" ref={row}>
        {MODEL_IDS.map((m) => (
          <label key={m}>
            <input type="radio" name="model" checked={m === look.model} onChange={() => pick(withModel(look, m))} />
            <img src={`/looks/models/${m}.webp`} alt="" width={224} height={140} loading="lazy" draggable={false} /><span>{MODELS[m].name}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

// A web page can be linked to. The app has no address others could open, so there it is the code by itself, for "Make your own".
function Share({ look, children }: { look: Look; children: React.ReactNode }) {
  const [shown, setShown] = useState(false), text = isApp ? look.code : `${location.origin}/look/${look.code}`;
  const copy = async () => { try { await navigator.clipboard.writeText(text); say(isApp ? 'Code copied' : 'Link copied'); setShown(false); } catch { setShown(true); } }; // a page without https can't copy by itself
  return (
    <>
      <span className="pass">{children}<Job className="text-btn" aria-label="Share this look" job={copy}>Share</Job></span>
      {shown && <label>Copy this<input readOnly value={text} autoFocus onFocus={(e) => e.target.select()} /></label>}
    </>
  );
}
