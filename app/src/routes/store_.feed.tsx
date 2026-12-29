import { Link, createFileRoute, redirect } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { Empty, Jewel, Job, albumLink, artistLink } from '~/components/discs';
import { Check, Down, Play, Up } from '~/components/icons';
import { online } from '~/components/Trouble';
import { judge } from '~/lib/discovery';
import { closeFeed, feed, fillFeed, heard, leaveQuietly, openFeed, pauseFeed, resumeFeed, step } from '~/lib/feed';
import { useLive } from '~/lib/live';
import { preferences } from '~/lib/preferences';
import type { Sample } from '~/lib/types';
import { say, useCollection, useDiscs, useThere } from '~/lib/use';

export const Route = createFileRoute('/store_/feed')({
  loader: async ({ parentMatchPromise, location }) => {
    const user = (await parentMatchPromise).loaderData?.user;
    if (!user) throw redirect({ to: '/sign-in', search: { next: location.href } });
    await fillFeed(`${user.id} ${preferences.now.skipAi}`);
  },
  staleTime: 0,
  pendingComponent: () => <section className="feed"><Title /><Waiting /></section>,
  component: online(Feed),
});
const Title = () => { useThere('feed'); return <title>Discover · Seedee</title>; };
const Waiting = () => <article className="waiting" role="status" aria-label="Loading"><span className="sound"><span className="case"><span className="shell" /></span></span></article>;

function Feed() {
  const { songs, at, back, more, sound } = useLive(feed), d = songs[at], next = songs[at + 1], box = useRef<HTMLElement>(null);
  useEffect(() => { openFeed(); return closeFeed; }, []);
  useEffect(() => followHands(box.current!), []);
  return (
    <section className="feed" aria-label="Songs to discover" ref={box}>
      <Title />
      {d ? <Song key={at} song={d} back={back} /> : more === 'asked' && at ? <Waiting />
        : more === 'failed' ? <Empty title="That didn’t load" text="There may be more songs in a while."><button className="cta" type="button" onClick={() => step(0)}>Try again</button></Empty>
        : <Empty title="That’s all for now" text="Listen to a few discs, and come back later for more." />}
      {songs.length > 0 && <div className="turns">
        <button className="round" type="button" aria-label="Previous song" disabled={!at} onClick={() => step(-1)}><Up /></button>
        <button className="round" type="button" aria-label="Next song" disabled={!d} onClick={() => step(1)}><Down /></button>
      </div>}
      {d && next && <button className="peek" key={at + 1} type="button" aria-label="Next song" onClick={() => step(1)}><Jewel disc={next} big /></button>}
      <p className="sr" aria-live="polite">{d && `${d.pick.title} by ${d.artist}`}{sound === 'silent' && '. The songs don’t play right now.'}</p>
    </section>
  );
}

function Song({ song: d, back }: { song: Sample; back: boolean }) {
  const { play, toggle } = useDiscs(), own = !!useCollection().find(d), { sound } = useLive(feed), on = sound === 'playing' || sound === 'loading';
  const [refused, refuse] = useState(() => no.has(d));
  const dislike = async () => {
    const was = feed.now.sound; // a pause while the server answers lasts
    await judge(d, !refused);
    if (refused) no.delete(d); else no.add(d);
    refuse(!refused);
    if (!refused) step(1, was === 'paused' || feed.now.sound !== 'paused');
  };
  return (
    <article className={back ? 'earlier' : undefined}>
      <button className="sound" type="button" aria-label={on ? 'Pause' : 'Listen'} onClick={() => (on ? pauseFeed() : resumeFeed())}><Jewel disc={d} big />{!on && <span className="round"><Play /></span>}</button>
      <Line />
      <h1>{d.pick.title}</h1>
      <p className="by"><Link {...artistLink(d.lead ?? { name: d.artist })}>{d.artist}</Link></p>
      <p className="facts">{sound === 'silent' ? 'The songs don’t play right now. Try again in a while.' : <Link {...albumLink(d)}>{d.title}</Link>}</p>
      <div className="buttons">
        <Job className="cta" aria-label={`Play ${d.title}`} job={async () => { pauseFeed(); leaveQuietly(); await play(d, d.pick); }}>Play</Job>
        <Job className="cta quiet" aria-pressed={own} aria-label={own ? `Remove ${d.title} from your collection` : `Add ${d.title} to your collection`} job={() => toggle(d)}>{own ? 'Added' : 'Add'}</Job>
      </div>
      <Job className="text-btn" aria-pressed={refused} job={() => dislike().catch((e: Error) => say(e.message))}>{refused && <Check />}Not for me</Job>
    </article>
  );
}
const no = new WeakSet<Sample>(); // what somebody said about the songs they can go back to. The next person gets others, also when they are the same.

function Line() {
  const { part } = useLive(heard);
  return <span className="along" aria-hidden="true"><i style={{ scale: `${part} 1` }} /></span>;
}

// Swiping, scrolling and the arrow keys turn to the next song. Gives what ends that.
function followHands(box: HTMLElement) {
  const end = new AbortController(), on = <K extends keyof HTMLElementEventMap>(what: K, f: (e: HTMLElementEventMap[K]) => void, more?: object) => box.addEventListener(what, f, { signal: end.signal, ...more });
  let from = 0, moved = 0;
  const show = () => box.querySelectorAll<HTMLElement>('article, .peek').forEach((a) => { a.style.translate = moved ? `0 ${moved}px` : ''; });
  on('touchstart', (e) => { from = e.touches[0].clientY; moved = 0; }, { passive: true });
  on('touchmove', (e) => { moved = (e.touches[0].clientY - from) * (feed.now.at || e.touches[0].clientY < from ? 1 : 0.25); show(); }, { passive: true });
  on('touchend', () => { const by = moved; moved = 0; show(); if (Math.abs(by) > 60) step(by < 0 ? 1 : -1); });
  on('touchcancel', () => { moved = 0; show(); });
  // a trackpad keeps sending for a while after a flick, and that is still the same one
  let turned = 0, last = 0;
  on('wheel', (e) => {
    const quiet = e.timeStamp - last > 120; last = e.timeStamp;
    if (Math.abs(e.deltaY) < 8 || !(quiet || e.timeStamp - turned > 900)) return;
    turned = e.timeStamp; step(e.deltaY > 0 ? 1 : -1);
  }, { passive: true });
  addEventListener('keydown', (e) => {
    const { tagName } = e.target as HTMLElement;
    if (e.metaKey || e.ctrlKey || e.altKey || tagName === 'INPUT') return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') step(1);
    else if (e.key === 'ArrowUp' || e.key === 'PageUp') step(-1);
    else if (e.key === ' ' && tagName !== 'BUTTON' && tagName !== 'A') { const { sound } = feed.now; if (sound === 'playing' || sound === 'loading') pauseFeed(); else resumeFeed(); }
    else return;
    e.preventDefault();
  }, { signal: end.signal });
  return () => end.abort();
}
