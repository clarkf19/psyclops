// Works out what someone has in mind from where they look.
// One look is not enough to be sure, so belief builds up over several.

export const MOMENT_MS = 200;  // looks are averaged over moments this long

const DRIFT = 0.03;     // chance per moment that they look away from the right place again
const STRAY = 0.08;     // chance that a look points nowhere useful
const TRUST = 0.35;     // looks close together repeat the same mistakes, so each counts for less
const SLIP = 0.1;       // chance that they settle on a wrong place, so no single shuffle decides it
const CHEAT = 0.1;      // chance that they are not looking for anything at all
const SHIFT = 0.08;     // how far readings tend to slide when someone moves, in screen widths
const STEP = 0.044;     // slides are tried in steps of this size
const SMALL = 0.12;     // a Reader can work out slides up to about this size by itself
const RESTLESS = 0.045; // readings that jump about more than this are not of eyes at rest
const LOST = 0.5;       // no one slides this far
const FLOOR = 1e-4;     // nothing is ever ruled out completely

const STEPS = [-3, -2, -1, 0, 1, 2, 3];
const SHIFTS = STEPS.flatMap((i) => STEPS.map((j) => [i * STEP, j * STEP]));
const ANYONE = level(SHIFTS.map(([x, y]) => Math.exp(-0.5 * (x * x + y * y) / SHIFT ** 2)));

const bell = (x, y, at, spread) =>
  Math.exp(-0.5 * (((x - at[0]) / spread[0]) ** 2 + ((y - at[1]) / spread[1]) ** 2)) / (2 * Math.PI * spread[0] * spread[1]);

function level(p) {
  const sum = p.reduce((a, b) => a + b, 0);
  return p.map((x) => x / sum);
}

/**
 * Keeps track of what they have in mind, and of how far the readings have slid because they moved.
 * A slide points at different places on each shuffle, so it gives itself away.
 */
export class Reader {
  /**
   * spots: the places to look at. secrets: how many things they have in mind (one card, or four digits).
   * find: chance per moment that they find what they look for. slide: what an earlier trick learned about the slide.
   */
  constructor(spots, spread, aspect, { secrets = 1, find = 0.12, slide = ANYONE } = {}) {
    Object.assign(this, { spots, spread, aspect, find });
    // The slide is only partly remembered, because people move a little between tricks.
    this.slide = slide.map((s, i) => 0.6 * s + 0.4 * ANYONE[i]);
    const n = spots.length; // the extra place at the end stands for "not looking for anything"
    this.given = Array.from({ length: secrets }, () => SHIFTS.map(() => [...Array(n).fill((1 - CHEAT) / n), CHEAT]));
  }

  /** They were probably looking at a known place, such as the star in the middle. */
  sawThemLookAt(at, looks) {
    const { spread, aspect } = this;
    this.weigh(SHIFTS.map(([dx, dy]) => looks.reduce((score, [x, y]) =>
      score * ((0.8 * bell(x - dx, y - dy, at, spread) + 0.2 / aspect) * aspect) ** TRUST, 1)));
  }

  /** They looked for one secret. layout[thing] is the spot it lies on; looks is [x, y] per moment, in order. */
  sawThemSearch(layout, looks, secret = 0) {
    const { spots, spread, aspect, find } = this, nowhere = STRAY / aspect, n = spots.length;
    const given = [];
    this.weigh(SHIFTS.map(([dx, dy], s) => {
      const moments = looks.map(([x, y]) => {
        const near = spots.map((at) => bell(x - dx, y - dy, at, spread));
        const searching = (1 - STRAY) * near.reduce((a, b) => a + b, 0) / n + nowhere;
        return { searching: (searching * aspect) ** TRUST, ratio: near.map((b) => (((1 - STRAY) * b + nowhere) / searching) ** TRUST) };
      });
      const onlySearched = moments.reduce((a, m) => a * m.searching, 1);
      const settledOn = spots.map((_, spot) => {
        let search = 1, found = 0;
        for (const { ratio } of moments) {
          const next = search * (1 - find) + found * DRIFT;
          found = (search * find + found * (1 - DRIFT)) * ratio[spot];
          search = next;
        }
        return onlySearched * (search + found);
      });
      const settledAnywhere = settledOn.reduce((a, b) => a + b, 0) / n;
      const joint = this.given[secret][s].map((p, thing) => p * (thing === n ? (onlySearched + settledAnywhere) / 2
        : (1 - SLIP) * settledOn[layout[thing]] + SLIP * settledAnywhere));
      const sum = joint.reduce((a, b) => a + b, 0);
      given.push(joint.map((p) => p / sum + FLOOR));
      return sum;
    }));
    this.given = this.given.with(secret, given);
  }

  /** What it would believe after these looks, without taking them in. */
  peek(layout, looks, secret = 0) {
    const { slide, given } = this;
    this.sawThemSearch(layout, looks, secret);
    const belief = this.belief(secret);
    Object.assign(this, { slide, given });
    return belief;
  }

  /** The readings were just moved to a new middle: what it knew of the slide is out of date, but not what they have in mind. */
  recentred() {
    this.given = this.given.map((_, secret) => { const belief = this.belief(secret); return SHIFTS.map(() => belief); });
    this.slide = ANYONE;
  }

  weigh(scores) {
    this.slide = level(level(this.slide.map((p, s) => p * scores[s])).map((p) => p + FLOOR));
  }

  /** After the reveal: the truth teaches it how far the readings had slid. */
  learnTruth(...truths) {
    this.slide = level(this.slide.map((p, s) => truths.reduce((a, thing, secret) => a * this.given[secret][s][thing], p)));
  }

  /** How likely each thing is. The last number is "not looking for anything". */
  belief(secret = 0) {
    return level(this.given[secret][0].map((_, thing) => this.slide.reduce((a, p, s) => a + p * this.given[secret][s][thing], 0)));
  }
}

/**
 * How far off to expect the readings to be. The lesson shows how well it reads these eyes, but people
 * also move and look around differently afterwards, which adds about 2 cm on a laptop.
 */
export const expectedSpread = (lesson) => lesson.map((s) => Math.hypot(1.15 * s, 0.06));

/**
 * When someone sits up or leans in, every reading can slide by 10 cm, far more than a Reader looks for.
 * looks: raw readings while they looked at a known place. moved: how far the readings are already being moved back.
 * Returns how far to move them back from now on. It stays the same if the slide is small, or if their eyes were not at rest.
 */
export function recentre(looks, at, moved = [0, 0]) {
  if (looks.length < 5) return moved;
  const half = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
  const rest = [0, 1].map((d) => half(looks.map((l) => l[d])));
  if ([0, 1].some((d) => half(looks.map((l) => Math.abs(l[d] - rest[d]))) > RESTLESS)) return moved;
  const off = rest.map((v, d) => v - at[d]);
  if (Math.hypot(...off) > LOST || Math.hypot(off[0] - moved[0], off[1] - moved[1]) < SMALL) return moved;
  return off;
}

/** Its best guess of the slide, in screen widths. */
export const slideOf = (slide) => [0, 1].map((d) => (slide || []).reduce((a, p, s) => a + p * SHIFTS[s][d], 0));

/** Picks the layout that will tell us most: things still in the running are put far apart. */
export function bestLayout(layouts, beliefs, spots, spread) {
  const overlap = spots.map((a) => spots.map((b) =>
    Math.exp(-(((a[0] - b[0]) / spread[0]) ** 2 + ((a[1] - b[1]) / spread[1]) ** 2) / 8)));
  const roots = beliefs.map((belief) => belief.map(Math.sqrt));
  let best = null, lowest = Infinity;
  for (const layout of layouts) {
    let cost = 0;
    for (const root of roots) for (let i = 0; i < layout.length; i++) for (let j = 0; j < i; j++) cost += root[i] * root[j] * overlap[layout[i]][layout[j]];
    if (cost < lowest) { lowest = cost; best = layout; }
  }
  return best;
}
