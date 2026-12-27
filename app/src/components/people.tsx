// Somebody's page: who they are, their room, and their discs. One's own is changed where one sees it.
import { Link, useNavigate, useRouter } from '@tanstack/react-router';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type MouseEvent, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { changeProfile, former, putPicture, removePicture, rename } from '~/lib/api';
import { idOf, text, who } from '~/lib/collection';
import { usePopup } from '~/lib/popup';
import { smaller } from '~/lib/portrait';
import { HERE, server, source, type Refused } from '~/lib/server';
import type { Disc, Profile, Somebody } from '~/lib/types';
import { say, useCollection, useUser } from '~/lib/use';
import { isBurned } from '../../../server/app/services/cd.js';
import { NAMELESS } from '../../../server/app/services/ids.js';
import { Avatar } from './Avatar';
import { Grid, Job, PlayButton, Section, Some, Sorter, Tile, artistAndYear, count } from './discs';
import { Camera, Check, Cross, Eye, Left, Lock, Plus } from './icons';
import { RoomCube } from './RoomCube';
import { Switch } from './settings';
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
  const [plain, setPlain] = useState(false), [editing, setEditing] = useState<{ at: Begin; n: number; typed: boolean } | null>(null), own = p.me && !plain; // `plain`: one's own as others see it
  const back = useRef<HTMLButtonElement>(null), pressed = useRef<HTMLElement>(null), seen = useRef<HTMLButtonElement>(null), was = useRef(plain);
  const router = useRouter(), known = useUser()?.handle;
  useEffect(() => { if (of.me && known && known !== of.handle) void router.invalidate(); }, [of]); // it was changed on another device, and the menu still has the one before
  useEffect(() => { if (was.current !== plain) (plain ? back : seen).current?.focus(); was.current = plain; }, [plain]); // what was pressed is gone
  const edit = (at: Begin) => (e: MouseEvent<HTMLElement>) => { const typed = !e.detail; pressed.current = e.currentTarget; setEditing((was) => ({ at, n: (was?.n ?? 0) + 1, typed })); }; // Safari doesn't give what is pressed the focus, so it wouldn't find the way back to it by itself
  return (
    <>
      <title>{`${p.name} · Seedee`}</title>
      {plain && <div className="as-others"><p>{p.seen ? 'This is what others see.' : 'This is what others would see. For now nobody can find you.'}</p><button className="cta quiet" type="button" ref={back} onClick={() => setPlain(false)}>Back to editing</button></div>}
      <header className="person">
        <Portrait of={p} edit={own ? edit('picture') : undefined} />
        <div className="about">
          <div className="names"><h1>{own ? <button type="button" aria-haspopup="dialog" title="Edit your profile" onClick={edit('name')}><bdi>{p.name}</bdi></button> : <bdi>{p.name}</bdi>}</h1>{!NAMELESS.test(p.handle) && <p className="handle">@{p.handle}</p>}</div>
          {p.line && <p className="motto"><bdi>{p.line}</bdi></p>}
          <p className="facts">{count(p.discs, 'disc')}, since {since(p.since)}</p>
          {own && <div className="buttons">
            <button className="cta quiet" type="button" aria-haspopup="dialog" onClick={edit('all')}>Edit</button>
            <Seen of={p} at={seen} look={() => setPlain(true)} moved={moved} move={setMoved} />
          </div>}
          {!own && p.seen && <CopyLink to={linkTo(p.handle)} />}
        </div>
        <div className="cube"><RoomCube of={plain ? { ...p, me: false } : p} /></div>
      </header>
      {own ? <OwnBurned of={p} /> : p.burned.length > 0 && <Section title="Burned discs"><Grid discs={p.burned} sub={(d) => [d.artist]} each={(d) => <><Tile disc={d} sub={() => [d.artist]} /><PlayButton disc={d} /></>} /></Section>}
      <Shelf of={p} />
      {editing && <Editing key={editing.n /* the one before may have shut and not be gone yet */} of={p} at={editing.at} close={() => { setEditing(null); pressed.current?.blur(); pressed.current?.focus({ preventScroll: true, focusVisible: editing.typed }); /* WebKit would draw the ring for the mouse too */ }} />}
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
/** After a change: the page is at another address if the handle is another now. Somebody who has gone on to another page meanwhile stays there. */
function useChanged() {
  const router = useRouter(), navigate = useNavigate(), path = () => router.state.location.pathname, was = path();
  return async ({ handle }: { handle: string }) => { if (path() === was) await navigate({ to: '/people/$handle', params: { handle }, replace: true }); await router.invalidate({ sync: true }); };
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

function Portrait({ of: p, edit }: { of: Profile; edit?(e: MouseEvent<HTMLElement>): void }) {
  const face = <Avatar name={p.name} picture={p.picture} />, does = p.picture ? 'Change your picture' : 'Add a picture';
  return edit ? <button className="face-key" type="button" aria-haspopup="dialog" aria-label={does} title={does} onClick={edit}>{face}<Hint on={p.picture} /></button> : face;
}
const Hint = ({ on }: { on: unknown }) => (on ? <span className="over"><Camera /></span> : <span className="badge"><Plus /></span>);

type Begin = 'name' | 'picture' | 'all'; // what was pressed to change something
type Chosen = { src: string | null; get?(): Promise<Blob> }; // the picture there shall be, or that there shall be none

// All that one says of oneself, in one dialog over the page, which stays as it is behind it. Nothing is changed before *Save*, the picture neither.
function Editing({ of: p, at, close }: { of: Profile; at: Begin; close(): void }) {
  const changed = useChanged(), user = useUser(), nameless = NAMELESS.test(p.handle), id = useId(), box = useRef<HTMLDialogElement>(null), form = useRef<HTMLFormElement>(null), cover = useRef<HTMLButtonElement>(null), beside = useRef(false);
  const [chosen, setChosen] = useState<Chosen | null>(null), [picking, setPicking] = useState(false), [busy, setBusy] = useState(false), [trouble, setTrouble] = useState(''), [warned, setWarned] = useState(false);
  const was = useRef({ name: p.name, handle: nameless ? '' : p.handle, line: p.line }); // what the fields began with, or was saved from here since
  const covers = useMemo(() => p.shelf.filter((d) => d.art || d.slug).reverse(), [p]), picture = chosen ? chosen.src : p.picture, file = () => box.current!.querySelector<HTMLInputElement>('[type=file]')!;
  useEffect(() => {
    if (!box.current!.open) box.current!.showModal();
    // A finger that pressed *Edit* hasn't said yet what is to be changed, and the keys of a phone would cover half of it.
    if (at === 'picture') file().focus(); else if (at === 'name' || !matchMedia('(pointer: coarse)').matches) form.current!.querySelector<HTMLInputElement>('[name=name]')!.focus();
  }, []);
  useEffect(() => { const src = chosen?.src; return () => { if (src?.startsWith('blob:')) URL.revokeObjectURL(src); }; }, [chosen]);
  useEffect(() => { if (picking) box.current!.querySelector<HTMLElement>('.covers li button')!.focus(); }, [picking]);

  const choose = (what: Chosen | null) => { setChosen(what); setTrouble(''); }, back = () => { flushSync(() => setPicking(false)); cover.current?.focus(); };
  const take = async (f: File) => {
    const made = smaller(f); choose({ src: URL.createObjectURL(f), get: () => made });
    if (await made === f) setTrouble('This device can’t show that picture. Save to try it all the same.');
  };
  const from = (d: Disc) => async () => { const from = await source(d.art ?? `/art/${d.slug}.jpg`), r = await fetch(from.src).catch(() => null).finally(from.free); if (!r?.ok) throw new Error('That cover didn’t load. Try another one.'); return smaller(await r.blob()); };

  const save = async (f: FormData) => {
    const said = (k: string) => String(f.get(k)).trim(), name = said('name'), handle = said('handle').replace(/^@/, '').toLowerCase(), line = said('line'), old = was.current;
    if (!name) throw new Error('Your name needs at least one letter');
    // Only what was changed here: the rest may be another by now, from another device or from this one, whose last picture took its time. And with nothing to change it still says what the handle is by now. And first what can be refused: a handle may be somebody else’s, and a file no picture.
    const file = await chosen?.get?.(); // before anything is sent: a cover may not load
    let now = await changeProfile({ ...(line !== old.line && { line }), ...(handle !== old.handle && { handle }) });
    Object.assign(old, { line, handle }); if (user && now.handle !== p.handle) former.set(p.handle, user.id);
    try {
      if (chosen) now = file ? await putPicture(file) : await removePicture();
      if (name !== old.name) { await rename(name); old.name = name; }
    } catch (e) { if ((e as Refused).status) await changed(now); throw e; } // so that what got through shows, also if something after it was refused. Without a connection there would be no page to show it on, and what is in here would go with it
    await changed(now);
  };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); if (busy) return;
    setBusy(true); setTrouble(''); setWarned(false);
    try { await save(new FormData(e.currentTarget)); say('Your profile is saved'); box.current?.close(); } catch (x) { const { message } = x as Error; if (box.current) setTrouble(message); else say(message); /* it was shut meanwhile */ } finally { setBusy(false); }
  };
  // A press beside it shuts it only while nothing would be lost by that, and one that began in a field, to mark what is in it, is none.
  const same = () => !chosen && [...form.current!.querySelectorAll<HTMLInputElement>('input[name]')].every((i) => i.value === i.defaultValue);
  const press = (e: MouseEvent) => { if (e.target !== box.current || !beside.current) return; if (same()) box.current!.close(); else setWarned(true); };

  return (
    <dialog className="details" aria-labelledby={id} ref={box} onClose={close} onMouseDown={(e) => { beside.current = e.target === box.current; if (beside.current) e.preventDefault(); /* somebody who was typing goes on */ }} onClick={press} onKeyDown={(e) => { if (e.key === 'Escape' && picking) { e.preventDefault(); back(); } }}>
      <div>
        <header><h2 id={id}>Profile details</h2><button type="button" aria-label="Close" title="Close" onClick={() => box.current!.close()}><Cross /></button></header>
        <form method="post" ref={form} aria-busy={busy || undefined} onSubmit={submit} onInvalidCapture={() => { flushSync(() => setPicking(false)); form.current!.querySelector<HTMLElement>(':invalid')!.focus(); } /* what is wrong has to be seen, and an older Safari doesn’t go to what has only just come back */}>
          <div className="look-like">
            <label className="face-key"><Avatar name={p.name} picture={picture} /><Hint on={picture} /><input id={`${id}file`} type="file" accept="image/jpeg,image/png,image/webp,image/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void take(f); }} /></label>
            <div>
              <label htmlFor={`${id}file`}>Choose a picture</label>
              {covers.length > 0 && <button type="button" ref={cover} aria-expanded={picking} onClick={() => setPicking(!picking)}>Use a cover</button>}
              {picture && <button type="button" onClick={() => { choose(p.picture ? { src: null } : null); file().focus(); }}>Remove picture</button>}
            </div>
          </div>
          <div className="says" data-picking={picking || undefined}>
            <div>
              <label>Name<input name="name" autoComplete="name" defaultValue={was.current.name} required maxLength={80} /></label>
              <label>Handle<input name="handle" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} defaultValue={was.current.handle} required={!nameless} maxLength={25} /><small>3 to 24 letters from a to z, digits, dots and underscores. {nameless ? 'Leave it empty and you get one from your name when others can find you.' : 'Links to the old one stop working.'}</small></label>
              <label>One line about you<input name="line" autoComplete="off" defaultValue={was.current.line} maxLength={160} /></label>
            </div>
            {picking && <div className="covers">
              <button className="text-btn" type="button" onClick={back}><Left />Back</button>
              <ul aria-label="Your covers">{covers.map((d) => <li key={idOf(d)}><button type="button" aria-label={`${d.title}, ${d.artist}`} title={d.title} onClick={() => { choose({ src: d.art ?? `/art/${d.slug}.jpg`, get: from(d) }); back(); }}><img src={d.art ?? `/art/${d.slug}.jpg`} alt="" loading="lazy" decoding="async" /></button></li>)}</ul>
            </div>}
          </div>
          <p className={trouble ? 'trouble' : undefined} role="alert">{trouble || (warned && 'Press Save to keep what you changed.')}</p>
          <button className="cta" type="submit" aria-busy={busy || undefined}>Save</button>
        </form>
      </div>
    </dialog>
  );
}
