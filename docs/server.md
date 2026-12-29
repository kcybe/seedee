# A server of your own

The app brings a server along and runs it while it is open. That's enough for one computer. If you want one collection on several devices, or on a phone, run the server on a machine that stays on.

## Pack it and run it

`scripts/bundle-server.sh` packs the server into `dist/` with a Node of its own, for the kind of computer you run it on. `scripts/try-bundle.sh` checks the result.

Unpack it where it should live, then:

```sh
HOST=0.0.0.0 ./node bin/server.js
```

Now make your account, right away: the first account made on a server owns it. After that nobody else can sign up until the owner turns on *Others can create an account*.

With more than one account, people can look at each other's discs, if they [let themselves be found](how-it-works.md#profiles). Everybody decides that for themselves; it is off at first, and the owner of the server can't turn it on for them.

In the app, choose *On a server you have* and type the address. A phone can open the same address in its browser.

Outside your own network, put the server behind something that adds https. Browsers also want https before they let a web page use the microphone, open without a connection or go on a home screen as an app. If it passes on the host name or sends `X-Forwarded-For`, the server compresses its longer answers itself; the page’s own files are up to the proxy.

If signing up says *This server doesn’t let this page in*, the page has another address than the one the server is asked by, as it can behind a proxy. Put the page’s address, such as `https://music.example.com`, in `SEEDEE_ORIGINS`.

## Settings

All of them are environment variables, and all are optional.

| Setting | What it does | Without it |
|---|---|---|
| `HOST`, `PORT` | where it listens | `127.0.0.1`, `5190` |
| `SEEDEE_HOME` | its folder: the database, its key, pictures and tools | `~/Seedee` |
| `SEEDEE_MUSIC` | the music folder | `Music` in the one above |
| `SEEDEE_DOWNLOADS` | whether records on a shelf are saved in the music folder; `0` turns it off | on |
| `SEEDEE_ORIGINS` | web pages at other addresses that may use it, separated by commas | none |
| `SEEDEE_LASTFM_KEY`, `SEEDEE_LASTFM_SECRET` | a key of your own for [Last.fm](#lastfm), and its secret | no Last.fm |

## Last.fm

To let people scrobble to Last.fm, [make an API account there](https://www.last.fm/api/account/create) and give the server its key and secret. Without both, the settings don't offer Last.fm. ListenBrainz needs nothing from you: everybody brings their own token.

The server has to reach `ws.audioscrobbler.com` and `api.listenbrainz.org` for these. What waits to be sent, and the encrypted tokens, are in the database, so they are part of your backup. Without the `key` file in `SEEDEE_HOME` the tokens can't be read, and everybody connects again.

## Backup

Back up `SEEDEE_HOME` and the music folder and you have everything. Profiles, with their pictures and rooms, are in the database. Its `Pictures` folder can be left out, or deleted at any time: covers from the store and of your own records are kept there, at about 250 KB each and 130 KB more for the one half that size which the shelf shows, and are fetched or made again when somebody looks at them. The same goes for `fetched.sqlite`, what was fetched from elsewhere and what the files in the music folder say. If that one is ever damaged, the server says so in its log, begins a new one and keeps the last damaged one as `fetched.sqlite.damaged`, which can be deleted.

## Going back

When a new version changes the tables of the database, the server first copies it to `seedee-before-….sqlite` in `SEEDEE_HOME`, named after the first change that was missing. The last two of those are kept. If a change fails, the database is put back as it was and the server says so and doesn't start.

A server doesn't start either on a database that a newer version has changed, because it could harm what it doesn't know. To go back to the older version, stop the server and put the copy in the place of `seedee.sqlite`, and remove `seedee.sqlite-wal` and `seedee.sqlite-shm` if they are there. What was added since the copy was made is gone then. Version 0.5.0 and older don't check this.

## Where the app keeps its own

On a Mac, everything is in `~/Library/Application Support/io.github.kcybe.seedee`, and `home/server.log` in there says what the server did. Songs are in `~/Music/Seedee`.
