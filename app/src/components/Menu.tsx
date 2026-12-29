// The menu of a disc or a song, wherever that is seen: everything that can be done with it there, in one order. What can't be is left out.
import { useRouter, type LinkProps } from '@tanstack/react-router';
import { useEffect } from 'react';
import { idOf, seenOn, sung } from '~/lib/collection';
import { canPlay, keepHere, letGo, useHere } from '~/lib/keeping';
import { useLive } from '~/lib/live';
import { touch } from '~/lib/player';
import { link } from '~/lib/server';
import type { Album } from '~/lib/types';
import { playDisc, say, useCollection, useDiscs, useUser } from '~/lib/use';
import { isLovedDisc, isWritten } from '../../../server/app/services/cd.js';
import { wanted } from './Burn';
import { albumLink } from './discs';
import { songRadio } from './discovery';
import { goingOn, useGoOn } from './GoOn';
import { MoreOnTile, asked, listen, nameOf, type Thing } from './More';
import { usePages } from './pages';
import { Pop } from './Pop';
import { led } from './Recent';

/** One for the whole app, made when it is asked for. */
export function Menu() {
  const { what, n } = useLive(asked);
  useEffect(listen, []);
  return <><MoreOnTile />{what && <Entries key={n} of={what} />}</>;
}

type Entry = [name: string, job: (keys: boolean) => unknown, says?: { title: string; 'aria-label': string }] | false | null | undefined;
function Entries({ of }: { of: Thing }) {
  const { disc, song, n } = of, router = useRouter(), collection = useCollection(), user = useUser(), { up } = useLive(link), pages = usePages(), discs = useDiscs(), name = nameOf(of);
  const own = collection.find(disc), kept = useHere(song ? null : own) /* nothing until it is known what is here */, a = (own ?? disc) as Album, one = n !== undefined ? { at: n } : song && { id: song.yt[0]!, title: song.title }, mix = disc.kind === 'Mix', left = useGoOn(song ? null : own ?? null);
  useEffect(() => { const { where } = asked.now; if (!(where instanceof Element && where.matches('.dots'))) return; where.setAttribute('aria-expanded', 'true'); return () => where.removeAttribute('aria-expanded'); }, []); // here and not with each of the dots, or all of them would listen
  // Not the page somebody is on.
  const other = (to: LinkProps | null | undefined | false) => { if (!to) return null; const { pathname, search } = router.buildLocation(to as never), now = router.state.location; return pathname === now.pathname && (search as { name?: string }).name === (now.search as { name?: string }).name ? null : to; };
  const record = other(!song ? pages.record(disc) ?? (of.paged && up && albumLink(disc)) : disc.pick ? pages.record(disc) && albumLink(disc) : pages.from(disc as Album, song)), artist = other((song && pages.by(song)) ?? pages.artist(disc as Album));
  const go = (to: LinkProps) => () => router.navigate(to as never);

  const from = song && seenOn(disc as Album, song), loved = song ? collection.isLoved(sung(disc, song)) : collection.isFavourite(disc);
  const love = async () => {
    const quiet = song ? !collection.lovedDisc : !own || !user; // there is something else to say then
    if (song) await discs.loveSong(sung(disc, song), from!, !loved); else await discs.love(disc, !loved);
    if (!quiet) say(loved ? 'Heart taken away' : `Loved ${name}`);
  };
  // What was pressed is gone with it, and the keyboard goes on with what stands beside it.
  const toggle = async () => {
    const li = asked.now.at?.closest('li'), beside = [li?.nextElementSibling, li?.previousElementSibling].map((o) => o?.querySelector<HTMLElement>('.tile'));
    await discs.toggle(disc);
    requestAnimationFrame(() => { if (li && !li.isConnected && document.activeElement === document.body) (beside.find((o) => o?.isConnected) ?? document.getElementById('page'))?.focus({ preventScroll: true }); });
  };
  const is = kept?.is, here = async (yes: boolean) => { await (yes ? keepHere : letGo)(own!); say(yes ? `${name} comes to this device` : `${name} is off this device`); };
  const playable = up || (!!a.tracks && canPlay(a)), play = (at?: number) => of.play ?? (of.shelf ? () => { touch(); return playDisc(collection, a, at); } /* it goes in where it stands, whatever page Seedee starts with */ : () => discs.play(disc, at !== undefined ? { at } : one ?? null));

  const all: Entry[] = [
    playable && (left ? ['Go on', play(), goingOn(left)] : ['Play', play()]),
    playable && left && ['Play from the start', play(0)],
    playable && ['Play next', () => discs.queue(disc, one, true)],
    playable && ['Play later', () => discs.queue(disc, one, false)],
    song && user && up && ['Put on a disc…', (keys) => { const { at, where } = asked.now; wanted.set({ what: { disc: idOf(disc), song: song.yt[0]!, title: song.title }, at, where, n: wanted.now.n + 1, keys }); }],
    up && (song ? !!user : !isLovedDisc(disc)) && [loved ? 'No longer love' : 'Love', love],
    user && up && (song || !mix) && ['Start radio', () => discs.radio(song ? songRadio(song, disc.artist) : { disc: idOf(disc) })],
    record && ['Go to the record', go(record)],
    artist && ['Go to the artist', go(artist)],
    is && [is === 'no' ? 'Keep on this device' : is === 'whole' || is === 'partly' ? 'Remove from this device' : 'Stop', () => here(is === 'no')],
    !song && up && !isWritten(disc) && [own ? 'Remove from collection' : 'Add to collection', toggle],
  ];
  return (
    <Pop asked={asked} menu className="things" aria-label={`More for ${name}`}>
      {(shut) => <div>
        <p aria-hidden="true">{name}</p>
        {all.map((entry) => entry && <button key={entry[0]} type="button" role="menuitem" tabIndex={-1} {...entry[2]} onClick={async (e) => { const keys = !e.detail; try { const what = entry[1]; led(router); shut(); await what(keys); } catch (e) { say((e as Error).message); } }}>{entry[0]}</button>)}
      </div>}
    </Pop>
  );
}
