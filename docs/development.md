# Working on Seedee

You need Node 24 or newer, and Rust if you want the app in its own window.

```sh
cd server && npm install && npm run dev     # http://127.0.0.1:5190
cd app    && npm install && npm run dev     # http://localhost:5188, the app as a web page
cd app    && npm run tauri dev              # the same in its own window
```

`scripts/build-app.sh --debug` builds the real thing faster, and right-click then has *Inspect Element*.

## Tests

`npm test` in `server/` and in `app/`. The second one needs a Chromium from Playwright, or `CHROME=/path/to/chrome`. Neither touches the internet: YouTube and the other services are made up in `server/tests/`.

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
