import { Link, createFileRoute, useRouter } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Empty, Faces, Grid, artistAndYear, count } from '~/components/discs';
import { AddMusic } from '~/components/AddMusic';
import { Glass } from '~/components/icons';
import { View } from '~/components/View';
import { inside } from '~/lib/back';
import { idOf } from '~/lib/collection';
import { useDiscsHere } from '~/lib/keeping';
import { letters, wishOf } from '~/lib/keys';
import { findTyped } from '~/lib/letters';
import { useLive } from '~/lib/live';
import { here as page, type Way } from '~/lib/near';
import { link } from '~/lib/server';
import type { Album, Disc } from '~/lib/types';
import { useCollection } from '~/lib/use';

export const Route = createFileRoute('/collection')({ component: CollectionPage });

let left: { page?: string; id: string } | null = null; // the disc that was opened out of a few, which on the way back stands among all of them again

function CollectionPage() {
  const router = useRouter(), own = useCollection(), { shown, artists } = own, here = useDiscsHere(), { up } = useLive(link), [q, sift] = useState(''), go = useRef<Way>(null), field = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => own.renew(), [own]); // before it is seen, and not again while it is
  const discs = useMemo(() => [...shown], [own.version]); // the collection's own array stays the same whatever is in it
  const faces = useMemo(() => <Faces id="faces" people={artists} />, [artists]);
  // In the order they stand in. Whatever was found by a song says which, as in the search.
  const [some, sub] = useMemo(() => {
    if (!q.trim()) return [discs, artistAndYear] as const;
    const fits = new Map<Disc, number | undefined>(own.search(q).map((f) => [f.disc, f.song])), songs = [...fits.values()].some((n) => n !== undefined);
    return [discs.filter((a) => fits.has(a)), songs ? (d: Disc) => [(d as Album).tracks[fits.get(d)!]?.title, d.artist] : artistAndYear] as const;
  }, [discs, q]);
  const all = () => { sift(''); field.current?.focus(); };
  useLayoutEffect(() => (q ? inside(all) : undefined), [!q]); // a step back is first out of that
  useJumps(some, own.view.order, go);
  useLayoutEffect(() => { // once the router has put the sheet where it was when it had only those few
    const was = left; if (!was || was.page !== page()) { left = null; return; }
    const off = router.subscribe('onRendered', () => { off(); left = null; setTimeout(() => go.current?.(was.id)); }); return off;
  }, []);
  if (!own.discs.length) return <><title>Collection · Seedee</title><Empty title="Your collection is empty" text="Discs you add in the store are kept here and on your shelf."><Link className="cta" to="/store">Open the store</Link><AddMusic /></Empty></>;
  const first = (e: KeyboardEvent) => { if ((e.key !== 'ArrowDown' && e.key !== 'Enter') || e.nativeEvent.isComposing) return; e.preventDefault(); if (some[0]) go.current?.(idOf(some[0]), true); };
  return (
    <>
      <title>Collection · Seedee</title>
      <header className="head">
        <div><h1>Collection</h1><p>{some.length < own.discs.length ? `${some.length} of ${count(own.discs.length, 'disc')}` : count(own.discs.length, 'disc')}{(here > 0 || !up) && `, ${here || 'none'} on this device`}</p></div>
        <div className="tools"><AddMusic />
          {shown.length > (field.current ? 0 : 1) /* once it is there it stays, also with one disc left */ && <div className="sift"><Glass /><input type="search" ref={field} value={q} placeholder="Filter" aria-label="Filter your discs" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={80} enterKeyHint="done" onChange={(e) => sift(e.target.value)} onKeyDown={first} /></div>}
          <View /></div>
        <p className="sr" role="status">{q.trim() && some.length > 0 && count(some.length, 'disc')}</p>
      </header>
      {!shown.length ? <Empty title="Press the heart on a disc you love" text="Your favourites are kept here."><button className="cta" onClick={() => own.see({ show: 'all' })}>Show all discs</button></Empty>
        : !some.length ? <div role="status"><Empty title="No disc like that" text={`Nothing here goes by “${q.trim()}”.`}><button className="cta" onClick={all}>Show all discs</button></Empty></div>
        : <>{!q.trim() && faces}<div onClickCapture={(e) => { const id = (e.target as Element).closest('.tile')?.closest('li')?.dataset.key; left = q.trim() && id ? { page: page(), id } : null; }}><Grid discs={some} sub={sub} owned go={go} /></div></>}
    </>
  );
}

// Letters that are typed on the page lead to the disc they begin, as they do on the shelf. With a disc in the player some are keys of that here (lib/keys.ts), and those only
// count as a part of a name that was begun with another one, but there always, whether or not a disc goes by it.
function useJumps(discs: Album[], order: string, go: React.RefObject<Way | null>) {
  const now = useRef({ discs, order }); now.current = { discs, order };
  useEffect(() => {
    let typed = '', last = 0;
    const press = (e: globalThis.KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.defaultPrevented || !letters.now.on) return;
      const el = e.target instanceof Element ? e.target : null, going = typed && e.timeStamp - last < 900;
      if (el?.closest('input:not([type=range]), textarea, select, [contenteditable]') || document.querySelector('[role=menu]') || [...document.querySelectorAll('dialog:modal')].some((d) => d.id !== 'store')) return;
      const own = () => { last = e.timeStamp; e.preventDefault(); e.stopImmediatePropagation(); }; // a space in the middle of a name isn't meant for the button that has the focus
      if (e.key === ' ' && going) { typed += ' '; return own(); }
      if ([...e.key].length !== 1 || !/[\p{L}\p{N}]/u.test(e.key)) return;
      const { discs, order } = now.current, name = (going ? typed : '') + e.key, to = discs[findTyped(discs, order, name)];
      if (!going && wishOf(e)) { typed = ''; return; }
      typed = name; own(); if (to) go.current?.(idOf(to), true);
    };
    addEventListener('keydown', press, true); return () => removeEventListener('keydown', press, true);
  }, []);
}
