// What a CD holds, and what one that somebody burned is called by. The app reads this too.
export const ROOM_ON_DISC = 79 * 60_000;
export const SONGS = 99; // as many tracks as a CD can count
export const TITLE = 60; // letters, which is as much as fits on the front
export const ROOMS = ['#e2573f', '#2f5d8c', '#e3b23c', '#3f7d5f', '#8a5a9e', '#d98aa0']; // the colours of mixes, and of discs somebody burned
/** How long a song is on a disc. A video doesn't always say, so it counts as an ordinary song. @param {{ ms: number }} t */
export const lengthOf = (t) => t.ms || 240_000;
/** How much of a disc is taken. @param {{ ms: number }[]} tracks */
export const taken = (tracks) => tracks.reduce((n, t) => n + lengthOf(t), 0);
/** A disc that somebody burned themselves. @param {{ id?: string }} disc */
export const isBurned = (disc) => !!disc.id?.startsWith('burn:');
/** The disc of the songs somebody loves, which writes itself. @param {{ id?: string }} disc */
export const isLovedDisc = (disc) => !!disc.id?.startsWith('loved:');
/** One of those two: it can be written again, and it is nobody's record. @param {{ id?: string }} disc */
export const isWritten = (disc) => isBurned(disc) || isLovedDisc(disc);
