// The words of the song that plays. They follow it, and a touch on a line plays from there.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react';
import { useLive } from '~/lib/live';
import { foreign, litUntil, useLyrics } from '~/lib/lyrics';
import { EASE, IN, OUT, calm } from '~/lib/pane';
import { cd, clock, tell } from '~/lib/player';
import { prefer, preferences, usePreferences } from '~/lib/preferences';
import { link } from '~/lib/server';
import type { Album, LyricLine, Lyrics as Words, Preferences } from '~/lib/types';
import './lyrics.css';

const RTL = /[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}]/u;
const EMPTY = { none: 'No lyrics for this song yet', instrumental: 'This one has no words, only music' };

export function Lyrics({ album, track }: { album: Album; track: number }) {
  const { translateTo, pronounce } = usePreferences(), [tries, retry] = useState(0), { lyrics, trouble } = useLyrics(album, track, translateTo, pronounce, tries);
  const { up } = useLive(link);
  useEffect(() => (trouble && !up ? link.follow(() => { if (link.now.up) retry((n) => n + 1); }) : undefined), [trouble, up]);
  // What had to be waited for comes softly to its place. What is there at once comes with the pane.
  const box = useRef<HTMLDivElement>(null), asked = useRef(0), here = !!(lyrics || trouble);
  useLayoutEffect(() => { if (!here) asked.current = performance.now(); else if (asked.current && performance.now() - asked.current > OUT && !calm()) box.current!.animate({ opacity: [0, 1] }, { duration: IN, easing: EASE }); }, [here]);
  const empty = lyrics && !lyrics.lines.length && EMPTY[lyrics.kind as keyof typeof EMPTY];
  return (
    <div className="lyrics" ref={box}>
      {!lyrics && !trouble && <p className="lyrics-note late" role="status">Looking for the lyrics…</p>}
      {!lyrics && trouble && !up && <p className="lyrics-note" role="status">These lyrics aren’t on this device</p>}
      {!lyrics && trouble && up && <div className="lyrics-note" role="status"><p>{trouble}</p><button className="text-btn" onClick={() => retry(tries + 1)}>Try again</button></div>}
      {empty && <p className="lyrics-note" role="status">{empty}</p>}
      {lyrics && !empty && (lyrics.kind === 'plain' ? <Plain key={track} lyrics={lyrics} /> : <Timed key={track} lyrics={lyrics} />)}
      {lyrics && !empty && <div className="credit"><p role="status">{trouble && !up ? `The ${translateTo ? 'translation' : 'pronunciation'} isn’t on this device` : trouble ?? `Lyrics from ${lyrics.source}`}</p><Languages foreign={foreign(lyrics)} /></div>}
    </div>
  );
}

const side = (lyrics: Words) => ({ lang: lyrics.lang, 'data-rtl': lyrics.lines.filter((l) => RTL.test(l.text)).length * 2 > lyrics.lines.filter((l) => l.text).length || undefined });
const Under = ({ line }: { line: LyricLine }) => <>{line.say && <small dir="auto" lang="und-Latn">{line.say}</small>}{line.in && <small dir="auto" lang={preferences.now.translateTo}>{line.in}</small>}</>;

function Plain({ lyrics }: { lyrics: Words }) {
  return <div className="lines" data-plain tabIndex={0} role="region" aria-label="Lyrics" {...side(lyrics)}>{lyrics.lines.map((l, n) => <p key={n} className="line" dir="auto">{l.text}<Under line={l} /></p>)}</div>;
}

const EARLY = 0.12; // seconds: eyes are slower than ears
const REST = 4000;  // milliseconds after somebody looked around before the lyrics go on by themselves
function Timed({ lyrics }: { lyrics: Words }) {
  const list = useRef<HTMLOListElement>(null), { lines } = lyrics;
  // The clock runs with every frame, so this writes to the page itself instead of rendering.
  useEffect(() => {
    const ol = list.current!, rows = [...ol.children].map((li) => li.firstElementChild as HTMLElement), words = rows.map((r) => [...r.querySelectorAll('span')]), until = litUntil(lines), calm = matchMedia('(prefers-reduced-motion: reduce)');
    let current = -2, away = 0; // when it may go on by itself, if somebody is looking around
    const stopAt = (row: EventTarget | null) => rows.forEach((r) => { r.tabIndex = r === row ? 0 : -1; }); // Tab stops once in the list, at the line that is sung or was chosen
    const show = () => {
      const t = clock.now.now + EARLY;
      let now = -1;
      lines.forEach((l, n) => {
        const lit = t >= l.start! && t < until[n];
        if (!l.back && t >= l.start!) now = n;
        if (lit !== rows[n].hasAttribute('data-lit')) rows[n].toggleAttribute('data-lit', lit);
        if (lit) l.words?.forEach((w, i) => { if (words[n][i].hasAttribute('data-lit') !== t >= w.start) words[n][i].toggleAttribute('data-lit'); });
      });
      const back = away && performance.now() > away;
      if ((now === current && !back) || (away && !back)) return;
      rows[current]?.removeAttribute('aria-current'); rows[now]?.setAttribute('aria-current', 'true');
      if (!ol.contains(document.activeElement)) stopAt(rows[Math.max(0, now)]);
      const li = rows[now]?.parentElement, high = ol.clientHeight, fade = li ? (parseFloat(getComputedStyle(ol).getPropertyValue('--start')) || 18) - parseFloat(getComputedStyle(rows[now]).paddingTop) : 0; // a line that is high for its list stands in the middle, and one that is higher still begins where the list has stopped fading
      ol.scrollTo({ top: li ? li.offsetTop - Math.min(high * 0.3, Math.max(fade, (high - li.offsetHeight) / 2)) : 0, behavior: calm.matches || current === -2 ? 'instant' : 'smooth' });
      current = now; away = 0;
    };
    const look = () => { away = performance.now() + REST; }, glide = () => { if (away) look(); }, picked = () => { away = 1; }, chosen = (e: Event) => stopAt(e.target);
    const on = [['wheel', look], ['touchmove', look], ['keydown', look], ['scroll', glide], ['click', picked], ['focusin', chosen]] as const;
    on.forEach(([e, f]) => ol.addEventListener(e, f, { passive: true }));
    show();
    const stop = clock.follow(show);
    return () => { stop(); rows[current]?.removeAttribute('aria-current'); on.forEach(([e, f]) => ol.removeEventListener(e, f)); };
  }, [lines]);

  const play = (l: LyricLine) => tell((e) => { e.touch(); e.seek(l.start!); if (!cd.now.playing) e.press('play'); });
  const step = (e: KeyboardEvent<HTMLOListElement>) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key], rows = [...e.currentTarget.querySelectorAll('button')], to = by && rows[rows.indexOf(e.target as HTMLButtonElement) + by];
    if (!to) return;
    e.preventDefault(); to.focus();
  };
  return (
    <ol className="lines" ref={list} aria-label="Lyrics" onKeyDown={step} {...side(lyrics)}>
      {lines.map((l, n) => (
        <li key={n} data-other={(l.who ?? 0) % 2 === 1 || undefined} data-back={l.back}>
          <button className="line" dir="auto" tabIndex={n ? -1 : 0} onClick={() => play(l)}>
            {l.words ? l.words.map((w, i) => <span key={i} style={{ '--long': `${Math.min(1.5, Math.max(0.15, w.end - w.start)).toFixed(2)}s` } as CSSProperties}>{w.text}</span>) : l.text}
            <Under line={l} />
          </button>
        </li>
      ))}
    </ol>
  );
}

// ---------- translation and pronunciation ----------
// Each language by its own name; the two ways of writing Chinese are told apart by that.
const LANGUAGES = 'en es fr de it pt nl sv da no fi pl cs ro hu el uk ru tr he ar fa hi bn id vi th ko ja zh-CN zh-TW'.split(' ');
const nameOf = (code: string) => { const by = { 'zh-CN': 'zh-Hans', 'zh-TW': 'zh-Hant' }[code] ?? code, name = new Intl.DisplayNames([by], { type: 'language' }).of(by) ?? code; return name[0].toLocaleUpperCase(by) + name.slice(1); };

function Languages({ foreign }: { foreign: boolean }) {
  const { translateTo, pronounce } = usePreferences(), [open, setOpen] = useState(false), [trouble, setTrouble] = useState(''), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const leave = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener('pointerdown', leave, true);
    return () => removeEventListener('pointerdown', leave, true);
  }, [open]);
  const change = (c: Preferences) => { setTrouble(''); prefer(c).catch((e: Error) => setTrouble(e.message)); };
  // The keys that work the player have their own meaning in here.
  const keys = (e: KeyboardEvent) => { if (e.key === 'Escape' && open) { setOpen(false); button.current?.focus(); } else if (!open) return; e.stopPropagation(); };
  return (
    <div className="languages" ref={box} onKeyDown={keys}>
      <button ref={button} className="text-btn" aria-expanded={open} onClick={() => setOpen(!open)}>Translate</button>
      {open && (
        <div role="group" aria-label="Translation and pronunciation">
          <label>Translation<select aria-label="Translation" value={translateTo} onChange={(e) => change({ translateTo: e.target.value })}><option value="">Off</option>{LANGUAGES.map((l) => <option key={l} value={l} lang={l}>{nameOf(l)}</option>)}</select></label>
          {foreign && <label>Pronunciation<input type="checkbox" role="switch" checked={pronounce} onChange={(e) => change({ pronounce: e.target.checked })} /></label>}
          {trouble && <p role="alert">{trouble}</p>}
        </div>
      )}
    </div>
  );
}
