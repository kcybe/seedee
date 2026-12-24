// When somebody listened: a bar for each day, month or year.
import { Link, type LinkProps } from '@tanstack/react-router';
import { useState, type CSSProperties, type KeyboardEvent } from 'react';
import { long } from '~/lib/spans';
import './bars.css';

export interface Bar { ms: number; name: string; label?: string; spare?: boolean; link?: LinkProps } // `label` is under it, unless it is `spare` and there is little room; `name` says it in full

// Half of a top that is easy to read: so many minutes or hours.
const STEPS = [5, 10, 15, 30, 60, 120, 180, 240, 360, 600].map((m) => m * 60_000), HOURS = 36e5;
const halfOf = (most: number) => STEPS.find((s) => s * 2 >= most) ?? [1, 1.5, 2, 3, 4, 5, 10].map((n) => n * 10 ** Math.floor(Math.log10(most / 2 / HOURS)) * HOURS).find((s) => s * 2 >= most)!;

export function Bars({ bars, label }: { bars: Bar[]; label: string }) {
  const [on, setOn] = useState<number | null>(null), half = halfOf(Math.max(...bars.map((b) => b.ms), 1)), now = on === null ? null : bars[on];
  // one stop for the Tab key, and the arrows from there
  const step = (e: KeyboardEvent<HTMLElement>) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) { e.preventDefault(); e.currentTarget.querySelectorAll<HTMLElement>('.bar-of')[Math.max(0, Math.min(bars.length - 1, (on ?? 0) + d))]?.focus(); }
  };
  return (
    <div className="bars" role="group" aria-label={label} data-on={on ?? undefined} style={{ '--n': bars.length } as CSSProperties}>
      {[2, 1].map((n) => <span key={n} className="rule" aria-hidden="true" style={{ bottom: `${n * 50}%` }}><small>{long(n * half)}</small></span>)}
      <ol onKeyDown={step} onPointerLeave={() => setOn(null)} onPointerMove={(e) => { const box = e.currentTarget.getBoundingClientRect(); setOn(Math.max(0, Math.min(bars.length - 1, Math.floor(((e.clientX - box.left) / box.width) * bars.length)))); }}>
        {bars.map((b, i) => {
          const how = { className: 'bar-of', 'aria-label': `${b.name}: ${long(b.ms)}`, tabIndex: i === (on ?? 0) ? 0 : -1, onFocus: () => setOn(i), onBlur: () => setOn(null), 'data-on': i === on ? '' : undefined, style: { '--h': b.ms / half / 2 } as CSSProperties };
          return <li key={b.name}>{b.link && b.ms > 0 ? <Link {...b.link} {...how}><i /></Link> : <span role="img" {...how}><i /></span>}<small aria-hidden="true" data-spare={b.spare || undefined}>{b.label}</small></li>;
        })}
      </ol>
      {now && <p className="tip" aria-hidden="true" style={{ '--x': `${((on! + 0.5) / bars.length) * 100}%`, '--h': now.ms / half / 2 } as CSSProperties}><strong>{long(now.ms)}</strong>{now.name}</p>}
    </div>
  );
}
