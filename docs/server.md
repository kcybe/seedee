# A server of your own

The Mac and Linux apps bring a server along and run it while they are open. That's enough for one computer. If you want one collection on several devices, or on a phone, run the server on a machine that stays on.

## Pack it and run it

`scripts/bundle-server.sh` packs the server into `dist/` with a Node of its own, for the kind of computer you run it on. `scripts/try-bundle.sh` checks the result.

Unpack it where it should live, then:

```sh
HOST=0.0.0.0 ./node bin/server.js
```

Now make your account, right away: the first account made on a server owns it. After that nobody else can sign up until the owner turns on *Others can create an account*.

In the app, choose *On a server you have* and type the address. A phone can open the same address in its browser.

Outside your own network, put the server behind something that adds https. Browsers also want https before they let a web page use the microphone, open without a connection or go on a home screen as an app.

## Settings

All of them are environment variables, and all are optional.

| Setting | What it does | Without it |
|---|---|---|
| `HOST`, `PORT` | where it listens | `127.0.0.1`, `5190` |
| `SEEDEE_HOME` | its folder: the database, its key, pictures and tools | `~/Seedee` |
| `SEEDEE_MUSIC` | the music folder | `Music` in the one above |
| `SEEDEE_DOWNLOADS` | whether records on a shelf are saved in the music folder; `0` turns it off | on |
| `SEEDEE_ORIGINS` | web pages at other addresses that may use it, separated by commas | none |

## Backup

Back up `SEEDEE_HOME` and the music folder and you have everything.

## Where the app keeps its own

On a Mac, everything is in `~/Library/Application Support/io.github.kcybe.seedee`, and `home/server.log` in there says what the server did. Songs are in `~/Music/Seedee`.
