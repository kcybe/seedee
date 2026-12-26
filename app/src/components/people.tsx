// Somebody's page: who they are, their room, and their discs. One's own is changed where one sees it.
import { Link, useNavigate, useRouter } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { changeProfile, putPicture, removePicture, rename } from '~/lib/api';
import { idOf, text, who } from '~/lib/collection';
import { usePopup } from '~/lib/popup';
import { smaller } from '~/lib/portrait';
import { HERE, server, source } from '~/lib/server';
import type { Disc, Profile, Somebody } from '~/lib/types';
import { say, useCollection, useUser } from '~/lib/use';
import { isBurned } from '../../../server/app/services/cd.js';
import { NAMELESS } from '../../../server/app/services/ids.js';
import { Avatar } from './Avatar';
import { Grid, Job, PlayButton, Section, Some, Sorter, Tile, artistAndYear, count } from './discs';
import { Camera, Check, Eye, Lock, Plus } from './icons';
import { RoomCube } from './RoomCube';
import { Form, Switch } from './settings';
import './people.css';

export function Persons({ people }: { people: Somebody[] }) {
  return (
    <ul className="persons">
      {people.map((p) => <li key={p.handle}><Link to="/people/$handle" params={{ handle: p.handle }}><Avatar name={p.name} picture={p.picture} /><span><strong><bdi>{p.name}</bdi></strong><span>@{p.handle} · {count(p.discs, 'disc')}</span></span></Link></li>)}
    </ul>
  );
}

/** Where others find a page, or nothing if that is no address of theirs: a server on this computer is only there for itself. */
export function linkTo(handle: string) {
  const { origin, hostname } = new URL(server.address || location.origin);
  return server.place === HERE || /^(localhost|127(\.\d+){3}|\[::1\]|.+\.localhost)$/.test(hostname) ? null : `${origin}/people/${handle}`;
}
const since = (at: number) => new Date(at).toLocaleDateString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });

type Moved = Pick<Somebody, 'handle'> & { seen: boolean };

export function PersonPage({ of }: { of: Profile }) {
  const [moved, setMoved] = useState<Moved | null>(null), p = useMemo(() => (moved ? { ...of, ...moved } : of), [of, moved]); // see Seen
  const [plain, setPlain] = useState(false), [editing, setEditing] = useState(false), own = p.me && !plain; // `plain`: one's own as others see it
  const back = useRef<HTMLButtonElement>(null), edit = useRef<HTMLButtonElement>(null), seen = useRef<HTMLButtonElement>(null), was = useRef(plain);
  const router = useRouter(), known = useUser()?.handle;
  useEffect(() => { if (of.me && known && known !== of.handle) void router.invalidate(); }, [of]); // it was changed on another device, and the menu still has the one before
  useEffect(() => { if (was.current !== plain) (plain ? back : seen).current?.focus(); was.current = plain; }, [plain]); // what was pressed is gone
  return (
    <>
      <title>{`${p.name} · Seedee`}</title>
      {plain && <div className="as-others"><p>{p.seen ? 'This is what others see.' : 'This is what others would see. For now nobody can find you.'}</p><button className="cta quiet" type="button" ref={back} onClick={() => setPlain(false)}>Back to editing</button></div>}
      <header className="person">
        <Portrait of={p} own={own} />
        {own && editing ? <Editing of={p} close={() => { setEditing(false); requestAnimationFrame(() => edit.current?.focus()); }} /> : (
          <div className="about">
            <div className="names"><h1><bdi>{p.name}</bdi></h1>{!NAMELESS.test(p.handle) && <p className="handle">@{p.handle}</p>}</div>
            {p.line && <p className="motto"><bdi>{p.line}</bdi></p>}
            <p className="facts">{count(p.discs, 'disc')}, since {since(p.since)}</p>
            {own && <div className="buttons">
              <button className="cta quiet" type="button" ref={edit} onClick={() => setEditing(true)}>Edit</button>
              <Seen of={p} at={seen} look={() => setPlain(true)} moved={moved} move={setMoved} />
            </div>}
            {!own && p.seen && <CopyLink to={linkTo(p.handle)} />}
          </div>
        )}
        <div className="cube"><RoomCube of={plain ? { ...p, me: false } : p} /></div>
      </header>
      {own ? <OwnBurned of={p} /> : p.burned.length > 0 && <Section title="Burned discs"><Grid discs={p.burned} sub={(d) => [d.artist]} each={(d) => <><Tile disc={d} sub={() => [d.artist]} /><PlayButton disc={d} /></>} /></Section>}
      <Shelf of={p} />
    </>
  );
}

const toPlay = (d: Disc) => <><Tile disc={d} sub={artistAndYear} /><PlayButton disc={d} /></>;

// ---------- their discs ----------
// As they came they are in the order in which they were added.
const SORTS = {
  added: { name: 'Last added', by: null },
  artist: { name: 'Artist', by: (a: Disc, b: Disc) => text(who(a), who(b)) || (a.year ?? 9999) - (b.year ?? 9999) || text(a.title, b.title) },
  title: { name: 'Title', by: (a: Disc, b: Disc) => text(a.title, b.title) || text(who(a), who(b)) },
  year: { name: 'Year', by: (a: Disc, b: Disc) => (b.year ?? 0) - (a.year ?? 0) || text(who(a), who(b)) },
};
type Sort = keyof typeof SORTS;
const NAMES = Object.fromEntries(Object.entries(SORTS).map(([k, s]) => [k, s.name])) as Record<Sort, string>;

function Shelf({ of: p }: { of: Profile }) {
  const collection = useCollection(), [sort, setSort] = useState<Sort>('added'), [both, setBoth] = useState(false);
  // Only this device puts the two shelves side by side. Worked out once, so that what is added from here stays where it was pressed.
  const shared = useMemo(() => (p.me ? [] : p.shelf.filter((d) => collection.find(d))), [p]), now = p.me ? 0 : p.shelf.filter((d) => collection.find(d)).length;
  const discs = useMemo(() => { const some = both ? shared : p.shelf, { by } = SORTS[sort]; return by ? [...some].sort(by) : [...some].reverse(); }, [p, both, sort, shared]);
  if (!p.shelf.length) return <Section title="Discs"><p className="none">{p.me ? 'What you add in the store stands here.' : 'There is nothing on this shelf yet.'}</p></Section>;
  return (
    <section>
      <div className="head"><h2>Discs</h2><div className="tools">
        {shared.length > 0 && <button className="both" type="button" aria-pressed={both} onClick={() => setBoth(!both)}><Check />You both have {count(now, 'disc')}</button>}
        {p.shelf.length > 1 && <Sorter label="Sort the discs" options={NAMES} now={sort} pick={setSort} />}
      </div></div>
      <Some key={`${sort} ${both}`} discs={discs} n={60} sub={artistAndYear} each={p.me ? toPlay : undefined} />
    </section>
  );
}

// One's own burned discs, each of which can be put on the page.
function OwnBurned({ of: p }: { of: Profile }) {
  const collection = useCollection(), router = useRouter(), discs = collection.discs.filter(isBurned).sort((a, b) => (b.at ?? 0) - (a.at ?? 0)), shown = p.burned.map(idOf);
  // The server is told all of them each time. So it is one after the other, and each goes by what the one before made of them, or the second of two pressed quickly would undo the first.
  const queue = useRef<Promise<unknown>>(Promise.resolve()), waiting = useRef(0), now = useRef(shown);
  if (!discs.length) return null;
  const put = (d: Disc) => {
    const id = idOf(d), on = !shown.includes(id);
    if (!waiting.current++) now.current = shown;
    const job = queue.current.then(async () => {
      const others = now.current.filter((o) => o !== id), next = on ? [...others, id] : others;
      await changeProfile({ burned: next }); now.current = next;
      await router.invalidate({ sync: true });
    }).finally(() => { waiting.current--; });
    queue.current = job.catch(() => {});
    return job;
  };
  return (
    <Section title="Burned discs">
      <p className="why">Others see only those with a tick.</p>
      <Grid discs={discs} sub={(d) => [d.artist]} each={(d) => { const on = shown.includes(idOf(d)); return <><Tile disc={d} sub={() => [on ? 'On your profile' : 'Only you see it']} /><Job className="dot" aria-pressed={on} aria-label={`Show ${d.title} on your profile`} title={on ? 'On your profile' : 'Show on your profile'} job={() => put(d)}><Plus /><Check /></Job></>; }} />
    </Section>
  );
}

// ---------- one's own ----------
/** After a change: the page is at another address if the handle is another now. */
function useChanged() {
  const router = useRouter(), navigate = useNavigate();
  return async ({ handle }: { handle: string }) => { await navigate({ to: '/people/$handle', params: { handle }, replace: true }); await router.invalidate({ sync: true }); };
}

// Who can find it: a word on a button, and behind it the switch, with what they get and never get beside it before it is pressed.
// The first time they get a handle by it, and so the page another address. It goes there when this is shut: a new page takes the focus, and would shut it.
function Seen({ of: p, at, look, moved, move }: { of: Profile; at: RefObject<HTMLButtonElement | null>; look(): void; moved: Moved | null; move(to: Moved | null): void }) {
  const router = useRouter(), changed = useChanged(), { open, setOpen, button, around } = usePopup(), panel = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; panel.current!.querySelector('input')!.focus({ preventScroll: true }); panel.current!.scrollIntoView({ block: 'nearest' }); }, [open]);
  useEffect(() => { if (!open && moved) void changed(moved).then(() => move(null)); }, [open, moved]);
  const change = async (seen: boolean) => { const { handle } = await changeProfile({ seen }); if (handle !== p.handle || moved) move({ handle, seen }); else await router.invalidate({ sync: true }); };
  return (
    <div className="seen" {...around}>
      <button className="cta quiet" type="button" ref={(b) => { button.current = at.current = b; }} aria-haspopup="dialog" aria-expanded={open} aria-label={`Who can see your profile: ${p.seen ? 'anyone on this server' : 'only you'}`} onClick={() => setOpen(!open)}>{p.seen ? <><Eye />On this server</> : <><Lock />Only you</>}</button>
      {open && (
        <div className="menu" ref={panel} role="dialog" aria-label="Who can see your profile" tabIndex={-1}>
          <Switch on={p.seen} change={change} note={<><span>They see your name and handle, picture, line, room, discs (newest first), when you joined, and the burned discs you tick.</span><span>Never your e-mail, what you play, your hearts or your mixes.</span></>}>People on this server can find me</Switch>
          <div><button type="button" onClick={look}>See it as others do</button>{p.seen && <CopyLink to={linkTo(p.handle)} />}</div>
        </div>
      )}
    </div>
  );
}

function CopyLink({ to }: { to: string | null }) {
  const [shown, setShown] = useState(false);
  if (!to) return null;
  const copy = async () => { try { await navigator.clipboard.writeText(to); say('Link copied'); setShown(false); } catch { setShown(true); } }; // a page without https can't copy by itself
  return <div className="copy"><Job className="text-btn" job={copy}>Copy link</Job>{shown && <label>Copy this<input readOnly value={to} autoFocus onFocus={(e) => e.target.select()} /></label>}</div>;
}

function Editing({ of: p, close }: { of: Profile; close(): void }) {
  const changed = useChanged(), box = useRef<HTMLDivElement>(null), nameless = NAMELESS.test(p.handle);
  useEffect(() => { box.current!.querySelector('input')!.focus(); }, []);
  const save = async (f: FormData) => {
    const said = (k: string) => String(f.get(k)).trim(), name = said('name'), handle = said('handle').replace(/^@/, '').toLowerCase() || (nameless ? p.handle : ''), line = said('line');
    if (!name) throw new Error('Your name needs at least one letter');
    // Only what is another now: the rest may have been changed on another device since. And first what can be refused: a handle may be somebody else’s.
    const now = await changeProfile({ ...(line !== p.line && { line }), ...(handle !== p.handle && { handle }) });
    if (name !== p.name) await rename(name);
    await changed(now);
  };
  return (
    <div className="about" ref={box} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }}>
      <h1 className="sr">{p.name}</h1>
      <Form action="Save" done="Your profile is saved" close={close} job={save}>
        <label>Name<input name="name" autoComplete="name" defaultValue={p.name} required maxLength={80} /></label>
        <label>Handle<input name="handle" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} defaultValue={nameless ? '' : p.handle} required={!nameless} maxLength={25} /><small>3 to 24 letters from a to z, digits, dots and underscores. {nameless ? 'Leave it empty and you get one from your name when others can find you.' : 'Links to the old one stop working.'}</small></label>
        <label>One line about you<input name="line" autoComplete="off" defaultValue={p.line} maxLength={160} /></label>
      </Form>
      <button className="text-btn" type="button" onClick={close}>Cancel</button>
    </div>
  );
}

function Portrait({ of: p, own }: { of: Profile; own: boolean }) {
  const [open, setOpen] = useState(false), face = <Avatar name={p.name} picture={p.picture} />;
  if (!own) return face;
  const does = p.picture ? 'Change your picture' : 'Add a picture';
  return <><button className="face-key" type="button" aria-haspopup="dialog" aria-label={does} title={does} onClick={() => setOpen(true)}>{face}{p.picture ? <span className="over"><Camera /></span> : <span className="badge"><Plus /></span>}</button>{open && <Pictures of={p} close={() => setOpen(false)} />}</>;
}

// A file, one of one's covers, or the letter.
function Pictures({ of: p, close }: { of: Profile; close(): void }) {
  const box = useRef<HTMLDialogElement>(null), router = useRouter(), [busy, setBusy] = useState(false), [trouble, setTrouble] = useState('');
  const covers = useMemo(() => p.shelf.filter((d) => d.art || d.slug).reverse(), [p]);
  useEffect(() => { if (!box.current!.open) box.current!.showModal(); }, []);
  const take = async (job: () => Promise<unknown>, done: string) => {
    if (busy) return;
    setBusy(true); setTrouble('');
    try { await job(); await router.invalidate({ sync: true }); box.current?.close(); say(done); } catch (e) { setTrouble((e as Error).message); } finally { setBusy(false); }
  };
  const put = (picture: () => Promise<Blob>) => take(async () => putPicture(await smaller(await picture())), 'Your picture is changed');
  const cover = async (d: Disc) => { const from = await source(d.art ?? `/art/${d.slug}.jpg`), r = await fetch(from.src).catch(() => null).finally(from.free); if (!r?.ok) throw new Error('That cover didn’t load. Try another one.'); return r.blob(); };
  return (
    <dialog className="picker" aria-labelledby="picture-title" ref={box} onClose={close} onClick={(e) => { if (e.target === box.current) box.current.close(); }}>
      <div className="picker-card pictures" aria-busy={busy || undefined}>
        <h2 id="picture-title">Your picture</h2>
        <div className="buttons">
          <label className="cta file">Choose a file<input type="file" accept="image/jpeg,image/png,image/webp,image/*" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void put(async () => f); }} /></label>
          {p.picture && <button className="cta quiet" type="button" disabled={busy} onClick={() => void take(removePicture, 'Your picture is gone')}>Just the letter</button>}
        </div>
        {covers.length > 0 && <><h3>Or one of your covers</h3><ul>{covers.map((d) => <li key={idOf(d)}><button type="button" disabled={busy} aria-label={`${d.title}, ${d.artist}`} title={d.title} onClick={() => void put(() => cover(d))}><img src={d.art ?? `/art/${d.slug}.jpg`} alt="" loading="lazy" decoding="async" /></button></li>)}</ul></>}
        <p className="trouble" role="alert">{trouble}</p>
        <button className="text-btn" type="button" onClick={() => box.current?.close()}>Cancel</button>
      </div>
    </dialog>
  );
}
