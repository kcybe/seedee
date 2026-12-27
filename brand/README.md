# The brand

<p align="center"><img src="logo-outline.svg" width="360" alt="The Seedee logo with a white outline"></p>

Seedee is said like "CD". The logo is a CD player that looks a bit bored and sticks out a disc as its tongue.

| File | Use it for |
|---|---|
| [`logo.svg`](logo.svg) | the logo, on white and on `#0a0a0a`. On that black the player disappears and only its face is left, which is how it should look |
| [`logo-outline.svg`](logo-outline.svg) | for photos and any other dark colour |
| [`logo-black.svg`](logo-black.svg), [`logo-white.svg`](logo-white.svg) | one colour, for places that can only print one |
| [`logo-moving.svg`](logo-moving.svg) | it eats the disc, plays it and gives it back. It keeps still for people who asked for less motion |
| [`word.svg`](word.svg), [`word-pink.svg`](word-pink.svg), [`word-white.svg`](word-white.svg) | the name alone, for small places such as the corner of the app |
| [`icon.svg`](icon.svg), [`icon-square.svg`](icon-square.svg) | the app's icon, with round corners and without |
| [`icon-black.svg`](icon-black.svg) | the same face on black |
| [`tray.svg`](tray.svg) | the disc alone, for the tray on Linux and Windows |
| [`tray-template.svg`](tray-template.svg) | the face alone, for the menu bar of a Mac, which gives it its colour |
| [`banner.svg`](banner.svg) | the top of the README |

PNGs of the most used ones are in [`png/`](png).

## Colours

| Colour | | Where |
|---|---|---|
| Tongue pink | `#ff4aa2` | the disc and the word. Text on it is black; white on pink is too faint to read (3.1 to 1) |
| Player black | `#0a0a0a` | the player, dark backgrounds, text on white |
| White | `#ffffff` | the eyes, highlights, space |

The app has a room in these three, called Bubblegum.

## Letters

The drawn letters are for the name only. Everything else is set in [Instrument Sans](https://fonts.google.com/specimen/Instrument+Sans), which the app uses too.

## Please don't

Stretch it, turn it, give it a shadow, change the pink, or put the logo without its outline on a dark grey.

## Drawing it again

The drawings are code. Change something in `draw/`, then:

```sh
node brand/draw/seedee.mjs      # the SVGs here
node brand/draw/pictures.mjs    # the PNGs, and every icon of the app
```

The app draws the word itself, from `app/src/lib/wordmark.ts`. If the letters change, put the paths of `word.svg` there as well.
