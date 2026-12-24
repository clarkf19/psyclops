// Works out which card someone has in mind from where they look.
// One look is not enough to be sure, so belief builds up over several shuffles.

const RANKS = ["Ace", "2", "3", "4", "5", "6", "7", "8", "9", "10", "Jack", "Queen", "King"];
const SUITS = [["Spades", "\u2660"], ["Hearts", "\u2665"], ["Clubs", "\u2663"], ["Diamonds", "\u2666"]];

export const LOOK_MS = 4000;   // how long the cards stay face up
export const MOMENT_MS = 200;  // looks are averaged over moments this long

const FIND = 0.12;      // chance per moment that the person finds their card, which takes about 1.7 s
const DRIFT = 0.03;     // chance per moment that they look away from it again
const STRAY = 0.08;     // chance that a look points nowhere useful
const TRUST = 0.35;     // looks close together repeat the same mistakes, so each counts for less
const SLIP = 0.1;       // chance that they settle on a wrong card in one shuffle, so no single shuffle decides it
const CHEAT = 0.1;      // chance that they are not looking for any card at all
const SHIFT = 0.08;     // how far readings tend to slide when someone moves, in screen widths
const STEP = 0.044;     // slides are tried in steps of this size
const FLOOR = 1e-7;     // nothing is ever ruled out completely

/** Twelve cards with twelve different ranks, so no two look alike. */
export function pickDeck(rand = Math.random) {
  const skip = rand() < 0.5 ? "6" : "9"; // these two are easy to mix up
  return shuffled(RANKS.filter((r) => r !== skip), rand).map((rank) => {
    const [suit, symbol] = SUITS[Math.floor(rand() * 4)];
    return { rank, suit, symbol, short: /^\d/.test(rank) ? rank : rank[0], name: `${rank} of ${suit}`, red: suit === "Hearts" || suit === "Diamonds" };
  });
}

export function shuffled(list, rand = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const bell = (x, y, at, spread) =>
  Math.exp(-0.5 * (((x - at[0]) / spread[0]) ** 2 + ((y - at[1]) / spread[1]) ** 2)) / (2 * Math.PI * spread[0] * spread[1]);

/**
 * Keeps track of two unknowns together: which card it is, and how far the readings have slid
 * because the person moved. A slide points at different cards on each shuffle, so it gives itself away.
 */
export class Reader {
  constructor(spots, spread, aspect) {
    Object.assign(this, { spots, spread, aspect });
    const steps = [-3, -2, -1, 0, 1, 2, 3];
    this.shifts = steps.flatMap((i) => steps.map((j) => [i * STEP, j * STEP]));
    this.anyone = level(this.shifts.map(([x, y]) => Math.exp(-0.5 * (x * x + y * y) / SHIFT ** 2)));
    this.slide = this.anyone;
    this.newCard();
  }

  /** Forgets the card. The slide is only partly forgotten, because people move a little between games. */
  newCard() {
    this.slide = this.slide.map((s, i) => 0.6 * s + 0.4 * this.anyone[i]);
    const n = this.spots.length; // the extra place at the end stands for "no card at all"
    this.table = this.slide.map((s) => [...Array(n).fill((s * (1 - CHEAT)) / n), s * CHEAT]);
  }

  /** They were probably looking at a known place, such as the deck in the middle. */
  sawThemLookAt(at, looks) {
    const { shifts, spread, aspect } = this;
    this.update((s) => {
      let score = 1;
      for (const [x, y] of looks) score *= ((0.8 * bell(x - shifts[s][0], y - shifts[s][1], at, spread) + 0.2 / aspect) * aspect) ** TRUST;
      return () => score;
    });
  }

  /** One shuffle. layout[card] is the spot each card lies on; looks is [x, y] per moment, in order. */
  sawThemSearch(layout, looks) {
    const { spots, shifts, spread, aspect } = this, nowhere = STRAY / aspect;
    this.update((s) => {
      const moments = looks.map(([x, y]) => {
        const near = spots.map((at) => bell(x - shifts[s][0], y - shifts[s][1], at, spread));
        const searching = (1 - STRAY) * near.reduce((a, b) => a + b, 0) / spots.length + nowhere;
        return { searching: (searching * aspect) ** TRUST, ratio: near.map((b) => (((1 - STRAY) * b + nowhere) / searching) ** TRUST) };
      });
      const onlySearched = moments.reduce((a, m) => a * m.searching, 1);
      const settledOn = spots.map((_, spot) => {
        let search = 1, found = 0;
        for (const { ratio } of moments) {
          const next = search * (1 - FIND) + found * DRIFT;
          found = (search * FIND + found * (1 - DRIFT)) * ratio[spot];
          search = next;
        }
        return onlySearched * (search + found);
      });
      const settledAnywhere = settledOn.reduce((a, b) => a + b, 0) / spots.length;
      return (card) => (card === spots.length ? (onlySearched + settledAnywhere) / 2 : (1 - SLIP) * settledOn[layout[card]] + SLIP * settledAnywhere);
    });
  }

  update(scorer) {
    let sum = 0;
    this.table = this.table.map((row, s) => {
      const score = scorer(s);
      return row.map((p, card) => { const v = p * score(card); sum += v; return v; });
    });
    this.table = this.table.map((row) => row.map((v) => v / sum + FLOOR));
    this.slide = level(this.table.map((row) => row.reduce((a, b) => a + b, 0)));
  }

  /** After the reveal: the true card teaches it how far the readings had slid. */
  learnTruth(card) {
    this.slide = level(this.table.map((row) => row[card]));
  }

  /** How likely each card is. The last number is "not looking for any card". */
  get belief() {
    return level(this.table[0].map((_, card) => this.table.reduce((a, row) => a + row[card], 0)));
  }
}

function level(p) {
  const sum = p.reduce((a, b) => a + b, 0);
  return p.map((x) => x / sum);
}

/** Picks the shuffle that will tell us most: cards still in the running are put far apart. */
export function nextLayout(belief, previous, spots, spread, rand = Math.random, tries = 400) {
  const overlap = spots.map((a) => spots.map((b) =>
    Math.exp(-(((a[0] - b[0]) / spread[0]) ** 2 + ((a[1] - b[1]) / spread[1]) ** 2) / 8)));
  const order = spots.map((_, i) => i), root = order.map((i) => Math.sqrt(belief[i]));
  let best = null, lowest = Infinity;
  for (let t = 0; t < tries || !best; t++) {
    const layout = shuffled(order, rand);
    if (previous && layout.some((s, i) => s === previous[i])) continue; // every card must move
    let cost = 0;
    for (let i = 0; i < layout.length; i++) for (let j = 0; j < i; j++) cost += root[i] * root[j] * overlap[layout[i]][layout[j]];
    if (cost < lowest) { lowest = cost; best = layout; }
  }
  return best;
}
