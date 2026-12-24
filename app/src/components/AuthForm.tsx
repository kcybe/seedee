import { Link, getRouteApi, useNavigate, useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { addDisc, loveDisc, signIn, signUp } from '~/lib/api';
import { idOf, trackOf } from '~/lib/collection';
import { touch } from '~/lib/player';
import { takeAlong } from '~/lib/preferences';
import type { Home } from '~/lib/types';
import { playDisc, say, useServerInfo, wholeDisc } from '~/lib/use';

// Signing in may be a stop on the way to something: a disc to add, to `love` as well, or only to `play` (the number of a track,
// or the id of a song), and the page to go back to.
export interface Errand { disc?: string; title?: string; artist?: string; play?: number | string; love?: boolean; next?: string }
export function errand(s: Record<string, unknown>): Errand {
  const text = (v: unknown, max: number) => (typeof v === 'string' && v ? v.slice(0, max) : undefined);
  const next = text(s.next, 500);
  return JSON.parse(JSON.stringify({
    disc: text(s.disc, 60), title: text(s.title, 300), artist: text(s.artist, 160),
    play: typeof s.play === 'number' ? s.play : text(s.play, 20), love: s.love === true || undefined,
    next: next && /^\/(?![/\\])/.test(next) ? next : undefined, // only our own pages
  }));
}

export function AuthForm({ fresh = false }: { fresh?: boolean }) {
  const search = getRouteApi(fresh ? '/sign-up' : '/sign-in').useSearch() as Errand, router = useRouter(), navigate = useNavigate();
  const [busy, setBusy] = useState(false), [trouble, setTrouble] = useState(''), info = useServerInfo();

  async function submit(form: FormData) {
    const [name, email, password] = ['name', 'email', 'password'].map((k) => String(form.get(k) ?? ''));
    if (search.play !== undefined) touch();
    setBusy(true); setTrouble('');
    try {
      await (fresh ? signUp({ name: name.trim(), email, password }) : signIn({ email, password }));
      if (fresh) await takeAlong().catch(() => {}); // they can choose it again
      const { play, title = '', artist = '' } = search, wanted = search.disc && { id: search.disc, title, artist }, sorry = (e: Error) => { say(e.message); };
      const added = wanted && play === undefined && await addDisc(wanted.id, wanted).catch(sorry);
      if (wanted && added && search.love) await loveDisc(added.album ? idOf(added.album) : wanted.id, true).catch(sorry);
      router.clearCache(); // the store was made for a guest
      await router.invalidate({ sync: true });
      const { collection } = router.options.context;
      collection.fill(router.state.matches[0]!.loaderData as Home);
      const disc = wanted && play !== undefined && await wholeDisc(collection, wanted).catch(sorry);
      if (disc) {
        await navigate({ to: '/', replace: true });
        return void playDisc(collection, disc, typeof play !== 'number' ? trackOf(disc, { id: play! }) : play < 0 ? undefined : play);
      }
      if (added) say(`${collection.find(wanted)?.title ?? title} is on your shelf`);
      router.history.replace(search.next ?? '/');
    } catch (e) { setTrouble((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="auth">
      <title>{`${fresh ? 'Create an account' : 'Sign in'} · Seedee`}</title>
      <h1>{fresh ? 'Create an account' : 'Sign in'}</h1>
      <p>{search.title ? `${search.title} ${search.play === undefined ? 'goes on your shelf' : 'plays'} right after.` : info?.fresh ? 'This is the first account, so the server will be yours.' : 'Your collection, on every device you use.'}</p>
      <form method="post" onSubmit={(e) => { e.preventDefault(); void submit(new FormData(e.currentTarget)); }}>
        {fresh && <label>Name<input name="name" autoComplete="name" required maxLength={80} /></label>}
        <label>Email<input name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="off" required maxLength={200} /></label>
        <label>Password<input name="password" type="password" autoComplete={fresh ? 'new-password' : 'current-password'} required minLength={fresh ? 8 : 1} maxLength={128} />{fresh && <small>At least 8 characters</small>}</label>
        <p className="trouble" role="alert">{trouble}</p>
        <button className="cta" type="submit" aria-busy={busy || undefined}>{fresh ? 'Create account' : 'Sign in'}</button>
      </form>
      {!info?.fresh && (fresh || info?.signups) && <p>{fresh ? 'Have an account? ' : 'New here? '}<Link to={fresh ? '/sign-in' : '/sign-up'} search={search} replace>{fresh ? 'Sign in' : 'Create an account'}</Link></p>}
    </div>
  );
}
