import { useSyncExternalStore } from 'react';

// A value that components can follow and anything can change.
export class Live<T extends object> {
  #followers = new Set<() => void>();
  now: T;
  constructor(now: T) { this.now = now; } // written out, so that Node can read this file too
  set(change: Partial<T>) {
    if (!(Object.keys(change) as (keyof T)[]).some((k) => !Object.is(change[k], this.now[k]))) return;
    this.now = { ...this.now, ...change };
    this.#followers.forEach((f) => f());
  }
  follow = (f: () => void) => { this.#followers.add(f); return () => { this.#followers.delete(f); }; };
}
export function useLive<T extends object>(live: Live<T>): T {
  const read = () => live.now;
  return useSyncExternalStore(live.follow, read, read);
}
