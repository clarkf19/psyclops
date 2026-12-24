<div align="center">

# 👁️ PSYCLOPS

**A gaze model that trains on your eyes in 25 seconds, then reads your mind.**

Real-time eye tracking and Bayesian inference, running entirely in your browser. No GPU, no server, no special hardware. Just a webcam.

[![Play it live](https://img.shields.io/badge/PLAY_IT_LIVE-ff5a3c?style=for-the-badge)](https://clarkf19.github.io/psyclops/)
[![Tests](https://img.shields.io/github/actions/workflow/status/clarkf19/psyclops/pages.yml?style=for-the-badge&label=tests&color=19c08a)](https://github.com/clarkf19/psyclops/actions)
![Runs on the device](https://img.shields.io/badge/inference-100%25_on_device-2b6bff?style=for-the-badge)
![Machine learning written from scratch](https://img.shields.io/badge/ML-written_from_scratch-8f5bff?style=for-the-badge)

![Psyclops learns a player's eyes, works out the card they are thinking of, and shows how it knew](docs/demo.gif)

<sub>Filmed with a simulated player. The blue dot is where the model thinks they are looking.</sub>

</div>

Think of a card. Say nothing, click nothing. Psyclops watches your eyes for a few seconds, a monster eats the eleven wrong
cards, and it coughs up yours. Then it replays what your eyes did and how its belief changed, look by look.

A webcam can only tell where you are looking to within a few centimetres, and the reading slides whenever you move. The
interesting part of this project is getting **sure answers out of a sensor that bad**.

## The numbers

| | |
| --- | --- |
| **25 s** | to train a personal gaze model from nothing |
| **278** | features read from every camera frame |
| **30 models, 13 folds** | cross-validated in the browser in well under a second, with a closed-form shortcut |
| **637** | hypotheses weighed together on every look: 13 things you could be thinking × 49 ways you could have moved |
| **~28 per second** | gaze predictions on a laptop CPU, measured in real games |
| **100% vs 8%** | card games won after the player shifts by 10 cm, with and without drift correction *(simulated)* |

## The pipeline

```mermaid
flowchart LR
    A[Webcam<br/>30 fps] --> B[MediaPipe<br/>478 face landmarks]
    B --> C[278 features<br/>irises, lids, head pose,<br/>eye pixels]
    C --> D[Multi-kernel<br/>ridge regression]
    D --> E[Drift correction]
    E --> F[Hidden Markov model<br/>searching or found it?]
    F --> G[Bayesian posterior<br/>card × drift]
    G -->|not sure yet| H[Active learning<br/>picks the next shuffle]
    H --> F
    G -->|97% sure| I[It names your card]
```

MediaPipe finds the face. Everything after that is written from scratch in plain JavaScript, down to the Cholesky solver.

## 1. Learning your eyes in 25 seconds

You follow a little flying monster with your eyes. Each frame becomes 16 eye measurements, 6 numbers for head pose, and a tiny
256-pixel picture of both eyes. **Multi-kernel ridge regression** maps them to a point on the screen:

$$k(a, b) = \alpha \left(1 + e_a^\top e_b\right)^2 + \beta\, h_a^\top h_b + \gamma\, p_a^\top p_b \qquad\qquad W = (K + \lambda I)^{-1} Y$$

- **It tunes itself.** It tries 5 kernel mixes × 6 ridge strengths, plus 9 guesses of how far your eyes trail behind the monster.
- **It doesn't fool itself.** Neighbouring frames are almost identical, so random cross-validation would leak. It leaves out whole
  2-second blocks, with a gap on each side.
- **It's fast.** Retraining for every fold would be far too slow in a browser. With $G = (K + \lambda I)^{-1}$, the errors on a left-out
  block $B$ come straight from the full model, with no retraining:

$$r_B = G_{BB}^{-1}\,(G\,Y)_B$$

- **It ignores your wandering eyes.** Moments when you clearly looked elsewhere are found and dropped before the final fit.

## 2. Reading your mind

One look proves nothing. You search, glance away, and stare at the wrong card. So each shuffle is a two-state **hidden Markov
model** (still searching, or found it), solved with the forward algorithm, and its evidence updates a joint posterior over the
card $c$ and how far the readings have drifted $\delta$:

$$P(c, \delta \mid g_{1:T}) \;\propto\; P(c, \delta) \prod_{\text{shuffles}} \; \sum_{z_{1:T}} P(z_{1:T}) \prod_{t} P(g_t \mid z_t, c, \delta)^{\,0.35}$$

The power of 0.35 tempers the likelihood: looks close together repeat the same mistakes, so they shouldn't count as independent
evidence. One extra hypothesis stands for *"they aren't thinking of any card"*, so it can admit that it can't tell.

![The chosen card climbs from 8% to 99.6% over three shuffles while the other eleven fall to zero](docs/belief.svg)

## 3. Choosing the most revealing shuffle

The shuffles aren't random. This is **Bayesian experimental design**: it imagines 400 layouts and deals the one that separates the
cards it still suspects, by minimising how much they would overlap in the gaze model's own error (a weighted Bhattacharyya
bound):

$$\min_{\text{layout}} \; \sum_{i<j} \sqrt{b_i\, b_j}\; \exp\!\left(-\tfrac{1}{8}\, d_{ij}^2\right)$$

$b_i$ is how much it believes in card $i$, and $d_{ij}$ is how far apart two cards would lie, measured in gaze errors.

## 4. Surviving a real human

**A bug that only real data could find.** Every simulated test passed. Then the first real player kept losing. Replaying the saved
gaze readings showed why: they were sitting differently after training, and every prediction was landing **about 9 cm too low**.
The monster they were looking at noticed them only 7 to 39% of the time.

Now a star flashes before each game. If your eyes are at rest on it but the model disagrees, it moves its coordinates; the Bayesian
model works out whatever drift is left, together with your card. On the same recorded looks, the estimated rate rises to
**71 to 97%**.

![With drift correction, games won stay at about 100% however far the player moves. Without it they collapse to 8% at 10 cm](docs/drift.svg)

### Ablation: what each part buys you

Games won, and shuffles needed, with a poor gaze reading (off by 4 cm on average). 500 simulated games per cell.

| | Sits still | Shifts 4 cm | Shifts 10 cm |
| --- | --- | --- | --- |
| **Everything on** | 99% in 4.2 | **99% in 4.2** | **99% in 4.6** |
| No star | 99% in 4.1 | 99% in 4.2 | 84% in 5.7 |
| No joint drift inference | 99% in 5.5 | 99% in 6.7 | 98% in 7.2 |
| Neither | 99% in 3.8 | 95% in 5.0 | 13% in 7.4 |

### How bad can the eye tracking get?

| Average gaze error | 2 cm | 4 cm | 6 cm | 8 cm |
| --- | --- | --- | --- | --- |
| Right card out of 12 (guessing: 8%) | 100% | 100% | 94% | 85% |
| Shuffles needed | 3.3 | 4.2 | 5.3 | 6.1 |

Run `node docs/charts.mjs` to get these numbers and both charts yourself.

> **What these numbers are.** They come from simulated players, who search, blink, glance away and move. They show that the maths
> works, not how well it reads people. Tests with real players are under way, and their results will go here, good or bad.

## Six ways to play

![The six games, each with its own monster](docs/menu.png)

| Game | What it does |
| --- | --- |
| 🃏 **Your Card** | Names the card you're thinking of |
| 🔢 **Secret Number** | Reads a four-digit number out of 10,000, one lamp at a time |
| 👑 **Find the Queen** | She's face up on the table and flees from your gaze, so everyone can see her except you |
| 👻 **Don't Look Away** | Monsters creep up on you, but only the ones you aren't watching |
| 👽 **Eye Blaster** | Look at it to blow it up |
| 😎 **Stare Down** | A staring contest against monsters that cheat |

You choose a game by looking at it.

## Run it yourself

You need [Node](https://nodejs.org) 22 or newer, Chrome and a webcam.

    node get-tracker.mjs    # once: downloads the face tracker, about 23 MB
    node server.mjs         # then open http://localhost:4311

It works best with light on your face, sitting fairly close, with the laptop plugged in. Press **V** to see where it thinks you
are looking, and **M** for sound.

    npm test                # the maths, the games and the server, against simulated people
    node test/show.mjs      # the whole show in real Chrome, with a drawn face as the webcam (needs Playwright)

The second one draws a face that searches, blinks, sways and shifts in its chair, and plays every game from start to finish.

<details>
<summary><b>Where everything lives</b></summary>

| File | What's in it |
| --- | --- |
| `public/worker.js` | Turns a camera frame into 278 features, away from the main thread |
| `public/gaze.js` | Kernel ridge regression, the closed-form cross-validation, and the Cholesky solver |
| `public/reader.js` | The hidden Markov model, the joint posterior, drift correction and layout design |
| `public/cards.js`, `number.js`, `lady.js`, `creep.js`, `blast.js`, `stare.js` | The rules of each game, apart from their drawing |
| `public/*_trick.js` | What each game looks like |
| `public/party.js` | Every monster, on one canvas. It is empty while a mind-reading game reads your eyes, so nothing pulls them away |
| `public/replay.js` | The replay that shows how it knew |
| `test/player.mjs` | The simulated person behind the numbers above |

</details>

## Privacy

**The video never leaves the page.** The face tracker would normally send usage statistics to Google, so `public/hermit.js` stops
it from reaching any other website. The public site saves nothing: your best scores stay in your own browser.

When you run it yourself, each game adds one line to `runs/scores.jsonl` with how it went, but never your card, your number or
anything about your eyes. Only if you tick "Also save my runs" does it also keep the readings, your choice and tiny 32 × 16
pictures of your eyes, in a folder on your laptop that Git ignores. Don't use a real PIN as your secret number.

## What it can't do

It can't read thoughts. It works out what you keep looking at, and when it can't tell, it says so. It needs decent
light on your face, and it hasn't been tested on phones or with glasses yet.

---

<div align="center"><sub>Built by <a href="https://github.com/clarkf19">Clark Fernandes</a>. Face tracking by <a href="https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker">MediaPipe</a>.</sub></div>
