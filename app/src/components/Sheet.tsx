// The sheet over the shelf: the collection, the store, artists, albums, search and the account.
// It is open whenever the address is anything but "/". The page itself comes from the routes.
import { Link, useNavigate, useRouter, useRouterState, type AnyRouter } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useLive } from '~/lib/live';
import type { Only } from '~/routes/search';
import { canListen } from '~/lib/listen';
import { link } from '~/lib/server';
import { toast, useOthers, useUser } from '~/lib/use';
import { Dock } from './Dock';
import { Glass, Left, Mic } from './icons';
import { Me } from './Me';

const index = (r: AnyRouter) => (r.history.location.state as { __TSR_index?: number }).__TSR_index ?? 0;
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function show(sheet: HTMLDialogElement) {
  if (sheet.matches(':modal')) return;
  sheet.showModal();
}
// The keyboard on a phone only comes up when the field gets the focus inside the tap, so this doesn't wait for the page.
export function openSearch(router: AnyRouter) {
  show(byId<HTMLDialogElement>('store'));
  if (router.state.location.pathname === '/') router.navigate({ to: '/store' });
  byId<HTMLInputElement>('find').focus(); byId<HTMLInputElement>('find').select();
}

export function Sheet({ children }: { children: ReactNode }) {
  const sheet = useRef<HTMLDialogElement>(null), page = useRef<HTMLElement>(null), router = useRouter(), navigate = useNavigate();
  const { path, was } = useRouterState({ select: (s) => ({ path: s.location.pathname, was: s.resolvedLocation?.pathname }), structuralSharing: true });
  const open = path !== '/';

  useLayoutEffect(() => {
    if (open) show(sheet.current!); else if (sheet.current!.open) sheet.current!.close();
  }, [open]);
  // a new page takes the focus, unless somebody is typing
  useEffect(() => { if (open && document.activeElement?.id !== 'find') page.current?.focus({ preventScroll: true }); }, [open, was]);

  // Back leaves the sheet's own pages alone: once there are none left it goes to the store, or out of a room to whose it is.
  const began = useRef<number | null>(null);
  useEffect(() => { began.current = open ? began.current ?? index(router) : null; }, [open, router]);
  const back = () => {
    const [, handle] = /^\/people\/([^/]+)\/room$/.exec(path) ?? [];
    if (index(router) > (began.current ?? 0)) router.history.back(); else if (handle) navigate({ to: '/people/$handle', params: { handle: decodeURIComponent(handle) }, replace: true }); else navigate({ to: '/store' });
  };
  const close = () => { if (router.state.location.pathname !== '/') navigate({ to: '/' }); };

  return (
    <dialog className="store" id="store" aria-label="Collection and store" ref={sheet} onClose={() => { if (sheet.current!.open) return; /* the browser tells a moment later, and by then it can be open again */ close(); byId('browse')?.focus({ preventScroll: true }); } /* and not the link that opened it, or Enter would open it again */} data-scroll-restoration-id="sheet">
      <header className="bar">
        <button className="bar-btn" id="store-back" aria-label="Back" hidden={path === '/store' || path === '/collection'} onClick={back}><Left /></button>
        <nav className="tabs" aria-label="Pages"><Link to="/collection">Collection</Link><Link to="/store">Store</Link></nav>
        <Find />
        <div className="bar-end">{open && <Me />}<button className="text-btn" id="store-close" onClick={close}>Done</button></div>
      </header>
      <main className="page" id="page" tabIndex={-1} ref={page}>{children}</main>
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
  const go = (q: string) => {
    clearTimeout(timer.current);
    const { pathname } = router.state.location, on = pathname === '/search';
    if (q) navigate({ to: '/search', search: (s: { only?: Only }) => ({ q, ...(on && s.only && { only: s.only }) }), replace: on }); // one entry in the history for a search, not one for every letter
    else if (on) navigate({ to: '/store', replace: true });
  };
  return (
    <form className="find" id="find-form" role="search" onSubmit={(e) => { e.preventDefault(); go(text.trim()); field.current!.blur(); }}>
      <Glass />
      <input
        id="find" ref={field} type="search" enterKeyHint="search" placeholder={others ? 'Music and people' : 'Artists, albums, songs'} autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={80} aria-label={others ? 'Search artists, albums, songs and people' : 'Search artists, albums and songs'}
        value={text}
        onChange={(e) => { const v = e.target.value; setText(v); clearTimeout(timer.current); timer.current = setTimeout(() => go(v.trim()), 60); /* what is on the shelf is there at once, and the store waits for a pause (routes/search.tsx) */ }}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); document.querySelector<HTMLElement>('#page :is(a[href], button)')?.focus(); } }}
      />
      {user && up && canListen() && <Link className="mic" to="/store/listen" aria-label="Find the song that is playing here" title="Which song is this?"><Mic /></Link>}
    </form>
  );
}
