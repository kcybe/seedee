// A new version of the desktop app: a slip on the shelf that says so, and a row in the settings to ask for it.
import { useEffect, useId, useRef, useState } from 'react';
import { useLive } from '~/lib/live';
import { fetchIt, lookNow, putAside, restartNow, slip, update } from '~/lib/update';
import { useThere } from '~/lib/use';
import { Job } from './discs';
import { Right } from './icons';
import { Row } from './settings';
import './update.css';

const mb = (bytes: number) => Math.round(bytes / 1e6);
const releaseOf = (page: string, version: string) => `${page}/tag/v${version}`;

/** Small, and folded until somebody wants to know more. It is there while the shelf is, and never over what plays. */
export function Slip() {
  const now = useLive(update), what = slip(now), [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), key = useRef<HTMLButtonElement>(null), id = useId();
  useThere('slip', !!what);
  useEffect(() => { if (!what) setOpen(false); }, [what]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const { found, ready, failed, got, trouble } = now;
  const line = what === 'got' ? (trouble ? 'The new version didn’t come' : `Getting Seedee ${found?.version}`)
    : what === 'failed' ? `Seedee ${failed!.version} didn’t go in` : what === 'ready' ? `Seedee ${ready} is ready` : what === 'found' ? `Seedee ${found!.version} is out` : '';
  const aside = () => { putAside(); document.getElementById('browse')?.focus({ preventScroll: true }); };
  return (
    <div className="slip" ref={box} onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); key.current?.focus(); } }}>
      <p className="sr" role="status">{line}</p>
      {what && <button className="slip-key" ref={key} type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><i aria-hidden="true" style={got?.total ? { '--f': `${(got.done / got.total) * 100}%` } as React.CSSProperties : undefined} />{line}<Right /></button>}
      {what && open && <section className="slip-card" id={id} aria-label="New version"><About what={what} aside={aside} /></section>}
    </div>
  );
}

function About({ what, aside }: { what: NonNullable<ReturnType<typeof slip>>; aside?(): void }) {
  const { found, ready, failed, got, trouble, way, page } = useLive(update);
  const later = (words = 'Later') => aside && <button className="cta quiet" type="button" onClick={aside}>{words}</button>;
  if (what === 'failed') return (
    <>
      <p>{failed!.why} You still have the version you had, and it works as before. You can also install the new one yourself.</p>
      <div className="buttons"><Get page={page} version={failed!.version} />{later('Close')}</div>
    </>
  );
  if (what === 'ready') return (
    <>
      <p>It goes in when you next open Seedee.</p>
      <div className="buttons"><Job className="cta" job={restartNow}>Restart now</Job>{later()}</div>
    </>
  );
  if (got) return (
    <>
      <p>You can go on listening meanwhile.</p>
      <progress max={1} value={got.total ? got.done / got.total : undefined} aria-label="Download" />
      <p className="amount">{got.done ? `${mb(got.done)} MB${got.total ? ` of ${mb(got.total)}` : ''}` : 'Starting…'}</p>
    </>
  );
  if (!found) return null;
  return (
    <>
      {trouble ? <p role="alert">{trouble}</p> : found.notes && <div className="new" tabIndex={0} role="group" aria-label="What is new">{found.notes}</div>}
      {way === 'package' && <p>Your system’s packages have Seedee, so it goes in through them. Download the .deb, and in its folder run <code>sudo apt install ./Seedee-{found.version}-linux-x64.deb</code></p>}
      {way === 'stuck' && <p>{/Mac/.test(navigator.platform) ? 'Seedee can’t replace itself where it is now. Move it to Applications and open it there, or install the new version yourself.' : 'Seedee may not write to the folder it is in, so it can’t replace itself. Install the new version yourself.'}</p>}
      <div className="buttons">
        {way === 'itself' ? <button className="cta" type="button" onClick={() => void fetchIt()}>Update now</button> : <Get page={page} version={found.version} />}
        {later()}
      </div>
    </>
  );
}
const Get = ({ page, version }: { page: string; version: string }) => <a className="cta" href={releaseOf(page, version)} target="_blank" rel="noreferrer">Get it on GitHub</a>;

/** In the settings: which version this is, and whether there is a newer one. */
export function Version() {
  const now = useLive(update), { version, way, found, ready, got, trouble } = now, [said, setSaid] = useState('');
  if (!version) return null;
  const newer = found && found.version !== ready ? found.version : null, what = got || trouble ? 'got' : newer ? 'found' : ready ? 'ready' : null;
  const ask = async () => { setSaid(''); try { if (!(await lookNow())) setSaid('This is the newest version.'); } catch (e) { setSaid((e as Error).message); } };
  return (
    <Row title="Version" now={newer ? `${version}, and ${newer} is out` : version}>{() => way === 'none' ? <p>This copy of Seedee has no releases to look at, so it stays as it is.</p> : (
      <div className="version">
        {what && <h3>{got ? `Getting Seedee ${found?.version}` : `Seedee ${what === 'ready' ? ready : newer}`}</h3>}
        {what && <About what={what} />}
        <p role="status">{said}</p>
        {!what && <div className="buttons"><Job className="cta quiet" job={ask}>Look now</Job></div>}
      </div>
    )}</Row>
  );
}
