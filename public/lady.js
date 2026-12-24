// Find the Lady: the Queen is always where you are not looking, and she never lies still for long.

const NEAR = 0.3;       // she leaves when your eyes come this close, in screen widths
const FAR = 0.36;       // and goes at least this far from them
const CHECKED = 0.12;   // you have checked a card when your eyes were this close to it
const FORGET_MS = 8000; // people rarely look again at a card they checked in the last few seconds
const REST_MS = 120;    // she never moves twice within this time
const STAY_MS = [170, 250]; // she moves on after this long anyway, before anyone who glimpsed her can press Space
const RETURN_MS = 1500; // and keeps away from the places she has just left, because that is where they will click

const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Decides when the Queen moves, and which card she swaps places with. */
export class Lady {
  constructor(spots, at, rand = Math.random) {
    Object.assign(this, { spots, at, rand, moved: -Infinity, due: Infinity, ran: false, checked: spots.map(() => -Infinity), left: spots.map(() => -Infinity) });
  }

  /** Call this for every look. Returns the spot she moves to, or -1 if she stays. `ran` tells whether your eyes scared her off. */
  look(t, eyes) {
    this.spots.forEach((s, i) => { if (apart(s, eyes) < CHECKED) this.checked[i] = t; });
    if (this.due === Infinity) this.due = t + this.stay();
    this.ran = apart(this.spots[this.at], eyes) <= NEAR;
    if ((!this.ran && t < this.due) || t - this.moved < REST_MS) return -1;
    this.moved = this.left[this.at] = t;
    this.due = t + this.stay();
    this.at = this.hide(t, eyes);
    return this.at;
  }

  stay() {
    return STAY_MS[0] + (STAY_MS[1] - STAY_MS[0]) * this.rand();
  }

  /** Two other cards far from your eyes. They change along with her, so a change never gives her away. */
  decoys(eyes, not) {
    const free = this.spots.map((s, i) => [i, apart(s, eyes) + 0.3 * this.rand()])
      .filter(([i]) => i !== this.at && i !== not && apart(this.spots[i], eyes) > NEAR);
    return free.sort((a, b) => b[1] - a[1]).slice(0, 2).map(([i]) => i);
  }

  /** The last place you are likely to look next: far from your eyes, and checked a moment ago. */
  hide(t, eyes) {
    const far = this.spots.map((s) => apart(s, eyes)), least = Math.min(FAR, Math.max(...far));
    let best = -1, lowest = Infinity;
    far.forEach((d, i) => {
      if (d < least || i === this.at) return;
      const risk = Math.exp(-d / 0.2) + 0.5 * Math.min(1, (t - this.checked[i]) / FORGET_MS) + 0.15 * this.rand()
        + 0.6 * Math.max(0, 1 - (t - this.left[i]) / RETURN_MS);
      if (risk < lowest) { lowest = risk; best = i; }
    });
    return best;
  }
}
