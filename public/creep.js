// Don't Look Away: monsters creep up on you, but only while you are not looking at them.

export const WIN_MS = 45000;
const ARRIVE = [0, 700, 4500, 10500, 19000, 29000]; // when each monster turns up, in ms
const REACH = 0.2;     // a monster knows you are looking when your eyes are this close, in screen widths
const BACK = 0.5;      // how fast it backs off while you look: 1 is the whole way, in a second
const SLOW = 0.085, FAST = 0.127; // how fast it creeps, at the start and at the end
const BLINK = 5;       // a blink is a chance to run

/** The six places they come from, far enough apart for a webcam to tell which one you mean. */
export const lairs = (aspect) => [[0.17, 0.3], [0.83, 0.7], [0.83, 0.3], [0.17, 0.7], [0.5, 0.3], [0.5, 0.7]].map(([x, y]) => [x, aspect * y]);

export class Creepers {
  constructor(spots, rand = Math.random) {
    this.all = spots.map((at, i) => ({ at, i, near: 0.12, here: false, watched: false, pace: 0.85 + 0.3 * rand() }));
    Object.assign(this, { t: 0, caught: null });
  }

  get won() { return !this.caught && this.t >= WIN_MS; }

  /** eyes: where they look, or null if there is nobody there. shut: they are blinking. */
  step(ms, eyes, shut = false) {
    if (this.caught || this.won) return;
    this.t += ms;
    const speed = SLOW + (FAST - SLOW) * Math.min(1, this.t / WIN_MS), here = this.all.filter((m) => m.here);
    this.all.forEach((m, i) => { if (this.t >= ARRIVE[i]) m.here = true; });
    let seen = null, least = REACH;
    if (eyes && !shut) for (const m of here) {
      const d = Math.hypot(m.at[0] - eyes[0], m.at[1] - eyes[1]) - (m.watched ? 0.03 : 0);
      if (d < least) { least = d; seen = m; }
    }
    for (const m of here) {
      m.watched = m === seen;
      m.near = Math.max(0, m.near + (m.watched ? -BACK : speed * m.pace * (shut ? BLINK : 1)) * (ms / 1000));
      if (m.near >= 1 && !this.caught) this.caught = m;
    }
  }
}
