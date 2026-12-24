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

`scripts/build-app.sh --bundles nsis`, run in Git Bash, makes the installer. The other scripts in `scripts/` are for Mac and Linux, and `npm run tauri dev` hasn’t been tried there. The server and the page also run from the repo.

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

When a pull request touches how the downloads are made, the Windows installer is also tried by `scripts/try-download/windows-app.mjs`: it installs it, uses the app, types on other keyboard layouts and closes it again. It moves your music and app data folders while it runs and uninstalls Seedee, so it is for a computer that is thrown away afterwards.

## Releases

The version is in `app/package.json`, `server/package.json`, `app/src-tauri/tauri.conf.json` and `app/src-tauri/Cargo.toml`, the same in all four. Raise it there and merge: a merge to `main` that raises the version starts the [Release workflow](../.github/workflows/release.yml). It can also be started by hand, under *Actions*.

It only builds. The downloads for Mac (both processors), Linux and Windows are built side by side on GitHub's runners and go into one draft release with `SHA256SUMS`. Nothing is published: open the draft under *Releases*, look, and press *Publish release*. The tag is made then, on the commit that was built.

While the draft is being filled, it's titled *not ready, don’t publish*, and it stays that way if something is missing. Running the workflow again replaces the files of the same draft. When the version is published already, the run does nothing. GitHub sometimes has no runner for a system, mostly the Mac with Apple silicon; the run then ends green with a warning, and the draft stays unready until it is run again.

Trying the downloads is a [workflow of its own](../.github/workflows/try.yml), for pull requests that touch how they are made, and by hand. It builds them the same way, installs each on the system it's for, uses it and looks inside it (`scripts/try-download/`). GitHub's Intel Macs can't draw the room, so there the window stays empty and only the app, the server in it and its files are tried; the run says so in a warning. `node --test scripts/release.test.mjs` tries the making of the draft, with a stand-in for `gh`.

Cargo's registry and the compiled crates are cached for each system. Only runs on `main` save them, so a pull request can use them and can't change what a release is built from. Nothing of Seedee itself goes into the cache, which anyone's pull request can read.

The Mac builds are signed ad hoc and the Windows one not at all ([what people then see](install.md)). A certificate would go into the `Build` step of [the shared build steps](../.github/actions/build/action.yml). The Linux builds are made on Ubuntu 22.04 so that they run on older systems; GitHub takes that runner away on 17 April 2027, and then the build has to move into an `ubuntu:22.04` container.

A download carries the licences of what it is made of. `scripts/notices.mjs` writes them into one file while the app is built: the crates linked in on that system, the window's libraries and fonts, and the server's packages that don't bring a licence file. It isn't kept in the repo. Something under a licence that isn't on its short list stops the build: read the licence, then add it there or leave the thing out. `node --test scripts/notices.test.mjs` tries it on a made-up project. The libraries an AppImage takes from the system it is built on are listed inside it, with their Ubuntu packages, versions and where the source is (`scripts/appimage-libraries.mjs`). Some of them are under a version 2 of the GPL or LGPL with no later one, which asks for the source from the same place as the program: the script has their names and why, and `scripts/appimage-sources.mjs` fetches exactly those versions from Launchpad into `Seedee-…-linux-x64-AppImage-sources.tar`, one more file of the release. The names are kept by hand, so a library that newly comes into the AppImage under such a licence has to be added. GSAP isn't open source; [its own terms](https://gsap.com/standard-license) allow its use in an app like this one and ask that its notices stay, which is why the build keeps such comments.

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
