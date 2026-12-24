import { Link, createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { albumLink } from '~/components/discs';
import { Mic } from '~/components/icons';
import { online } from '~/components/Trouble';
import { idOf } from '~/lib/collection';
import { listen } from '~/lib/listen';
import { hush } from '~/lib/player';
import { useCollection } from '~/lib/use';

export const Route = createFileRoute('/store_/listen')({
  loader: async ({ parentMatchPromise, location }) => { if (!(await parentMatchPromise).loaderData?.user) throw redirect({ to: '/sign-in', search: { next: location.href } }); },
  component: online(ListenPage),
});

type State = { is: 'listening' } | { is: 'over'; title: string; text: string; q?: string };
const over = (title: string, text: string, q?: string): State => ({ is: 'over', title, text, q });
const TROUBLE: Record<string, State> = {
  NotAllowedError: over('The microphone is off', 'Allow Seedee to use it, then try again.'),
  NotFoundError: over('No microphone here', 'Seedee needs one to hear the music.'),
  TimeoutError: over('Nothing to hear', 'Check that the microphone is on, then try again.'),
};

function ListenPage() {
  const [state, set] = useState<State>({ is: 'listening' }), [turn, again] = useState(0), circle = useRef<HTMLSpanElement>(null), navigate = useNavigate(), collection = useCollection();
  useEffect(() => {
    const stop = new AbortController();
    let goOn = hush(); // or it would hear our own disc
    set({ is: 'listening' });
    listen((v) => circle.current?.style.setProperty('--level', v.toFixed(2)), stop.signal).then(({ heard, disc }) => {
      if (disc) { goOn = () => {}; const own = collection.withSong(disc); return navigate({ ...albumLink(own ? { ...disc, id: idOf(own) } : disc), replace: true }); }
      set(heard ? over(heard.title, `By ${heard.artist}. It isn’t in the store by that name.`, `${heard.title} ${heard.artist}`) : over('No song found', 'Try again a little closer to the music.'));
    }).catch((e: Error) => { if (!stop.signal.aborted) set(TROUBLE[e.name] ?? over('That didn’t work', e.message)); });
    return () => { stop.abort(); goOn(); };
  }, [turn, navigate, collection]);
  return (
    <section className="ear" data-is={state.is}>
      <title>Which song is this? · Seedee</title>
      <span className="circle" ref={circle} style={{ '--level': 0 } as CSSProperties}><Mic /></span>
      <div role="status">
        <h1>{state.is === 'over' ? state.title : 'Listening…'}</h1>
        <p>{state.is === 'over' ? state.text : 'Hold this close to the music.'}</p>
      </div>
      {state.is === 'over' && <div className="buttons">
        <button className="cta" type="button" onClick={() => again(turn + 1)}>Try again</button>
        {state.q && <Link className="cta quiet" to="/search" search={{ q: state.q.slice(0, 80) }}>Search for it</Link>}
      </div>}
    </section>
  );
}
