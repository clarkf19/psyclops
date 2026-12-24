// The cards: twelve that cannot be mixed up, and how they are shuffled.
import { bestLayout } from "./reader.js";

export const LOOK_MS = 4000;   // how long the cards stay face up

const RANKS = ["Ace", "2", "3", "4", "5", "6", "7", "8", "9", "10", "Jack", "Queen", "King"];
const SUITS = [["Spades", "\u2660"], ["Hearts", "\u2665"], ["Clubs", "\u2663"], ["Diamonds", "\u2666"]];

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

/** The shuffle that will tell us most, out of many random ones. Every card moves. */
export function nextLayout(belief, previous, spots, spread, rand = Math.random, tries = 400) {
  const order = spots.map((_, i) => i), layouts = [];
  for (let t = 0; t < tries || !layouts.length; t++) {
    const layout = shuffled(order, rand);
    if (!previous?.some((s, i) => s === layout[i])) layouts.push(layout);
  }
  return bestLayout(layouts, [belief], spots, spread);
}
