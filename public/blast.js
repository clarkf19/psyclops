// Eye Blaster: things fly at you, and looking at one long enough blasts it.

export const LAST_MS = 60000, LIVES = 3;
const HEAT_MS = 360, COOL_MS = 900; // how long a look takes to blast something, and to wear off again
const REACH = 0.13;                 // how close your eyes must be, in screen widths. Big things are easier.
const APART = 0.24;                 // new ones keep this far from the others, so it is clear which one you mean
const between = (a, b, t) => a + (b - a) * Math.min(1, t / LAST_MS);

export class Blaster {
  constructor(aspect, rand = Math.random) {
    Object.assign(this, { aspect, rand, t: 0, foes: [], lives: LIVES, hits: 0, next: 200, target: null, made: 0 });
  }

  get over() { return this.lives <= 0 || this.t >= LAST_MS; }

  /** eyes: where they look, or null. Returns what happened: [["pop" | "ouch", foe]]. */
  step(ms, eyes) {
    if (this.over) return [];
    this.t += ms;
    if (this.t >= this.next && this.spawn()) this.next = this.t + between(1150, 490, this.t) * (0.8 + 0.4 * this.rand());

    let target = null, least = Infinity;
    if (eyes) for (const f of this.foes) {
      const d = Math.hypot(f.at[0] - eyes[0], f.at[1] - eyes[1]) - (f === this.target ? 0.03 : 0);
      if (d < REACH + 0.06 * f.near && d < least) { least = d; target = f; }
    }
    this.target = target;
    const news = [];
    for (const f of this.foes) {
      f.near += ms / f.takes;
      f.heat = Math.max(0, f.heat + (f === target ? ms / HEAT_MS : -ms / COOL_MS));
      if (f.heat >= 1) { this.hits++; news.push(["pop", f]); }
      else if (f.near >= 1) { this.lives--; news.push(["ouch", f]); }
    }
    if (news.length) {
      this.foes = this.foes.filter((f) => !news.some(([, gone]) => gone === f));
      if (!this.foes.includes(this.target)) this.target = null;
    }
    return news;
  }

  spawn() {
    if (this.foes.length >= 7) return false;
    for (let tries = 0; tries < 30; tries++) {
      const at = [0.12 + 0.76 * this.rand(), this.aspect * (0.2 + 0.62 * this.rand())];
      if (this.foes.some((f) => Math.hypot(f.at[0] - at[0], f.at[1] - at[1]) < APART)) continue;
      this.foes.push({ at, near: 0, heat: 0, takes: between(5200, 2900, this.t), id: this.made++ });
      return true;
    }
    return false;
  }
}
