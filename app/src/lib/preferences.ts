// What somebody has chosen in their account. The server keeps it, so it is the same on every device.
import { savePreferences } from './api';
import { Live, useLive } from './live';
import { whose } from './kept.ts';
import { choiceChanged, server } from './server.ts';
import type { Preferences, User } from './types';
import { searchesOf } from './recent.ts';
import { forgetStill } from './still.ts';

const DEFAULTS: Required<Preferences> = { look: '', sounds: true, history: true, skipAi: false, translateTo: '', pronounce: false, even: true, startInRoom: null };
export const preferences = new Live({ ...DEFAULTS, whose: '' }); // `whose` account they are of, or '' for a guest
export const usePreferences = () => useLive(preferences);

/** Somebody is here, and what they have chosen counts from now on. What a guest chose is there until then. */
export function preferencesOf(user: User | null) {
  if (!user?.preferences.startInRoom) forgetStill(); // it was switched off somewhere else, or nobody is signed in
  const is = user ? whose(server.place, user) : ''; searchesOf(is, server.place);
  if (user || preferences.now.whose) preferences.set({ ...DEFAULTS, ...user?.preferences, whose: is });
}
/** A guest made an account, and takes along what they chose. */
export function takeAlong() { const { whose, ...chosen } = preferences.now; return savePreferences(chosen); }

// Changes show at once. If the server doesn't take one, it goes back to what it was and this throws.
export async function prefer(change: Preferences) {
  const was = preferences.now;
  preferences.set(change);
  if (!was.whose) return; // without an account there is nowhere to keep it, but for the look
  try { await savePreferences(change); } catch (e) { if (preferences.now.whose === was.whose) preferences.set(Object.fromEntries(Object.keys(change).map((k) => [k, was[k as keyof Preferences]]))); throw e; }
  if (change.startInRoom === false) forgetStill();
  await choiceChanged(change);
}
