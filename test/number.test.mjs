// Checks that it reads a secret number from a pretend person's eyes. Run: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { BEATS, LEAST, MOST, OVER_MS, SKIP_MS, SURE, digitSpots, guess, nextOrder } from "../public/number.js";
import { MOMENT_MS, Reader, expectedSpread } from "../public/reader.js";
import { random } from "./random.mjs";

const ASPECT = 0.625, SCREEN_CM = 34.5, SLOTS = [0, 1, 2, 3], at = digitSpots(ASPECT);

test("the digits are always in counting order, and every round is different", () => {
  const spread = [0.07, 0.07], even = SLOTS.map(() => [...Array(10).fill(0.09), 0.1]), used = [];
  for (let round = 0; round < MOST; round++) {
    const layout = nextOrder(even, used, at, spread), row = layout.map((_, place) => layout.indexOf(place));
    if (!round) assert.deepEqual(row, [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]);
    const steps = new Set(row.slice(1).map((d, i) => (d - row[i] + 10) % 10));
    assert.ok(steps.size === 1 && (steps.has(1) || steps.has(9)), row.join(" "));
    assert.ok(!used.includes(layout));
    used.push(layout);
  }
});

/** One pretend game. hunt: seconds to find a digit, on average. lapse: share of lamps they miss. miss and moved are in cm. */
function game(r, { miss = 2.6, moved = 1.5, hunt = 0.45, lapse = 0.04, looksAtDigits = true }) {
  const s = miss / SCREEN_CM / 1.2533, spread = expectedSpread([0.025, 0.025]), digits = SLOTS.map(() => Math.floor(r() * 10));
  const angle = r() * 6.28, slid = [Math.cos(angle), Math.sin(angle)].map((v) => (v * moved) / SCREEN_CM);
  const read = (p, bad) => p.map((v, d) => v + slid[d] + bad[d] + 0.4 * s * r.bell()), badness = () => [0.9 * s * r.bell(), 0.9 * s * r.bell()];
  const reader = new Reader(at, spread, ASPECT, { secrets: 4, find: 0.3 }), used = [], beliefs = () => SLOTS.map((i) => reader.belief(i));
  let best = null;
  while (used.length < MOST) {
    const middle = badness(), layout = nextOrder(beliefs(), used, at, spread), bad = at.map(badness);
    used.push(layout);
    reader.sawThemLookAt([0.5, ASPECT / 2], [0, 1, 2].map(() => read([0.5, ASPECT / 2], middle)));
    let here = 0;
    for (const i of SLOTS) {
      const arrive = (i ? 450 : 650) - 1000 * hunt * Math.log(1 - r()), target = r() < lapse ? Math.floor(r() * 10) : layout[digits[i]], looks = [];
      for (let t = SKIP_MS; t < BEATS[i] + OVER_MS; t += MOMENT_MS) {
        const wander = !looksAtDigits || t < arrive || t > BEATS[i] + 300 || r() < 0.05;
        const place = wander ? (r() < 0.5 && looksAtDigits ? here : Math.floor(r() * 10)) : target;
        looks.push(read(at[place], bad[place]));
      }
      here = target;
      reader.sawThemSearch(layout, looks, i);
    }
    best = guess(beliefs());
    if (used.length >= LEAST && best.sure >= SURE) break;
  }
  return { hits: best.digits.filter((d, i) => d === digits[i]).length, sure: best.sure >= SURE, rounds: used.length, nobody: beliefs().every((b) => b[10] > 0.8) };
}

function many(n, seed, how) {
  const r = random(seed), all = Array.from({ length: n }, () => game(r, how)), mean = (f, of = all) => of.reduce((a, g) => a + Number(f(g)), 0) / Math.max(1, of.length);
  const sure = all.filter((g) => g.sure);
  return { all: mean((g) => g.hits === 4), each: mean((g) => g.hits / 4), rounds: mean((g) => g.rounds), sure: sure.length / n, rightWhenSure: mean((g) => g.hits === 4, sure), nobody: mean((g) => g.nobody) };
}
const pc = (x) => `${(100 * x).toFixed(0)}%`;

for (const [name, how, atLeast] of [
  ["good tracking, off by 1.8 cm", { miss: 1.8 }, 0.93],
  ["usual tracking, off by 2.6 cm", {}, 0.9],
  ["poor tracking, off by 3.5 cm", { miss: 3.5 }, 0.8],
  ["moved 4 cm since the watch", { moved: 4 }, 0.88],
  ["misses 1 lamp in 8", { lapse: 0.125 }, 0.8],
]) {
  test(`it reads the whole number: ${name}`, () => {
    const g = many(150, 21, how);
    console.log(`    ${name}: all four digits right ${pc(g.all)}, each digit ${pc(g.each)}, ${g.rounds.toFixed(1)} rounds, sure ${pc(g.sure)} of the time and then right ${pc(g.rightWhenSure)}`);
    assert.ok(g.all >= atLeast, `right only ${pc(g.all)}`);
    assert.ok(g.rightWhenSure >= 0.92, `when sure it is right only ${pc(g.rightWhenSure)}`);
  });
}

test("it does not claim to know the number of someone who only looks around", () => {
  const g = many(150, 22, { looksAtDigits: false });
  console.log(`    looks around: wrongly sure ${pc(g.sure)} of the time`);
  assert.ok(g.sure < 0.02);
});
