# The Mind Reader

Three magic tricks that read your eyes through an ordinary webcam.

- **Your Card.** Pick one of twelve cards in your head and tell nobody. The cards shuffle a few times, then it names yours.
- **Your Secret Number.** Make up four digits. It works them out from where you look.
- **Find the Lady.** The Queen is on the table, face up. She moves whenever your eyes come near, so everyone watching can
  see her except you.

First a pocket watch swings across the screen and you follow it for about 25 seconds. That is how it learns your eyes.
Then you choose a trick by looking at it. Each trick ends with a replay of what your eyes did and how its guesses changed.

It cannot read thoughts. It works out what you keep looking at, and it says so when it can't tell.

## Run it

You need [Node](https://nodejs.org) 22 or newer, Chrome and a webcam.

    node get-tracker.mjs    # once: downloads the face tracker, about 23 MB
    node server.mjs         # then open http://localhost:4311

It works best with light on your face, sitting fairly close, with the laptop plugged in.

Keys: **V** shows a dot where it thinks you are looking, and **M** turns the sound and voice off or on.

## How it works

| Step | What happens | Where |
| --- | --- | --- |
| Watching | MediaPipe finds the face, eyelids and irises in each camera picture. A small straightened picture of each eye is kept as well. | `public/worker.js` |
| Learning your eyes | Kernel ridge regression maps those numbers to a place on the screen, from the time you spent following the watch. It works out how far your eyes trail the watch, and picks its settings on parts of the swing it was not taught with. | `public/gaze.js` |
| Reading your mind | Bayesian reasoning tracks two unknowns together: which card or digit it is, and how far the readings have slid because you moved. It allows for searching, glances away and staring at a wrong one. | `public/reader.js` |
| Choosing the shuffle | Cards that are still in the running are dealt far apart, so each look tells it more. Digits stay in counting order, so they are quick to find, but each round starts from a different one. | `public/cards.js`, `public/number.js` |
| Hiding the Queen | She leaves when your eyes come within a third of the screen, and goes somewhere far away that you have just checked. | `public/lady.js` |

Each trick has its own file: `card_trick.js`, `number_trick.js` and `lady_trick.js`. They share `stage.js`, and
`replay.js` shows how it knew. Everything runs in the browser on your laptop.

## Privacy

The video never leaves the page. Nothing is saved unless you tick "Save my runs". Then the readings, the card or
number you chose, and tiny 32 x 16 pictures of your eyes go into `runs/` on your laptop, which Git ignores.
Don't use a real PIN as your secret number.

It only speaks with voices installed on the laptop, because online voices send every word to a server.

## Test it

    node --test                  # the maths and the server, with simulated people
    node test/show.mjs           # the whole show in Chrome, with a drawn face as the webcam (needs Playwright)
    node test/show.mjs number    # one scene of it

The drawn face turns its eyes, blinks, sways and shifts in its chair. Passing these tests shows that the parts work
together. It does not show how well it reads real people. That needs many games with different people, so there is no
accuracy figure here yet.
