import { Link, createFileRoute, redirect, useNavigate, useRouterState } from '@tanstack/react-router';
import { Bars, type Bar } from '~/components/Bars';
import { Bones, Empty, Faces, Jewel, Section, Some, Songs, Sorter } from '~/components/discs';
import { Left, Right } from '~/components/icons';
import { getReplay } from '~/lib/api';
import { idOf } from '~/lib/collection';
import { settle } from '~/lib/listening';
import { usePreferences } from '~/lib/preferences';
import { compared, long, nameOf, say, times } from '~/lib/spans';
import type { Disc, Heard, Replay, Span } from '~/lib/types';
import '~/components/replay.css';

const SPANS: Record<Span, string> = { week: 'Week', month: 'Month', year: 'Year', all: 'All time' };

export const Route = createFileRoute('/replay')({
  validateSearch: (s: Record<string, unknown>): { by?: Span; on?: string } => ({
    ...(typeof s.by === 'string' && Object.hasOwn(SPANS, s.by) && { by: s.by as Span }), ...(/^\d{4}-\d\d-\d\d$/.test(String(s.on)) && { on: String(s.on) }),
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps: { by = 'month', on }, parentMatchPromise, location }) => {
    if (!(await parentMatchPromise).loaderData?.user) throw redirect({ to: '/sign-in', search: { next: location.href } });
    await settle(); // what was heard just now is in it
    return getReplay(by, on);
  },
  staleTime: 0, gcTime: 0,
  pendingMs: 400, // another month takes less, and until then the one before it stays
  pendingComponent: () => <><Head by={Route.useSearch().by} /><Bones n={5} /></>,
  component: ReplayPage,
});

function Head({ by = 'month' }: { by?: Span }) {
  const navigate = useNavigate();
  return (
    <>
      <title>Replay · Seedee</title>
      <header className="head"><h1>Replay</h1><Sorter label="How much to look back on" options={SPANS} now={by} pick={(by) => navigate({ to: '/replay', search: { by }, replace: true })} /></header>
    </>
  );
}

// What each bar is called, and the page about that month or year.
function barsOf({ parts, unit }: Replay): Bar[] {
  const n = parts.length;
  return parts.map(({ from, ms }, i) => {
    if (unit === 'day') return { ms, name: say(from, { weekday: 'long', day: 'numeric', month: 'long' }), label: n <= 7 ? say(from, { weekday: 'short' }) : i % 7 ? undefined : say(from, { day: 'numeric' }) };
    if (unit === 'month') return { ms, name: say(from, { month: 'long', year: 'numeric' }), label: i % Math.ceil(n / 12) ? undefined : say(from, { month: 'short' }), spare: i % Math.ceil(n / 6) > 0, link: { to: '/replay', search: { by: 'month', on: from } } };
    return { ms, name: from.slice(0, 4), label: from.slice(0, 4), link: { to: '/replay', search: { by: 'year', on: from } } };
  });
}
const MORE = ['', 'One', 'Two', 'Three', 'Four'];
const heard = (d: Disc) => d as Disc & Heard;

function ReplayPage() {
  const r = Route.useLoaderData(), { history } = usePreferences(), waiting = useRouterState({ select: (s) => s.status === 'pending' && s.location.pathname === '/replay' });
  if (r.few) return (
    <>
      <title>Replay · Seedee</title>
      {history
        ? <Empty title="Your Replay starts here" text={`${r.few < 5 ? `${MORE[r.few]} more ${r.few === 1 ? 'song' : 'songs'}` : 'Listen to a few songs'}, and you’ll find your favourites and how long you listened here.`}><Link className="cta" to="/">Pick a disc</Link></Empty>
        : <Empty title="Your history is off" text="Turn it on in the settings, and what you listen to from then on shows up here."><Link className="cta" to="/settings">Open the settings</Link></Empty>}
    </>
  );
  const season = [0, 11].includes(new Date().getMonth());
  return (
    <div className="replay" aria-busy={waiting || undefined}>
      <Head by={r.by} />
      {r.rewind && season && <Offer {...r.rewind} />}
      <div className="span">
        <Step to={r.earlier} by={r.by} label="Earlier"><Left /></Step>
        <h2>{nameOf(r)}</h2>
        <Step to={r.later} by={r.by} label="Later"><Right /></Step>
        {r.rewind && !season && <Link className="cta quiet" to="/rewind/$year" params={{ year: String(r.rewind.year) }}>Watch your {r.rewind.year} Rewind</Link>}
      </div>
      {!r.plays ? <p className="none">Nothing yet this {r.by}.</p> : (
        <>
          <p className="total">{long(r.ms)}</p>
          <p className="than">{compared(r) || times(r.plays, 'play')}</p>
          {r.parts.length > 1 && <Bars key={r.from + r.by} bars={barsOf(r)} label={`How long you listened each ${r.unit}`} />}
          <Section title="Artists"><Faces people={r.artists} sub={(a) => long(a.ms)} /></Section>
          <Section title="Records"><Some key={r.from + r.by} discs={r.discs} n={5} sub={(d) => [long(heard(d).ms), d.artist]} /></Section>
          <Section title="Songs"><Songs discs={r.songs} sub={(d) => [d.artist, times(heard(d).plays, 'play')]} /></Section>
        </>
      )}
    </div>
  );
}

function Step({ to, by, label, children }: { to: string | null; by: Span; label: string; children: React.ReactNode }) {
  const navigate = useNavigate();
  return by === 'all' ? null : <button className="round" type="button" aria-label={label} disabled={!to} onClick={() => navigate({ to: '/replay', search: { by, on: to! }, replace: true })}>{children}</button>;
}

// In December and January, for the year that ends.
function Offer({ year, discs }: { year: number; discs: Disc[] }) {
  return (
    <Link className="offer" to="/rewind/$year" params={{ year: String(year) }}>
      <span><strong>Your {year} Rewind</strong>The year, as you heard it</span>
      <span className="fan" aria-hidden="true">{discs.map((d) => <Jewel key={idOf(d)} disc={d} />)}</span>
    </Link>
  );
}
