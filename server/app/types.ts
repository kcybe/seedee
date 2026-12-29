export interface Track { title: string; ms: number; yt: string[]; x?: number; by?: string; byId?: string; on?: Source }
// The record a song is from, when the disc it is on is a mix. `art` is at our address in the app.
export interface Source { id?: string; title: string; art?: string | null }

// A name, and the artist's id on YouTube Music when we know it.
export interface Lead { id?: string; name: string }
export interface Person { id: string; name: string; art: string | null }

// A record as the store shows it. `pick` is the song a search found on it.
export interface Disc {
  id?: string;
  slug?: string; // the starter disc has one of these instead of an id
  title: string;
  artist: string;
  lead?: Lead;
  year?: number | null;
  kind?: string;
  art?: string | null;
  thumb?: string | null;
  room?: string;
  pick?: { id: string; title: string };
  of?: Whose;    // a disc that somebody else on this server burned
}

// A record with its tracks: something that can be on a shelf and played.
export interface Album extends Disc {
  link: string;
  tracks: Track[];
  room: string;    // the colour the room takes while it plays
  disc?: boolean;  // there is a scan of the disc in the app itself
  at?: number;     // when it was added
  radio?: boolean; // it gets more songs as it nears its end
}

export interface Artist extends Person { discs: Disc[]; related: Person[]; radio?: string }
// A song to try out, `ms` long, as the record it is on.
export interface Sample extends Disc { pick: { id: string; title: string }; ms: number }
export interface Found { artists: Person[]; discs: Disc[] }
// `own`: what is in the server's music folder and not on this shelf yet; `fresh`: what the artists on the shelf made lately
export interface Front extends Found { yours: boolean; own: Disc[]; fresh: Disc[] }
// `handle` and `picture` are those of their profile. A server that is older than profiles has neither.
export interface User { id: string; name: string; email: string; since: number; owner: boolean; preferences: Preferences; handle?: string; picture?: string | null }

// What somebody has chosen in their account. It goes with them to every device; what isn't there is as it comes.
export interface Preferences {
  look?: string;         // how the room looks
  sounds?: boolean;      // false: the shelf, the cases and the player are silent
  history?: boolean;     // false: don't keep what I listen to
  skipAi?: boolean;      // leave out artists known to be made by AI
  translateTo?: string;  // the language lyrics are translated to, such as "en"; "" for no translation
  pronounce?: boolean;   // write lyrics in other scripts the way they sound
  even?: boolean;        // false: leave every song as loud as it is
  startInRoom?: boolean | null; // their own room is the start page, instead of the shelf; null: nobody has asked them yet
}

// How loud something is: its integrated loudness as ITU-R BS.1770 has it, in LUFS, and its highest sample, 1 being full scale.
export interface Level { lufs: number; peak?: number }
// What the server knows of how loud a song is, from the tags of its file or from YouTube (app/src/lib/loudness.ts goes by it).
// `record` is the whole record it is on, as tagged, and `file` tells which file of the music folder was meant.
export interface Loudness { lufs?: number; peak?: number; record?: Level; file?: string }

// Somebody's account at ListenBrainz or Last.fm, as far as they need to see it: the token is never sent back.
// `refused`: it isn't taken any more. `waiting`: how many plays are stuck.
export interface Scrobbler { name: string; refused: boolean; waiting: number }
// Null: not connected. A server without a Last.fm key says nothing about Last.fm.
export interface Scrobbling { listenbrainz: Scrobbler | null; lastfm?: Scrobbler | null }

// A song somebody listened to. `at` is when it began, `heard` how many milliseconds of it they heard.
export interface Play { at: number; song: string; title: string; artist: string; artistId?: string; album: string; disc?: string; art?: string; ms: number; heard: number; mix?: string } // `mix`: what it was heard on, if that isn't its own record. A device tells it, and it isn't kept with the play

// What somebody's plays add up to in a week, a month, a year or all time (services/replay.ts). Days are
// written as "2026-12-23", in the listener's own time zone.
export type Span = 'week' | 'month' | 'year' | 'all'
export interface Heard { ms: number; plays: number }
export interface Replay extends Heard {
  by: Span
  from: string; to: string           // its first and last day
  now: boolean                       // it isn't over yet
  few: number                        // how many more plays it takes to say anything about it; 0 when there are enough
  before: number | null              // how long they listened in the one before it; in one that isn't over yet, up to the same point
  earlier: string | null; later: string | null // a day in the nearest ones with something in them
  unit: 'day' | 'month' | 'year'     // what `parts` are
  parts: { from: string; ms: number }[]
  artists: (Lead & Heard)[]
  discs: (Disc & Heard)[]
  songs: (Disc & Heard)[]            // the song is the disc's `pick`
  rewind: { year: number; discs: Disc[] } | null // a year that has a Rewind, with its first records: the one shown, or in December and January the one that ends
}
// The story of a year. `enough`: there is one to tell; otherwise only `year` and `ms` say something.
export type Colored = Disc & Heard & { room: string }
export interface Rewind extends Heard {
  year: number; over: boolean; enough: boolean
  before: number | null              // the year before, if they listened enough then
  first: { on: string; song: Colored } | null
  months: number[]                   // milliseconds in each
  month: Colored | null              // what they listened to most in the best of them
  day: { on: string; ms: number; discs: Colored[] } | null
  artists: (Lead & Heard)[]; artistCount: number
  fresh: (Lead & Heard & { since: string; room: string }) | null // the one they listened to most of those they had never heard before
  discs: Colored[]; discCount: number
  songs: Colored[]; songCount: number
}

// The words of a song, with times in seconds. The words of a line put together are its text.
export interface LyricWord { text: string; start: number; end: number }
export interface LyricLine {
  text: string;        // empty between two verses, when there are no times
  start?: number;
  end?: number;
  words?: LyricWord[];
  who?: number;        // which singer, counted from 0, when there are several
  back?: boolean;      // sung behind the line before it
  in?: string;         // what it means, in the language asked for
  say?: string;        // how it sounds, in Latin letters
}
// `words`: there is a time for every word, `lines`: for every line, `plain`: there are no times.
export interface Lyrics { kind: 'words' | 'lines' | 'plain' | 'instrumental' | 'none'; source?: string; lang?: string; lines: LyricLine[] }

// Saving records for offline listening. `jobs` are for records being saved; `local` says how many songs
// of each disc on the shelf already play from the music folder.
export type DownloadStatus = 'queued' | 'downloading' | 'done' | 'partial' | 'failed'
export interface DownloadJob { status: DownloadStatus; done: number; total: number; current: string; failed: number; error: string }
// `on`: this server saves songs by itself, so what is missing can be asked for again.
export interface DownloadState { on: boolean; jobs: Record<string, DownloadJob>; local: Record<string, { have: number; total: number }> }

// What a server says about itself. `fresh`: nobody has an account yet, so the first one made will own it. `seedee` is its version, and by it an app knows a server.
export interface ServerInfo { seedee: string; name: string; fresh: boolean; signups: boolean }

// Who is looking and what they own: starter discs by slug, everything else in full. A guest has no `own`
// and gets the starter disc. `favourites` are the discs they love, by id or slug, and `played` says how many milliseconds
// they listened to each disc on their shelf, `last` when they last heard it (an older server doesn't say). `closed`: this server has an owner, so a guest can play that and nothing more.
// `songHearts`: this server keeps hearts on songs too, on a disc in `added`. `others`: somebody else here can be found.
export interface Home { user: User | null; own: { starters: string[]; added: Album[]; favourites: string[]; played: Record<string, number>; last?: Record<string, number> } | null; songHearts?: boolean; others?: boolean; room?: Room | null; closed: boolean; server: ServerInfo } // `room`: only for who starts in theirs, null as long as it isn't furnished

// ---------- profiles ----------
// A lounge, as it is written down: app/src/lounge/doc.js reads and writes it, and says there what everything means. The server only sees to its size and shape: what is in it is up to the app,
// which may be newer. What came after 0.8.0 (`exact`, `size`, `more`, `shelf`, `windows`, `needs`) is only there where a room makes use of it.
export interface Room {
  v: 1; look: string; shell: string; board: { place: string; tint: string; exact?: [number, number, number] }
  things: { is: string; at: [number, number]; turn?: number; tint?: string; exact?: [number, number] | [number, number, number]; size?: string }[]
  wall: { is: string; at: [number, number]; tint?: string; disc?: string | null; exact?: [number, number]; size?: string }[]; ledge: string[]
  more?: { is: string; side?: string; exact: [number, number] | [number, number, number]; tint?: string; disc?: string | null; size?: string }[]
  shelf?: { side: string; exact: [number, number] }; windows?: { is: string; side: string; at: [number, number]; size: [number, number]; tint?: string }[]
  finish?: { wall?: [string, string]; floor?: [string, string]; needs?: number }
}
// Whose a burned disc is that somebody else burned.
export interface Whose { handle: string; name: string }
// Somebody with an account here, as others find them. `picture` is at our address in the app; without one it is the first letter of the name.
// `discs`: how many are on their profile.
export interface Somebody extends Whose { line: string; picture: string | null; discs: number }
// Their page. `seen`: others here can find it; until then only they can open it. `since` is the month they joined in. The `shelf` is in the order they added the discs, without what is
// theirs alone: their mixes, loved songs and the discs they burned. `burned` are those of the last that they chose to show.
export interface Profile extends Somebody { me: boolean; seen: boolean; since: number; room: Room | null; shelf: Disc[]; burned: Album[] }
// What a search finds of the others: people, and discs that they burned and show.
export interface Around { people: Somebody[]; burned: Disc[] }
// What somebody can change about their profile. `burned`: the discs to show, in that order.
export interface ProfileChange { handle?: string; line?: string; seen?: boolean; burned?: string[] }
