// What is kept on this device, as somebody sees it: the line on a record's page, the mark in the collection and
// its place in the account. What happens behind it is in lib/keeping.ts.
import { useEffect, useRef, type ReactNode } from 'react';
import { retryDownload } from '~/lib/api';
import { idOf } from '~/lib/collection';
import { refreshDownloads, useOffline, type Offline } from '~/lib/downloads';
import { allow, canKeep, canPlay, keepAll, keepHere, letGo, removeAll, useDevice, useHere, type Here } from '~/lib/keeping';
import { NOT_KEPT } from '~/lib/kept';
import { useLive } from '~/lib/live';
import { HERE, isApp, link, server } from '~/lib/server';
import type { Album, Disc } from '~/lib/types';
import { say, useCollection } from '~/lib/use';
import { Job, Sorter, count } from './discs';
import { Here as HereIcon } from './icons';
import { Row, Switch } from './settings';
import './device.css';

const size = (bytes: number) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`);

// ---------- a record's page ----------
const WAITS: Record<NonNullable<Here['waits']>, string> = {
  away: 'Comes to this device when the server is back',
  server: 'Comes to this device once the server has it',
  turn: 'Waiting to come to this device…',
  ...NOT_KEPT,
};
const where = () => (server.place === HERE ? 'this computer' : 'the server');
const SAVED: Record<Offline['is'], (o: Offline) => string> = {
  waiting: () => `Waiting to be saved on ${where()}…`,
  saving: (o) => `Being saved on ${where()}… ${o.n} of ${o.of}`,
  saved: () => '',
  partly: (o) => `${o.n} of ${o.of} songs are saved on ${where()}.`,
  failed: () => `Couldn’t save this disc on ${where()}.`,
  not: () => `Not saved on ${where()} yet.`,
};
// One line about where the songs are, and what can be done about it. Once a record is on its way to this device, that
// is what counts; until then it is the server, and only while there is something to say. `disc` is the one on the
// shelf, which can be another edition than the page is about. `children` go at the end.
export function Whereabouts({ disc, children }: { disc: Album; children: ReactNode }) {
  const o = useOffline(disc), here = useHere(disc), { up } = useLive(link), line = useRef<HTMLParagraphElement>(null), is = here?.is ?? 'no';
  useEffect(() => { void refreshDownloads(); }, []);
  const known = !!o || is !== 'no' || !up || idOf(disc).startsWith('own:'), keep = () => keepHere(disc), save = async () => { await retryDownload(idOf(disc)); await refreshDownloads(); };
  const text = is === 'whole' ? <><HereIcon />On this device</>
    : here && is === 'coming' ? <>Coming to this device…<span aria-hidden="true"> {Math.floor(here.part * 100)}%</span></>
    : here && is === 'partly' ? `${here.n} of ${count(disc.tracks.length, 'song')} came to this device. The rest won’t download.`
    : here && is === 'waiting' ? WAITS[here.waits!]
    : !up ? 'Not on this device' : o && SAVED[o.is](o);
  const again = is === 'partly' || here?.waits === 'full' ? { text: 'Try again', job: keep } : is === 'no' && up && o?.again && { text: o.tried ? 'Try saving again' : `Save on ${where()}`, job: save };
  return (
    <p className="saved" id="where" tabIndex={-1} ref={line} data-away={canPlay(disc) ? undefined : true} data-late={!known || undefined}>
      <span role="status">{text}</span>
      {again && <Job className="text-btn" job={() => { line.current!.focus(); return again.job(); } /* this button goes away with it */}>{again.text}</Job>}
      {here && <Job className="text-btn" job={is === 'no' ? keep : () => letGo(disc)}>{is === 'no' ? 'Keep on this device' : is === 'whole' || is === 'partly' ? 'Remove from this device' : 'Stop'}</Job>}
      {children}
    </p>
  );
}

// ---------- the collection ----------
/** The small mark of a disc that is on this device, or on its way. */
export function Mark({ disc }: { disc: Disc }) {
  const here = useHere(useCollection().find(disc)), is = here?.is;
  if (is !== 'whole' && is !== 'coming') return null;
  return <span className="here-mark" data-coming={is === 'coming' || undefined} title={is === 'whole' ? 'On this device' : 'Coming to this device'}><HereIcon /><span className="sr">{is === 'whole' ? 'On this device. ' : 'Coming to this device. '}</span></span>;
}
/** Whether a disc on the shelf can't be played now. */
export function useAway(disc: Disc) { const a = useCollection().find(disc); useHere(a); return !!a && !canPlay(a); }

// ---------- the account ----------
const GB: Record<string, string> = { 1: '1 GB', 5: '5 GB', 20: '20 GB', 50: '50 GB' };
/** How many discs there is something of here. */
export function useDiscsHere() { return useDevice().discs; }
export function KeepAll() {
  const { auto, trouble, bytes, discs } = useDevice(), all = useCollection().discs.length, { up } = useLive(link);
  if (!canKeep()) return null;
  const note = trouble ? <span className="trouble" role="alert">{NOT_KEPT[trouble]}</span>
    : discs ? `${auto && discs < all ? `${discs} of ${count(all, 'disc')}` : count(discs, 'disc')}, ${size(bytes)}`
    : auto && up && all > 0 && 'Coming to this device…';
  return <Switch on={auto} change={keepAll} note={note}>Keep my collection on this device</Switch>;
}
/** How much of the device it may take, and giving that back. Only there once there is something to it. */
export function Space() {
  const { auto, limit, discs } = useDevice();
  if (!canKeep() || !auto && !discs) return null;
  return (
    <Row title="Space on this device" now={auto ? `${limit / 1e9} GB` : undefined}>{(close) => (
      <>
        {!isApp && !window.isSecureContext && <p>This page comes from the server, so keep it open. The Seedee app opens without it.</p>}
        <div className="buttons">
          {auto && <Sorter label="Space on this device" options={GB} now={String(limit / 1e9)} pick={(n) => { allow(Number(n) * 1e9).catch((e: Error) => say(e.message)); }} />}
          {discs > 0 && <Job className="cta quiet" job={async () => { await removeAll(); close(); document.querySelector<HTMLElement>('.switch input')?.focus(); /* this row is gone with the last of them, and the switch is off */ }}>Remove {count(discs, 'disc')}</Job>}
        </div>
      </>
    )}</Row>
  );
}
