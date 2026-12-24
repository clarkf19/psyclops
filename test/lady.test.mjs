// Checks that the Queen gets away from a pretend person's eyes. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { Lady } from "../public/lady.js";
import { spots } from "../public/path.js";
import { random } from "./random.mjs";

const at = spots(0.625), SCREEN_CM = 34.5, apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test("she leaves when your eyes come close, and goes far away", () => {
  const r = random(1);
  for (let i = 0; i < 500; i++) {
    const from = i % 12, lady = new Lady(at, from, r), eyes = [at[from][0] + 0.1 * r.bell(), at[from][1] + 0.05 * r.bell()], near = apart(eyes, at[from]) <= 0.3, to = lady.look(1000, eyes);
    if (!near) { assert.equal(to, -1); continue; }
    assert.ok(to >= 0 && to !== from && lady.at === to);
    assert.ok(apart(at[to], eyes) >= Math.min(0.36, 0.99 * Math.max(...at.map((p) => apart(p, eyes)))));
    assert.equal(lady.look(1050, at[to]), -1, "she needs a moment before she can move again");
  }
});

/** 20 seconds of hunting. The camera and the screen make her late by `late` ms. Returns the longest look right at her. */
function hunt(r, { miss, late, jumpy, moves = true }) {
  let queen = [0, 3, 8, 11][Math.floor(r() * 4)], here = 5, until = 0, bad = [0, 0], onHer = 0, longest = 0, hops = 0;
  const lady = new Lady(at, queen, r), s = miss / SCREEN_CM / 1.2533, seen = Array(12).fill(-1e9), past = [];
  for (let t = 0; t < 20000; t += 11) {
    if (t >= until) { // the eyes go to a nearby card, or jump, mostly to one they have not just read
      seen[here] = t;
      const jump = r() < jumpy, pull = at.map((p, i) => (i === here ? 0 : (jump ? 1 : Math.exp(-apart(p, at[here]) / 0.18)) * (t - seen[i] < 5000 ? 0.15 : 1)));
      let pick = r() * pull.reduce((a, b) => a + b, 0);
      here = Math.max(0, pull.findIndex((v) => (pick -= v) <= 0));
      until = t + 200 + 80 * r() - 80 * Math.log(1 - r());
      bad = [0.9 * s * r.bell(), 0.9 * s * r.bell()];
    }
    past.push(at[here].map((v, d) => v + bad[d]));
    const then = past[past.length - 1 - Math.round(late / 11)];
    if (moves && t % 33 < 11 && then && lady.look(t, then.map((v) => v + 0.3 * s * r.bell())) >= 0) { queen = lady.at; hops++; }
    onHer = here === queen ? onHer + 11 : 0;
    longest = Math.max(longest, onHer);
  }
  return { longest, hops };
}

for (const [name, how, atMost] of [["a quick camera", { miss: 2.6, late: 120 }, 0.02], ["a slow camera and rough reading", { miss: 4, late: 180 }, 0.06]]) {
  test(`she gets away: ${name}`, () => {
    for (const jumpy of [0.1, 0.6]) {
      const r = random(3), all = Array.from({ length: 200 }, () => hunt(r, { ...how, jumpy })), still = Array.from({ length: 200 }, () => hunt(r, { ...how, jumpy, moves: false }));
      const found = (list) => list.filter((h) => h.longest >= 330).length / list.length; // long enough to be sure it is her
      console.log(`    ${name}, ${jumpy > 0.5 ? "jumping all over" : "reading nearby cards"}: found her ${(100 * found(all)).toFixed(0)}% of the time, or ${(100 * found(still)).toFixed(0)}% if she never moved. She moved ${(all.reduce((a, h) => a + h.hops, 0) / 200).toFixed(0)} times`);
      assert.ok(found(all) <= atMost && found(still) > 0.7);
    }
  });
}

/**
 * Someone sharp: they know her from the corner of an eye, press Space at once, and click where they last saw her.
 * `notice` is how long she must lie still for them to know her. Returns whether they caught her.
 */
function pounce(r, { late = 150, notice = 200, reach = 0.55 } = {}) {
  let queen = [0, 3, 8, 11][Math.floor(r() * 4)], here = [0.5, 0.31], until = 250, since = 0, saw = -1, press = Infinity;
  const lady = new Lady(at, queen, r), past = [];
  for (let t = 0; t < 20000; t += 11) {
    if (t >= until) { here = at[Math.floor(r() * 12)]; until = t + 250 + 200 * r(); }
    past.push(here);
    const then = past[past.length - 1 - Math.round(late / 11)];
    if (t % 33 < 11 && then && lady.look(t, then.map((v) => v + 0.05 * r.bell())) >= 0) { queen = lady.at; since = t; }
    if (t - since >= notice && apart(at[queen], here) < reach) {
      saw = queen;
      if (press === Infinity) press = t + 330 + 200 * r(); // deciding, then moving a finger
    }
    if (t >= press) return saw === queen;
  }
  return false;
}

test("spotting her from the corner of your eye is not enough", () => {
  // Knowing a small letter from the corner of an eye takes about a fifth of a second. 120 ms is faster than people
  // manage, and shows where hiding stops working: someone who always sees her at once can only be slowed down.
  for (const [notice, atMost] of [[120, 0.4], [200, 0.1], [260, 0.03]]) {
    const r = random(5), games = 2000, caught = Array.from({ length: games }, () => pounce(r, { notice })).filter(Boolean).length / games;
    console.log(`    known after ${notice} ms: caught her ${(100 * caught).toFixed(1)}% of the time`);
    assert.ok(caught <= atMost, "she should be gone before they can press Space"); // a blind guess is right 8% of the time
  }
});
