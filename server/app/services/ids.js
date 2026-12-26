export const ALBUM_ID = /^MPREb_[\w-]{5,40}$/;
export const ARTIST_ID = /^UC[\w-]{22}$/;
export const VIDEO_ID = /^[\w-]{11}$/;
// what a disc is called by on a shelf: a starter disc has a slug instead of an id
/** @param {{ id?: string, slug?: string }} disc @returns {string} */
export const idOf = (disc) => disc.id ?? disc.slug;
// from the server's own music folder: a record, and a song on it
export const OWN_ID = /^own:[0-9a-f]{16}$/;
export const FILE_ID = /^f-[0-9a-f]{16}$/;
// a disc made for somebody: a mix or a radio, with the day it was made
export const MIX_ID = /^mix:\d{4}-\d\d-\d\d:[0-9a-f]{12}$/;
// a disc somebody burned themselves, with the day they did
export const BURN_ID = /^burn:\d{4}-\d\d-\d\d:[0-9a-f]{12}$/;
// the handle of an account that nobody could find so far
export const NAMELESS = /^listener\.[0-9a-f]{8}$/;
// the disc of the songs somebody loves; the number is their account's
export const LOVED_ID = /^loved:\d+$/;
