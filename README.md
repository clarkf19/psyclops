# The Mind Reader

Think of a playing card. It tells you which one, by watching your eyes through an ordinary webcam.

1. A pocket watch swings across the screen and you follow it. That is how it learns your eyes.
2. Twelve cards appear. You pick one in your head and tell nobody.
3. The cards shuffle a few times. Each time, you find your card.
4. It names your card, then shows you how it knew.

It cannot read thoughts. It works out which card you keep looking at, and it says so when it can't tell.

## Run it

You need [Node](https://nodejs.org) 22 or newer, Chrome and a webcam.

    node get-tracker.mjs    # once: downloads the face tracker, about 23 MB
    node server.mjs         # then open http://localhost:4311

It works best with light on your face, sitting fairly close, with the laptop plugged in.

## How it works

| Step | What happens | Where |
| --- | --- | --- |
| Watching | MediaPipe finds the face, eyelids and irises in each camera picture. A small straightened picture of each eye is kept as well. | `public/worker.js` |
| Learning your eyes | Kernel ridge regression maps those numbers to a place on the screen, from about 25 seconds of following the watch. It works out how far your eyes trail the watch, and picks its settings on parts of the swing it was not taught with. | `public/gaze.js` |
| Reading your mind | Bayesian reasoning tracks two unknowns together: which card it is, and how far the readings have slid because you moved. It allows for searching, glances away and staring at a wrong card. | `public/cards.js` |
| Choosing the shuffle | Cards that are still in the running are dealt far apart, so each look tells it more. | `public/cards.js` |

Everything runs in the browser on your laptop.

## Privacy

The video never leaves the page. Nothing is saved unless you tick "Save my runs". Then the readings and tiny
32 x 16 pictures of your eyes go into `runs/` on your laptop, which Git ignores.

## Test it

    node --test             # the maths and the server, with simulated people
    node test/show.mjs      # the whole show in Chrome, with a drawn face as the webcam (needs Playwright)

The drawn face turns its eyes, blinks, sways and shifts in its chair. Passing these tests shows that the parts work
together. It does not show how well it reads real people.
