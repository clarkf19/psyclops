// Find the Lady: the Queen is always where you are not looking.

const NEAR = 0.3;       // she leaves when your eyes come this close, in screen widths
const FAR = 0.36;       // and goes at least this far from them
const CHECKED = 0.12;   // you have checked a card when your eyes were this close to it
const FORGET_MS = 8000; // people rarely look again at a card they checked in the last few seconds
const REST_MS = 120;    // she never moves twice within this time

const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Decides when the Queen moves, and which card she swaps places with. */
export class Lady {
  constructor(spots, at, rand = Math.random) {
    Object.assign(this, { spots, at, rand, moved: -Infinity, checked: spots.map(() => -Infinity) });
  }

  /** Call this for every look. Returns the spot she moves to, or -1 if she stays. */
  look(t, eyes) {
    this.spots.forEach((s, i) => { if (apart(s, eyes) < CHECKED) this.checked[i] = t; });
    if (apart(this.spots[this.at], eyes) > NEAR || t - this.moved < REST_MS) return -1;
    this.moved = t;
    this.at = this.hide(t, eyes);
    return this.at;
  }

  /** The last place you are likely to look next: far from your eyes, and checked a moment ago. */
  hide(t, eyes) {
    const far = this.spots.map((s) => apart(s, eyes)), least = Math.min(FAR, Math.max(...far));
    let best = -1, lowest = Infinity;
    far.forEach((d, i) => {
      if (d < least || i === this.at) return;
      const risk = Math.exp(-d / 0.2) + 0.5 * Math.min(1, (t - this.checked[i]) / FORGET_MS) + 0.15 * this.rand();
      if (risk < lowest) { lowest = risk; best = i; }
    });
    return best;
  }
}
