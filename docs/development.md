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

[Another one](../.github/workflows/server.yml) tries the server on Linux: packed, with its tests, and started with `npm start` from what `npm run build` makes. On Windows it is the packed one that the browser uses, so something that only breaks the packed server shows up in a pull request.

When a pull request touches how the downloads are made, the Windows installer is also tried by `scripts/try-download/windows-app.mjs`: it installs it, uses the app, types on other keyboard layouts, makes the window small, closes it to the tray and ends it in several ways, installs it over itself while it plays, and uninstalls it. The tray’s icon and menu aren’t part of it: the taskbar on GitHub’s runners has an administrator’s rights and shows no icon of an ordinary program, which is what the check starts. It moves your music and app data folders while it runs and uninstalls Seedee, so it is for a computer that is thrown away afterwards.

## How the server is packed

`scripts/bundle-server.sh` builds the server and lets `server/scripts/pack.mjs` put it into one file, `app/server.js`, with every package it uses. Node reads that in a fraction of the time that thousands of small files take. Beside it stay the two packages with native code, `better-sqlite3` and `sharp`, only for the kind of computer it is packed on, and a few short files that AdonisJS looks for by name. `npm run dev` and `npm test` have nothing to do with it and use the source.

The packed server is tested by the same tests, in `server/`:

```sh
PACKED=../dist/server npm test     # after scripts/bundle-server.sh
```

- A new file in `server/config/` has to be added to the list in `server/bin/server.ts`.
- A package that loads files of its own by their path, or has native code, doesn’t fit into one file. `pack.mjs` stops when something it needs isn’t there, but it can’t see everything, so run the tests like this after adding one.
- What the server never needs, such as AdonisJS’s command line and drivers for other databases, is left out by name in `pack.mjs`.
- The first start writes what V8 made of the code into `cache/` in the server’s folder, about 3 MB, and later ones begin with it. It can be deleted at any time. Node doesn’t use one that belongs to other code or is damaged.
- The app waits for the first answer, so what isn’t needed for it is imported later: `server_controller.ts` knows nothing of songs, and `start_provider.ts` reads what is known of them a moment after the server listens. `pack.mjs` also changes three things in what it packs that would load much of Node for nothing at every start. Each of them is explained there.

## Answers that are kept

The shelf and Replay take long to find and are mostly the same as the last time, so the server keeps the last few in memory (`server/app/services/keeping.ts`). Each is kept with a mark of what it was made from: SQLite’s own count of what this server wrote and what another program did, and for the shelf also a count of what changed in the music folder. Another mark, and the answer is made anew, so nobody who writes something has to remember what depends on it. The number of the account is part of what an answer is known by. Something new that such an answer is made from, and that is in neither of the two, has to go into the mark.

## Releases

The version is in `app/package.json`, `server/package.json`, `app/src-tauri/tauri.conf.json` and `app/src-tauri/Cargo.toml`, the same in all four. Raise it there, write what is new in [`.github/whats-new.md`](../.github/whats-new.md) under the same number, and merge. That text is what the app shows whoever has an older version, as plain text, and it stands on top of the release’s page: a merge to `main` that raises the version starts the [Release workflow](../.github/workflows/release.yml). It can also be started by hand, under *Actions*.

It only builds. The downloads for Mac (both processors), Linux and Windows are built side by side on GitHub's runners and go into one draft release with `SHA256SUMS`. Nothing is published: [allow the signature](#the-key-of-the-releases), open the draft under *Releases*, look, and press *Publish release*. The tag is made then, on the commit that was built.

The Mac with Apple silicon has a [workflow of its own](../.github/workflows/release-apple-silicon.yml), which the Release workflow starts. GitHub often has no such Mac free. It cancels the job then, the run counts as failed, and whoever started it gets mail. A run started with another run's token mails nobody, so this one can start itself again, up to eight times. It builds the commit the draft was made for, and gives up once that draft is gone, published or made anew for another commit. Whichever of the two is last to finish asks for the signature.

While the draft is being filled, it's titled *not ready, don’t publish*. It stays that way until every file is there, and its text says which are missing and why. Then it is *waiting for its signature, don’t publish*, and only a signed draft has its plain name. A build for Apple silicon that fails is only said there and under *Actions*. Running the Release workflow again replaces the files of the same draft. When the version is published already, the run does nothing. When GitHub has no runner for another system, the Release run counts as failed too, with a warning that says why: nothing in a workflow can change that.

Trying the downloads is a [workflow of its own](../.github/workflows/try.yml), for pull requests that touch how they are made, and by hand. Pull requests leave Apple silicon out until February 2027, or until GitHub has enough of those Macs again. It builds them the same way, installs each on the system it's for, uses it and looks inside it (`scripts/try-download/`). GitHub's Intel Macs can't draw the room, so there only the app, the server in it, its files and the window saying why are tried; the run says so in a warning. On its Macs with Apple silicon macOS 26 shows nothing of what WebGL draws, not even one plain colour, so those are tried on macOS 15, where a picture of the screen has to have the player and a room in it. `node --test scripts/release.test.mjs` tries the making of the draft, with a stand-in for `gh`.

After that it builds everything once more with a lower version, and lets that one update itself to the first (`scripts/try-update/`): with an account, a disc and, where the room can be drawn, a song on. The old one is offered files that were changed, cut off, too big, signed with another key or for another version, and nothing at all, and is stopped halfway, given a full disk and opened several times at once. The keys are made for the run and thrown away. The scripts change the checkout they are in and remove the Seedee that is installed, so they too are for a computer that is thrown away.

### Changes to the database

A migration’s name begins with a number above every other one there is, also above those in open pull requests. By the names the server knows [whether to copy the database first](server.md#going-back) and whether a newer version has been at it, so a migration that was in a release is never renamed or removed.

### The key of the releases

Apps take a new version only if it is signed with a key whose public half is built into them, from [`updates.json`](../app/src-tauri/updates.json). **Whoever has the private half can put any program on the computer of everybody who uses Seedee. If it is lost, no app out there can ever update itself again.** So there are two: one that signs, and a spare that has never been near GitHub. Which one signed a file is in its signature, by number.

Until the public halves are in that file, a build for a release stops and says so. To make them, once, on a computer you trust:

1. In `app/`, after `npm ci`, make both, each with a long password of its own, in a folder outside the repo:
   ```sh
   (umask 077 && mkdir -p ~/seedee-keys)
   npx tauri signer generate --write-keys ~/seedee-keys/main
   npx tauri signer generate --write-keys ~/seedee-keys/spare
   ```
   It asks for the password. `main` is the private half, `main.pub` the public one.
2. Keep both private halves in two places that don’t burn down together, such as a password manager and a USB stick in a drawer, and the passwords not beside them on the stick. Try the backup: `npx tauri signer sign --private-key-path <the copy> <any file>` has to work with it.
3. Put the text of `main.pub` and `spare.pub` into `keys` in `app/src-tauri/updates.json`, in place of the stand-in. `node scripts/updates.mjs keys` then prints their numbers. These are public, and go in with a pull request.
4. On GitHub, under *Settings* → *Environments*, make one called `release`:
   - *Required reviewers*: yourself. Leave *Prevent self-review* off as long as nobody else could allow it.
   - Turn off *Allow administrators to bypass configured protection rules*.
   - *Deployment branches and tags*: *Selected branches*, and `main` only.
   - *Environment secrets*: `UPDATE_KEY`, with the text of the file `main`, and `UPDATE_KEY_PASSWORD`. Never as secrets of the repository, which every workflow could read.
5. Under *Settings* → *Rules* → *Rulesets*, protect `main`: no force pushes, no deletion.
6. Delete `~/seedee-keys` from the computer.

For a release, GitHub then writes once, when the draft has all its files. Under *Actions*, [Sign the release](../.github/workflows/release-sign.yml) waits: *Review deployments*, `release`, *Approve and deploy*. Look first at what commit it is for. It fetches the files of the draft, checks them against the checksums the builds left, signs them, checks the signatures the way an app does, adds `latest.json`, and only then takes the mark off the draft. A run that nobody allows in 30 days ends by itself; run the Release workflow again for another. Published, the release can be made unchangeable (*Immutable releases*, in the settings): nothing is added to it afterwards.

What this stops: a workflow, a package or somebody with write access using the key without being seen. What it doesn’t: somebody who has the login of whoever allows it can allow it too, and change these settings. Two-factor login with a passkey or a hardware key is what guards that.

If the main key may have got out, or is lost: put the spare’s private half in `UPDATE_KEY`, take the old public key out of `updates.json`, make a new spare and put its public half in. Apps from before take that release, because they know the spare, and from then on trust the old key no more. An app that never updates still does.

Apps look at `latest.json` of the release marked as latest. To take a release back, mark the one before as latest: whoever has the newer one keeps it, and nobody else is offered it.

Cargo's registry and the compiled crates are cached for each system. Only runs on `main` save them, so a pull request can use them and can't change what a release is built from. Nothing of Seedee itself goes into the cache, which anyone's pull request can read.

The Mac builds are signed ad hoc and the Windows one not at all ([what people then see](install.md)). A certificate would go into the `Build` step of [the shared build steps](../.github/actions/build/action.yml). The Linux builds are made on Ubuntu 22.04 so that they run on older systems; GitHub takes that runner away on 17 April 2027, and then the build has to move into an `ubuntu:22.04` container.

A download carries the licences of what it is made of. `scripts/notices.mjs` writes them into one file while the app is built: the crates linked in on that system, the window's libraries and fonts, and the server's packages that don't bring a licence file. It isn't kept in the repo. The licences of the server’s packages that do bring one are in `LICENCES.txt` in the server’s folder, written by `server/scripts/pack.mjs`. Something under a licence that isn't on its short list stops the build: read the licence, then add it there or leave the thing out. `node --test scripts/notices.test.mjs` tries it on a made-up project. The libraries an AppImage takes from the system it is built on are listed inside it, with their Ubuntu packages, versions and where the source is (`scripts/appimage-libraries.mjs`). Some of them are under a version 2 of the GPL or LGPL with no later one, which asks for the source from the same place as the program: the script has their names and why, and `scripts/appimage-sources.mjs` fetches exactly those versions from Launchpad into `Seedee-…-linux-x64-AppImage-sources.tar`, one more file of the release. The names are kept by hand, so a library that newly comes into the AppImage under such a licence has to be added. GSAP isn't open source; [its own terms](https://gsap.com/standard-license) allow its use in an app like this one and ask that its notices stay, which is why the build keeps such comments.

## How things move

The case, the disc and the lid follow `app/src/cd/moves.js`. After changing a number there, run this in `app/`:

```sh
node --test test/motion.test.js test/shelf.test.js test/twin.test.js
```

It holds every solid in the room against every other, 120 times a second, and says what met what, how deep and when. The last one does so for the player in a profile's room (`app/src/lounge/twin.js`), which follows the one on the shelf.

## Sounds

`app/src/cd/sounds/make.py` makes the sounds of the shelf and the player again. They are clicks like those of an iPod's wheel, made in code, with public-domain recordings of drums behind the bigger ones.

## Rooms and players

To add a look that everybody gets, put it in `app/src/lib/looks.ts`, then run `node scripts/look-pictures.mjs` in `app/` for its picture.

A player is a function in `app/src/cd/models/`, which puts one together with the kit beside it (`kit.js`): a body of any outline, a lid or none, the display, the six keys, and whatever else it is to have. Add it to `index.js` there and to `MODELS` in `looks.ts`, take its picture with `node scripts/look-pictures.mjs` and its name, and run this:

```sh
node --test test/models.test.js test/motion.test.js
```

It tries every player there is: whether its keys can be reached and its display is in sight, whether it can be made of anything, and whether a disc goes in and comes out again without touching it.

What moves in a player while a disc turns, such as a needle or a lamp that goes with the music, does so in its `tick`, which has to say whether it did. Between two pictures of the whole room only the disc and the display are drawn anew, and the rest of the player just when `tick` returns `true`. `test/sheet.test.js` holds such pictures against whole ones, for every player.

The furniture is in `app/src/lounge/pieces/`, and the top of `app/src/lounge/pieces.js` says what each piece has to tell. For somebody to find it, a piece needs `also`: the everyday words people look for it by, besides its name. A seat also says which `part` of the seats it belongs to. A test fails where one is missing. Its small picture goes to `app/src/lounge/small/`, under the name of the piece. What people look for that no piece is yet has its nearest ones in `app/src/lounge/find.js` (`NEAR`), so take a word out there once there is such a piece.

Where a thing may be is in `app/src/lounge/places.js`, and how it feels to move it there in `app/src/lounge/moving.js`. Neither knows a page or draws anything, so both are tried without a browser. All the numbers that make up the feel are in `FEEL`. While developing, that object is `__feel` in the console of the page once *Decorate* is open, and what is changed there counts at once.

A rug's `size` is the middle one of its four, and its `make` and `stuff` are told by how much it is to be larger or smaller. It is drawn anew for each, so that the knots stay as big as they are.

## Long pages

Of a list with more than 60 discs only the tiles near the window are there. `app/src/lib/near.ts` says which, and the grid in `app/src/components/discs.tsx` puts one line with the names of its discs in the place of every other row, so that the page is as long as it is and a search on it finds them all. So don't count on every tile being in the document: ask for a disc by the `data-key` of its `<li>`.

Styles for something that depends on what else is on the page don't use `:has()` on the body, the sheet or a tile, because Chromium then works out nearly every style anew whenever a tile comes or goes. Whatever is there says so on the body instead, with `useThere` in `app/src/lib/use.ts`.

## Logo and icons

They are drawn in code too. [The brand page](../brand/README.md) says how.
