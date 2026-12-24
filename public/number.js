// The secret number: ten digits, always in counting order so each one is quick to find.
import { bestLayout } from "./reader.js";

export const BEATS = [2500, 2000, 2000, 2000]; // how long each lamp stays on. The first digit takes longest to find.
export const SKIP_MS = 600;   // they need this long to react and find the digit
export const OVER_MS = 200;   // and they are still looking at it just after the next lamp comes on
export const SURE = 0.8;      // how sure it must be of all four digits together
export const LEAST = 2, MOST = 5; // rounds

/** Two rows of five. Up and down is the hard direction for a webcam, so the rows are far apart. */
export const digitSpots = (aspect) => Array.from({ length: 10 }, (_, i) => [0.1 + 0.2 * (i % 5), aspect * (i < 5 ? 0.24 : 0.76)]);

// layout[digit] is the place it lies on: forwards or backwards, starting from any digit.
const ORDERS = [1, -1].flatMap((step) => Array.from({ length: 10 }, (_, first) => {
  const layout = [];
  for (let place = 0; place < 10; place++) layout[(first + step * place + 10) % 10] = place;
  return layout;
}));
const USUAL = ORDERS[1]; // 1 2 3 4 5, then 6 7 8 9 0

/** A new order each round, so a reading that is off points at a different digit every time. */
export function nextOrder(beliefs, used, spots, spread) {
  return used.length ? bestLayout(ORDERS.filter((o) => !used.includes(o)), beliefs, spots, spread) : USUAL;
}

/** Its best guess for each digit, and how sure it is of all of them together. */
export function guess(beliefs) {
  const tops = beliefs.map((b) => Math.max(...b.slice(0, 10)));
  return { digits: beliefs.map((b, i) => b.indexOf(tops[i])), each: tops, sure: tops.reduce((a, p) => a * p, 1) };
}
