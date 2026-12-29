// Somebody's own picture, on the shelf and in the bar of the sheet: a button, and a menu with the ways to what is theirs. Made as the one in View.tsx.
import { Link, useNavigate, useRouter } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { signOut } from '~/lib/api';
import { discsForSure, useDiscsHere } from '~/lib/keeping';
import { settle } from '~/lib/listening';
import { save } from '~/lib/lounge';
import { usePopup } from '~/lib/popup';
import { preferencesOf } from '~/lib/preferences';
import { say, useUser } from '~/lib/use';
import { NAMELESS } from '../../../server/app/services/ids.js';
import { Avatar } from './Avatar';
import { count } from './discs';
import { hasKeys, openKeys } from './Keys';
import './me.css';

/** `leave`: whoever was here is gone, and the app begins anew. `goodbye`: they sign out before that. */
export function useGoodbye() {
  const router = useRouter(), navigate = useNavigate();
  const leave = async () => { preferencesOf(null); /* the page they come to isn't to be their room */ await navigate({ to: '/' }); router.clearCache(); await router.invalidate({ sync: true }); };
  return { leave, goodbye: async () => { await Promise.all([settle(), save()]); await signOut(); await leave(); } };
}

export function Me() {
  const user = useUser(), here = useDiscsHere(), { goodbye } = useGoodbye(), { open, setOpen, shut, button, around } = usePopup(), [asked, setAsked] = useState(false), [busy, setBusy] = useState(false);
  const menu = useRef<HTMLDivElement>(null), items = () => [...menu.current!.querySelectorAll<HTMLElement>('[role=menuitem]')];
  useLayoutEffect(() => { if (open) items()[0]?.focus({ preventScroll: true }); }, [open, asked]);
  useEffect(() => { if (!open) setAsked(false); }, [open]);
  if (!user) return null;

  const { handle, name, picture } = user, gone = () => setOpen(false);
  const out = async () => { setBusy(true); if (!asked && await discsForSure()) { setBusy(false); return setAsked(true); } goodbye().catch((e: Error) => { setBusy(false); shut(); say(e.message); }); };
  const keys = (e: KeyboardEvent) => {
    if (!open) { if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); setOpen(true); } return; }
    around.onKeyDown(e);
    const all = items(), at = all.indexOf(document.activeElement as HTMLElement), to = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: -1 }[e.key];
    if (to !== undefined) { e.preventDefault(); all.at(to % all.length)!.focus(); }
    else if (e.key === ' ' && document.activeElement?.matches('a')) { e.preventDefault(); (document.activeElement as HTMLElement).click(); } // a link by itself only knows Enter
  };
  const item = { role: 'menuitem', tabIndex: -1, onClick: gone } as const;
  return (
    <div className="own" {...around} onKeyDown={keys}>
      <button className="me" ref={button} type="button" aria-haspopup="menu" aria-expanded={open} aria-label={`Your account, ${name}`} title={name} onClick={() => setOpen(!open)}><Avatar name={name} picture={picture} /></button>
      {open && (
        <div className="menu mine" data-end ref={menu} role="menu" aria-label="Your account" tabIndex={-1} aria-busy={busy || undefined}>
          <div className="who" role="presentation"><Avatar name={name} picture={picture} /><span><bdi>{name}</bdi>{handle && !NAMELESS.test(handle) && <small>@{handle}</small>}</span></div>
          {asked ? (
            <div role="group" aria-label={`${count(here, 'disc')} on this device`}>
              <p aria-hidden="true">{count(here, 'disc')} on this device</p>
              <button type="button" {...item} onClick={out}>Sign out and remove {here === 1 ? 'it' : 'them'}</button>
              <button type="button" {...item} onClick={shut}>Stay</button>
            </div>
          ) : <>
            {/* a server that is older than this app has no profiles */}
            {handle && <div role="group" aria-label="Your profile"><Link {...item} to="/people/$handle" params={{ handle }}>Profile</Link><Link {...item} to="/people/$handle/room" params={{ handle }}>Your room</Link></div>}
            <div role="group" aria-label="Your account"><Link {...item} to="/replay">Replay</Link><Link {...item} to="/settings">Settings</Link>{hasKeys() && <button type="button" {...item} aria-haspopup="dialog" onClick={() => { shut(); openKeys(); }}>Keys</button>}<button type="button" {...item} onClick={out}>Sign out</button></div>
          </>}
        </div>
      )}
    </div>
  );
}
