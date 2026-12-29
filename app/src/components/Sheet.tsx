// The sheet over the shelf: the collection, the store, artists, albums, search and the settings.
// It is open whenever the address is anything but "/". The page itself comes from the routes.
import { Link, useNavigate, useRouter, useRouterState, type AnyRouter } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { stepBack } from '~/lib/back';
import { isShelf, useHome } from '~/lib/home';
import { useLive } from '~/lib/live';
import type { Only } from '~/routes/search';
import { canListen } from '~/lib/listen';
import { link } from '~/lib/server';
import { toast, useOthers, useThere, useUser } from '~/lib/use';
import { Dock } from './Dock';
import { Glass, Left, Mic, Wordmark } from './icons';
import { Me } from './Me';
import { Recent, firstFound, led, seeking, walk } from './Recent';

const isRoom = (path: string) => /^\/people\/[^/]+\/room$/.test(path);
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// `start`: it is the page Seedee starts with, one's own room. Then it's no dialog for the browser, or a phone's Back would only try to shut it, and never lead out of Seedee.
function show(sheet: HTMLDialogElement, start = false) {
  if (sheet.open && sheet.matches(':modal') !== start) return;
  if (sheet.open) sheet.close(); if (start) sheet.show(); else sheet.showModal();
}
// The keyboard on a phone only comes up when the field gets the focus inside the tap, so this doesn't wait for the page.
export function openSearch(router: AnyRouter) {
  show(byId<HTMLDialogElement>('store'));
  const { pathname } = router.state.location; if (/^\/(shelf)?$/.test(pathname) || isRoom(pathname)) router.navigate({ to: '/store', state: { find: true } });
  byId<HTMLInputElement>('find').focus(); byId<HTMLInputElement>('find').select();
}

export function Sheet({ children }: { children: ReactNode }) {
  const sheet = useRef<HTMLDialogElement>(null), page = useRef<HTMLElement>(null), router = useRouter(), navigate = useNavigate();
  const { path, was, find } = useRouterState({ select: (s) => ({ path: s.location.pathname, was: s.resolvedLocation?.pathname, find: !!s.location.state.find }), structuralSharing: true }), { empty } = useLive(seeking);
  useLayoutEffect(() => { seeking.set({ empty: path === '/store' && document.activeElement?.id === 'find' }); }, [path]); // also for who has emptied a search
  const room = useHome(), open = !isShelf(path, room), start = path === '/'; // `start`: on this sheet that is one's own room
  useThere('sheet', open);

  useLayoutEffect(() => {
    if (open) show(sheet.current!, start); else if (sheet.current!.open) sheet.current!.close();
  }, [open, start]);
  // a new page takes the focus, unless somebody is typing, or has gone on from the field with the arrows before all of the page was there
  useEffect(() => {
    const at = document.activeElement; if (!open || at?.id === 'find' || (path === '/search' ? page.current!.contains(at) : at?.closest('.recent'))) return;
    page.current?.focus({ preventScroll: true });
  }, [open, was]);

  // Escape is a step back too, once nothing on the page or over it wanted the key. The browser would shut the sheet instead, and says so with `cancel`, which is
  // also how a phone's own Back comes in here.
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || [...document.querySelectorAll('dialog:modal')].some((d) => d !== sheet.current)) return;
      e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) stepBack(router);
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [open, router]);
  const close = () => { const { pathname } = router.state.location; if (pathname === '/' && !isShelf('/')) show(sheet.current!, true); else if (!isShelf(pathname)) navigate({ to: '/' }); }; // the browser can shut it all the same, if `cancel` comes twice without a press in between

  return (
    <dialog className="store" id="store" aria-label="Collection and store" ref={sheet} onCancel={(e) => { if (e.target !== e.currentTarget) return; /* a dialog in here, or a file that wasn't chosen after all */ e.preventDefault(); stepBack(router); }} onClose={() => { if (sheet.current!.open) return; /* the browser tells a moment later, and by then it can be open again */ close(); byId('browse')?.focus({ preventScroll: true }); } /* and not the link that opened it, or Enter would open it again */} data-scroll-restoration-id="sheet">
      <header className="bar">
        <div className="bar-lead">
          <button className="bar-btn" id="store-back" hidden={start} aria-label="Back" title="Back" onClick={() => stepBack(router)}><Left /></button>
          <Link className="bar-name" id="store-home" to="/" aria-label="Seedee, home" title="Home" onClick={() => { if (start) stepBack(router); /* there already, so only out of what is open */ }}><Wordmark /></Link>
          <Find />
        </div>
        <nav className="tabs" aria-label="Pages"><Link to="/collection">Collection</Link><Link to="/store">Store</Link></nav>
        {open && (start || isRoom(path)) && <button type="button" className="bar-btn seek" aria-label="Search" title="Search (/)" onClick={() => openSearch(router)}><Glass /></button>}
        {open && <Me />}
      </header>
      <main className="page" id="page" tabIndex={-1} ref={page} onKeyDown={path === '/search' || path === '/store' && (find || empty) ? walk : undefined} onClickCapture={path === '/search' ? (e) => { if ((e.target as Element).closest('li') && !(e.target as Element).closest('.dots')) led(router); } : undefined}>{path === '/store' && (find || empty) && <Recent />}{children}</main>
      <Dock />
      <Note id="store-note" />
    </dialog>
  );
}

export function Note({ id, className = '' }: { id: string; className?: string }) {
  const { text, on, act } = useLive(toast);
  return <p className={`note ${className}`} id={id} role="status" data-on={on ? '' : undefined}>{text}{act && <button type="button" onClick={() => { toast.set({ on: false }); act.job(); }}>{act.name}</button>}</p>;
}

function Find() {
  const router = useRouter(), navigate = useNavigate(), user = useUser(), others = useOthers(), { up } = useLive(link);
  const asked = useRouterState({ select: (s) => (s.location.pathname === '/search' ? String((s.location.search as { q?: string }).q ?? '') : '') });
  const [text, setText] = useState(asked), timer = useRef<ReturnType<typeof setTimeout>>(undefined), field = useRef<HTMLInputElement>(null);
  useEffect(() => { if (document.activeElement !== field.current || !asked) setText(asked); }, [asked]);
  // Whoever goes elsewhere within the moment a search waits for more letters isn't fetched back by it, nor is a result opened later that Enter was pressed for.
  const own = useRef(false); // it is the field itself that navigates
  useEffect(() => router.history.subscribe(({ location: { pathname, search } }) => {
    if (own.current) return;
    clearTimeout(timer.current); seeking.set({ enter: '' }); setText(pathname === '/search' ? String(router.options.parseSearch!(search).q ?? '') : '');
  }), [router]);
  const go = (q: string) => {
    clearTimeout(timer.current); own.current = true;
    const { pathname, state } = router.history.location, on = pathname === '/search', { find } = state; // the page there was only opened for this, so a search takes its place
    if (q) navigate({ to: '/search', search: (s: { only?: Only }) => ({ q, ...(on && s.only && { only: s.only }) }), state: { find }, replace: on || find }); // one entry in the history for a search, not one for every letter
    else if (on) navigate({ to: '/store', state: { find }, replace: true });
    own.current = false; // the address is changed by now, and only the page is still to come
  };
  return (
    <form className="find" id="find-form" role="search" onSubmit={(e) => {
      e.preventDefault(); const q = text.trim(); go(q);
      if (!q || matchMedia('(hover: none), (pointer: coarse)').matches) field.current!.blur(); else seeking.set({ enter: q }); // a phone's keyboard makes way for what was found, which is under it
    }}>
      <Glass />
      <input
        id="find" ref={field} type="search" enterKeyHint="search" placeholder={others ? 'Music and people' : 'Artists, albums, songs'} autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={80} aria-label={others ? 'Search artists, albums, songs and people' : 'Search artists, albums and songs'}
        value={text} onFocus={() => { if (router.state.location.pathname === '/store' && !text) seeking.set({ empty: true }); }} onBlur={() => seeking.set({ enter: '' })}
        onChange={(e) => { const v = e.target.value; setText(v); seeking.set({ enter: '' }); clearTimeout(timer.current); timer.current = setTimeout(() => go(v.trim()), 60); /* what is on the shelf is there at once, and the store waits for a pause (routes/search.tsx) */ }}
        onKeyDown={(e) => { if (e.key === 'Escape' && !e.nativeEvent.isComposing) { clearTimeout(timer.current); setText(asked); e.currentTarget.blur(); /* the page that comes takes the keyboard */ } else if (e.key === 'ArrowDown') { e.preventDefault(); (firstFound() ?? document.querySelector<HTMLElement>('#page :is(a[href], button)'))?.focus({ focusVisible: true }); } }}
      />
      {user && up && canListen() && <Link className="mic" to="/store/listen" aria-label="Find the song that is playing here" title="Which song is this?"><Mic /></Link>}
    </form>
  );
}
