<p align="center">
  <img src="brand/banner.svg" width="100%" alt="Seedee: a black CD player with sleepy eyes, sticking out a pink disc as its tongue">
</p>

<p align="center">
  <b>A music player where every album is a CD.</b><br>
  Press play and the case opens, the disc drops in and the lid clicks shut.
</p>

<p align="center">
  <a href="#get-it">Get it</a> ·
  <a href="#controls">Controls</a> ·
  <a href="docs/how-it-works.md">How it works</a> ·
  <a href="docs/server.md">Your own server</a> ·
  <a href="docs/development.md">Development</a>
</p>

<p align="center">
  <img src="docs/pictures/play.webp" width="100%" alt="A case leaves the shelf and opens, the disc flies into the player and starts to spin">
</p>

Seedee is a desktop app for Mac, Windows and Linux. The shelf, the cases and the player are 3D and drawn live with three.js. There are no model files in here, it's all code.

You begin with one disc, *Kid A* by Radiohead. After that it's your shelf: add records from the store, or your own music files.

## What it does

### Your shelf

<img src="docs/pictures/shelf.webp" width="100%" alt="The shelf in the Walnut room: a row of CD cases with a wooden player in front of them">

Drag it, scroll it, or type the first letters of an artist to jump there. From twenty discs on there's a slider too, with a click for every disc it passes. Heart the ones you love, and sort by artist, title, year, when you added them, when you last played them or how long you've listened.

Songs have hearts too. The ones you love are on a disc of their own, newest first.

Burn your own, too. Put any song on a disc of your own, give it a title and a colour, and it stands on the shelf with the rest. It holds what a CD holds.

### A store that starts from your shelf

<img src="docs/pictures/store.webp" width="100%" alt="The store, with records to add and mixes made for the day">

It shows records you're missing by artists you have, artists their listeners also play, and a few new mixes every day. Start a radio from any record. Flick through new songs, half a minute each. Or let it listen to the room and tell you what's playing.

Playing something doesn't add it to your collection. The disc visits your shelf and leaves when you eject it.

### A room of your own

<img src="docs/pictures/profile.webp" width="100%" alt="A profile: a picture, a name, a small room beside it, and the discs below">

Everybody has a profile, with their discs and a room. Press the small room and you fly into it.

<p align="center">
  <img src="docs/pictures/room-evening.webp" width="49%" alt="A room in the evening, with a leather armchair, lamps and records on the wall">
  <img src="docs/pictures/room-pop.webp" width="49%" alt="A pink room with a checked floor, a sofa in red and blue, a big cactus and a lamp like a mushroom">
</p>

Begin with one of fifteen, such as a whisky library, a tearoom, a loft or neon, or with an empty one. Then change the walls, the floor and the light, and put every piece exactly where you want it, turned as you like, until it's yours. Look for a piece by whatever you call it: *couch* finds the sofas. Your discs stand on the sideboard with the player, with whatever little things you put beside it, and visitors can look through them. Go close and play one: the player in the room is the real one, with keys that work.

Like it there? Switch on *Start in your room* in the settings, and Seedee opens in it, with all your discs, the songs, the lyrics and the search at hand. The shelf is one press away.

On a server with more people the search finds them too, but only those who [let themselves be found](docs/how-it-works.md#profiles). At first nobody but you sees your profile.

### Looks

<p align="center">
  <img src="app/public/looks/studio.webp" width="32%" alt="Studio">
  <img src="app/public/looks/walnut.webp" width="32%" alt="Walnut">
  <img src="app/public/looks/jelly.webp" width="32%" alt="Jelly">
</p>
<p align="center">
  <img src="app/public/looks/concrete.webp" width="32%" alt="Concrete">
  <img src="app/public/looks/rain.webp" width="32%" alt="Rain">
  <img src="app/public/looks/daylight.webp" width="32%" alt="Daylight">
</p>
<p align="center">
  <img src="app/public/looks/soda.webp" width="32%" alt="Soda">
  <img src="app/public/looks/bubblegum.webp" width="32%" alt="Bubblegum">
  <img src="app/public/looks/night.webp" width="32%" alt="Night">
</p>

The room the shelf is in comes in nine: Studio, Walnut, Jelly, Concrete, Rain, Daylight, Soda, Bubblegum and Night, each with a CD player of its own. There are twenty-one players, from a record player to a boombox. You can change any of them until it's yours, then share it with a link.

### And the rest

- The volume stays as you left it, and a disc that was in the player when you closed Seedee goes on where it was
- Records whose songs run into each other play like that here too
- SHUFFLE and REPEAT keys, as a CD player had them, and [SLEEP](docs/how-it-works.md#sleep): the music gets quieter and stops after 15, 30 or 60 minutes, or with the song or the disc
- *Play next* or *Play later* for any song or disc, without stopping what plays, and a list of what comes next to drag into order
- Songs from different records play about as loud, and a record keeps its own loud and quiet songs
- An equalizer with five bands, for thin laptop speakers and headphones that boom
- Lyrics in the sleeve, word by word when somebody has timed them, with a translation if you want one
- Real scans of the disc, the back and the booklet, for records that have them
- Discs you keep on your phone or laptop play without a connection
- The room can be drawn as pixel art, in four sizes, and does so by itself on a computer [without a graphics card](docs/how-it-works.md#pixels)
- The app has a tray icon and a mini player, and can [go on with its window closed](docs/how-it-works.md#in-the-app)
- It says when there is a [new version](docs/how-it-works.md#new-versions), and puts it in when you like
- Several people can use one server, each with their own shelf, hearts and history
- What you play can be scrobbled to ListenBrainz and Last.fm, also what you played without a connection
- *Replay* shows what you listened to in any week, month or year, and *Rewind* tells the story of a whole year

## Get it

Download it for Mac, Windows or Linux from [the latest release](https://github.com/kcybe/seedee/releases/latest). The builds aren't signed yet, so a Mac or Windows computer warns you the first time: [how to open it](docs/install.md).

When you first open Seedee it asks where your collection should live. Pick *On this computer* and you're done. Pick *On a server you have* and all your devices share one collection. [That server](docs/server.md) is set up separately.

### Build it yourself

The first time takes several minutes, later ones are faster.

You need [Node](https://nodejs.org) 24 or newer and [Rust](https://rustup.rs). On a Mac, also Apple's command line tools (`xcode-select --install`). On Linux, also [what Tauri needs](https://tauri.app/start/prerequisites/).

```sh
git clone https://github.com/kcybe/seedee.git
cd seedee
scripts/build-app.sh
```

At the end it says where the app is. To update, run `git pull` and the script again. Your collection stays.

On Windows, run `scripts/build-app.sh --bundles nsis` in Git Bash, then the installer it makes in `app/src-tauri/target/release/bundle/nsis`.

## Controls

Drag, scroll or click a case with a mouse or a finger, and use the buttons on screen or the keys on the player itself. With a keyboard:

| Where | Keys |
|---|---|
| Nearly everywhere | `Space` play or pause<br>`/` or `Ctrl/⌘ K` search<br>`?` or `Ctrl/⌘ /` all the keys<br>`Ctrl/⌘ Z` undo, while it’s offered<br>`Shift F10` or `Menu` what can be done with a disc or a song<br>`Esc` one step back |
| At the player and on pages | `Shift ← →` 10 seconds back or ahead<br>`M` mute<br>`L` heart the song<br>`S` shuffle<br>`R` repeat<br>*Not in Discover.* |
| At the player | `← →` track before or after<br>`↑ ↓` volume<br>*The volume also on a page that doesn’t scroll.* |
| On the shelf | `← →` disc by disc<br>`Enter` play the one in front<br>`A – Z` jump to a letter, or a name |
| In the collection | `A – Z` jump to a disc<br>*With a disc in the player, M, L, S and R only within a name.* |
| In the search | `↑ ↓` through what was found<br>`← →` along a row<br>`Home` or `End` the first or the last<br>`Enter` open it, or the first from the field |
| In a room on a profile | `← → ↑ ↓` look around<br>`Enter` to the discs, and play one |
| Furnishing a room | `← → ↑ ↓` 5 cm, with Shift 25 cm<br>`R` or `Shift R` an eighth of a turn<br>`, .` five degrees<br>`Delete` out of the room<br>`Ctrl/⌘ Z` undo |
| In Discover | `↑ ↓` song before or after<br>`Space` play or pause |

`?` shows the same on a card, which is in the menu behind your picture too. Keys of one letter or sign can be switched off, under *This device* in the settings.

A right click on a disc or a song opens a menu with everything you can do with it. So does holding a finger on it. The keys open it for what has the focus, and on the shelf for the disc in front.

On the pages, the arrow at the top and Esc both go back one step, and the name beside the arrow goes straight to where Seedee starts: the shelf, or your room. If it starts in your room, *Discs* leads to the shelf there, and Esc back from it.

Media keys work too, and the app can take [three shortcuts](docs/how-it-works.md#in-the-app) from the whole computer. And if you've seen the disc go in often enough, click, or press Space or Enter, and it hurries up.

## Before you use it

The room is drawn with WebGL. Where that isn’t working, as can happen on a virtual machine or a remote desktop, Seedee says so and discs don’t play.

Songs that aren't your own files come from YouTube, and one can stop playing any day.

Your server keeps what you listen to and tells nobody who you are, unless you connect ListenBrainz or Last.fm to your account: those are told what you play, as you. [What it asks other services](docs/how-it-works.md#what-goes-out) and [what doesn't work](docs/how-it-works.md#limits) are written down in full.

There's no email, so a forgotten password can't be reset.

## What's in the repo

| Folder | What's in it |
|---|---|
| [`app/`](app) | what you see: the room, the shelf and the store. [Tauri](https://tauri.app), React and [three.js](https://threejs.org) |
| [`server/`](server) | what keeps your things: accounts, collections, songs and pictures. [AdonisJS](https://adonisjs.com) and SQLite |
| [`docs/`](docs) | how it works, your own server, working on the code |
| [`brand/`](brand) | the logo, the icon and the colours |

An early version dropped the disc straight through the closed lid. Now a test holds every solid thing in the room against every other, 120 times a second, and fails if one goes through another. [Development](docs/development.md) has that and the other tests.

## Thanks

To [yt-dlp](https://github.com/yt-dlp/yt-dlp), for the way songs are found and for the solver, [MusicBrainz](https://musicbrainz.org) and the [Cover Art Archive](https://coverartarchive.org) for the scans, and [Soul Over AI](https://souloverai.com) for its list of artists made by AI (CC BY 4.0).

## Licence

Seedee is under the [MIT licence](LICENSE): do with it what you like, and keep the notice. The libraries it uses and the list from Soul Over AI keep their own licences: a download says which and under what, at the foot of the settings and in the package. Artwork and recordings belong to their owners.
