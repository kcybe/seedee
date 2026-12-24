# Working on Seedee

You need Node 24 or newer, and Rust if you want the app in its own window.

```sh
cd server && npm install && npm run dev     # http://127.0.0.1:5190
cd app    && npm install && npm run dev     # http://localhost:5188, the app as a web page
cd app    && npm run tauri dev              # the same in its own window
```

Each of them stays running, so give each a terminal of its own. `npm run dev` in `server/` keeps its things in `server/tmp/home` and lets pages on your computer in. Start the server some other way and it runs as it would for real, turning away pages it doesn’t know ([`SEEDEE_ORIGINS`](server.md#settings)).

To open the page on a phone or another computer on your network, start it with `npm run dev -- --host` and use the address it prints. Everybody on that network can then reach your development server.

`scripts/build-app.sh --debug` builds the real thing faster, and right-click then has *Inspect Element*.

## On Windows

The server and the page run from the repo. There is no finished app for Windows yet, the scripts in `scripts/` are for Mac and Linux, and `npm run tauri dev` hasn’t been tried there.

Install [Node](https://nodejs.org) 24 or newer and [Git](https://git-scm.com), then in two PowerShell windows:

```powershell
git clone https://github.com/kcybe/seedee.git   # once
cd seedee\server; npm install; npm run dev       # in the first window
cd seedee\app; npm install; npm run dev          # in the second
```

Open http://localhost:5188 and make your account. If PowerShell says that running scripts is disabled, type `npm.cmd` where it says `npm`.

`npm test` in `server/` passes on Windows. The tests of the app don’t all pass there yet.

## Tests

`npm test` in `server/` and in `app/`. The second one needs a Chromium from Playwright, or `CHROME=/path/to/chrome`. Neither touches the internet: YouTube and the other services are made up in `server/tests/`.

On every pull request [a workflow](../.github/workflows/windows.yml) also runs Seedee on Windows: the server’s tests, types and builds, and `app/scripts/try-dev.mjs`, which makes an account in a real browser, adds a song and plays it. That script runs anywhere, against a server nobody has used yet.

## How things move

The case, the disc and the lid follow `app/src/cd/moves.js`. After changing a number there, run this in `app/`:

```sh
node --test test/motion.test.js test/shelf.test.js
```

It holds every solid in the room against every other, 120 times a second, and says what met what, how deep and when.

## Sounds

`app/src/cd/sounds/make.py` makes the sounds of the shelf and the player again. They are clicks like those of an iPod's wheel, made in code, with public-domain recordings of drums behind the bigger ones.

## Rooms

To add a look that everybody gets, put it in `app/src/lib/looks.ts`, then run `node scripts/look-pictures.mjs` in `app/` for its picture.

## Logo and icons

They are drawn in code too. [The brand page](../brand/README.md) says how.
