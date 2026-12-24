# Eyes Only

Six games you play with nothing but your eyes and an ordinary webcam.

**[Play it here](https://clarkf19.github.io/eyes-only/)**, on a laptop with a webcam. Nothing to install, and the video never leaves your browser.

![The six games, each with its own monster](docs/menu.png)

Three read your mind:

- **Your Card.** Pick one of twelve cards in your head and tell nobody. The cards shuffle a few times, then a monster eats
  all the wrong ones and coughs up yours.
- **Secret Number.** Make up four digits. It works them out from where you look.
- **Find the Queen.** She is on the table, face up. She never lies still, and runs when your eyes come near, so everyone
  watching can see her except you.

Three are arcade games:

- **Don't Look Away.** Monsters creep up on you, but only the ones you aren't looking at. Hold them off for 45 seconds.
- **Eye Blaster.** Things fly at you, and you blast them by looking at them. Three get through and it's over.
- **Stare Down.** A staring contest with three monsters. The first to blink loses, and they cheat.

First you follow a little monster around the screen for about 25 seconds. That is how it learns your eyes. Then you choose
a game by looking at it. Each mind-reading game ends with a replay of what your eyes did and how its guesses changed.

It cannot read thoughts. It works out what you keep looking at, and it says so when it can't tell.

## Run it yourself

You need [Node](https://nodejs.org) 22 or newer, Chrome and a webcam.

    node get-tracker.mjs    # once: downloads the face tracker, about 23 MB
    node server.mjs         # then open http://localhost:4311

It works best with light on your face, sitting fairly close, with the laptop plugged in.

Keys: **V** shows a dot where it thinks you are looking, and **M** turns the sound and voice off or on.

## How it works

| Step | What happens | Where |
| --- | --- | --- |
| Watching | MediaPipe finds the face, eyelids and irises in each camera picture. A small straightened picture of each eye is kept as well. | `public/worker.js` |
| Learning your eyes | Kernel ridge regression maps those numbers to a place on the screen, from the time you spent following the monster. It works out how far your eyes trail behind it, and picks its settings on parts of the swing it was not taught with. | `public/gaze.js` |
| Reading your mind | Bayesian reasoning tracks two unknowns together: which card or digit it is, and how far the readings have slid because you moved. It allows for searching, glances away and staring at a wrong one. | `public/reader.js` |
| Choosing the shuffle | Cards that are still in the running are dealt far apart, so each look tells it more. Digits stay in counting order, so they are quick to find, but each round starts from a different one. | `public/cards.js`, `public/number.js` |
| Hiding the Queen | She moves four or five times a second, sooner if your eyes come within a third of the screen, and goes somewhere far away that you have just checked. Two other cards change with her, so a change never gives her away. | `public/lady.js` |

The arcade games only ask which of a few big, well-spaced things you are looking at, because that is what a webcam can tell
reliably. Their rules live apart from their drawing: `public/creep.js`, `public/blast.js` and `public/stare.js`.

When you sit up or lean in, every reading slides, sometimes by 10 cm. So before each game you look at a star in the middle,
and the readings are moved back to it (`recentre` in `public/reader.js`).

The monsters, the confetti and the big eyelids that close between scenes are drawn on one canvas by `public/party.js`. It
is always empty while a mind-reading game reads your eyes, so nothing pulls them away.

Each game has its own file, from `card_trick.js` to `stare_trick.js`. They share `stage.js`, and
`replay.js` shows how it knew. Everything runs in the browser on your laptop.

## Privacy

The video never leaves the page. The face tracker would normally send usage statistics to Google, so `public/hermit.js`
stops it from reaching any other website. The public site saves nothing: your best scores stay in your own browser.

When you run it yourself, every game adds one line to `runs/scores.jsonl`: the time, the game, whether it was right,
how sure it was, and the points or how long it took. It never holds your card, your number or anything about your eyes. A "right" for
Find the Queen means she got away. "refused" means it admitted it couldn't tell, and "earlier" is a total from before
scores were kept.

Nothing else is saved unless you tick "Also save my runs". Then the readings, the card or
number you chose, and tiny 32 x 16 pictures of your eyes go into `runs/` on your laptop, which Git ignores.
Don't use a real PIN as your secret number.

It only speaks with voices installed on the laptop, because online voices send every word to a server.

## Test it

    npm test                     # the maths and the server, with simulated people
    node test/show.mjs           # the whole show in Chrome, with a drawn face as the webcam (needs Playwright)
    node test/show.mjs number    # one scene of it

The drawn face turns its eyes, blinks, sways and shifts in its chair. Passing these tests shows that the parts work
together. It does not show how well it reads real people. That needs many games with different people, so there is no
accuracy figure here yet.
