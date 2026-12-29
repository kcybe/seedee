// Whether Seedee starts in one's own room (lib/home.ts): the switch in the settings, and a word about it in the room itself, for whoever has furnished one.
import { useRouter, type AnyRouter } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { home, insist, retry } from '~/lib/home';
import { useLive } from '~/lib/live';
import { furnished } from '~/lib/lounge';
import { prefer, preferences, usePreferences } from '~/lib/preferences';
import type { Home, Profile } from '~/lib/types';
import { say } from '~/lib/use';
import { Job } from './discs';
import { Switch } from './settings';
import './start.css';

// The server says what the room is like only for whoever starts there, so it is asked again.
const choose = async (router: AnyRouter, startInRoom: boolean) => {
  await prefer({ startInRoom }); if (!startInRoom) return true; retry(); await router.invalidate({ filter: (r) => r.routeId === '__root__' });
  const { user } = router.state.matches[0]!.loaderData as Home; if (user?.preferences.startInRoom) return true;
  preferences.set({ startInRoom: null }); say('Your Seedee server is too old for this. Update it first.'); return false; // it takes the choice and doesn’t keep it, so all it says is what it said before
};

export function StartSwitch() {
  const { startInRoom } = usePreferences(), { why } = useLive(home), router = useRouter(), slow = !!startInRoom && why === 'slow';
  return (
    <>
      <Switch on={!!startInRoom} change={async (yes) => void await choose(router, yes)} note={slow ? 'This device is slow at drawing rooms, so here it starts with the shelf' : 'With your discs and the player in it, instead of the shelf'}>Start in your room</Switch>
      {slow && <button className="row" type="button" onClick={() => { insist(); say('Seedee starts in your room here too'); }}>Start there on this device all the same</button>}
    </>
  );
}

// It is asked once: whoever says no is never asked again, on any device, and whoever says nothing not on this one.
const NAME = 'seedee.asked', asked = () => { try { return !!localStorage.getItem(NAME); } catch { return true; } };
export function Offer({ of }: { of: Profile }) {
  const { startInRoom } = usePreferences(), router = useRouter(), [first] = useState(() => !asked()), shown = first && startInRoom === null && furnished(of);
  useEffect(() => { if (shown) try { localStorage.setItem(NAME, '1'); } catch { /* then it isn't shown at all */ } }, [shown]);
  if (!shown) return null;
  return (
    <div className="start-here" role="group" aria-label="Start in your room">
      <p>Start Seedee in this room?</p>
      <Job className="cta" job={async () => { if (await choose(router, true)) say('Seedee starts in your room now. The settings can change that.'); }}>Yes</Job><Job className="chip" job={() => prefer({ startInRoom: false })}>No thanks</Job>
    </div>
  );
}
