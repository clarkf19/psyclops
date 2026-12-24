// Plays the three arcade games with pretend people whose eyes are read about as badly as a webcam reads them. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { Blaster, LAST_MS } from "../public/blast.js";
import { Creepers, WIN_MS, lairs } from "../public/creep.js";
import { Referee } from "../public/stare.js";
import { random } from "./random.mjs";

const ASPECT = 0.625, SCREEN_CM = 34.5, MS = 33;

/** Someone who looks at what `choose` picks. They take time to react, and the reading is late and off by `miss` cm. */
function player(r, choose, { miss = 3, late = 150, think = 260 } = {}) {
  const s = miss / SCREEN_CM / 1.2533, past = [], slid = [0.5 * s * r.bell(), 0.5 * s * r.bell()];
  let at = [0.5, ASPECT / 2], until = 0, bad = [0, 0], shutFrom = 3000;
  return (t) => {
    if (t >= until) {
      const to = choose();
      if (to) at = [...to];
      until = t + think + 150 * r();
      bad = [0.8 * s * r.bell(), 0.8 * s * r.bell()];
    }
    if (t > shutFrom + 150) shutFrom = t + 2500 + 3000 * r();
    past.push({ eyes: at.map((v, d) => v + bad[d] + slid[d] + 0.3 * s * r.bell()), shut: t > shutFrom });
    return past[Math.max(0, past.length - 1 - Math.round(late / MS))];
  };
}

function creep(r, how) {
  const game = new Creepers(lairs(ASPECT), r);
  const worst = () => game.all.filter((m) => m.here).sort((a, b) => b.near - a.near)[0]?.at;
  const look = how.choose === null ? null : player(r, worst, how);
  while (!game.caught && !game.won) { const l = look?.(game.t); game.step(MS, l?.eyes ?? null, l?.shut); }
  return { won: game.won, seconds: game.t / 1000 };
}
function blast(r, how) {
  const game = new Blaster(ASPECT, r);
  const next = () => [...game.foes].sort((a, b) => b.near - a.near)[0]?.at;
  const look = how.choose === null ? null : player(r, next, how);
  while (!game.over) { const l = look?.(game.t); game.step(MS, l && !l.shut ? l.eyes : null); }
  return { won: game.lives > 0, seconds: game.t / 1000, hits: game.hits };
}
const many = (play, how, n = 300) => { const r = random(11); return Array.from({ length: n }, () => play(r, how)); };
const share = (list) => list.filter((g) => g.won).length / list.length;
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const PEOPLE = [["a good reading", { miss: 2 }], ["a usual reading", { miss: 3 }], ["a rough reading", { miss: 4.5 }], ["someone slow", { miss: 3, think: 480 }]];

test("Don't Look Away can be won by looking, and only by looking", () => {
  for (const [name, how] of PEOPLE) {
    const games = many(creep, how);
    console.log(`    ${name}: gets through ${(100 * share(games)).toFixed(0)}% of games, and usually lasts ${middle(games.map((g) => g.seconds)).toFixed(0)} s of ${WIN_MS / 1000}`);
    if (how.miss <= 3 && !how.think) assert.ok(share(games) > 0.3 && share(games) < 0.95, "it should be hard, but fair");
    assert.ok(middle(games.map((g) => g.seconds)) > 20);
  }
  const asleep = many(creep, { choose: null }, 50);
  assert.ok(asleep.every((g) => !g.won && g.seconds < 14 && g.seconds > 5));
});

test("Eye Blaster can be won by looking, and only by looking", () => {
  for (const [name, how] of PEOPLE) {
    const games = many(blast, how);
    console.log(`    ${name}: lasts the minute in ${(100 * share(games)).toFixed(0)}% of games, and usually blasts ${middle(games.map((g) => g.hits))}`);
    if (how.miss <= 3 && !how.think) assert.ok(share(games) > 0.3 && share(games) < 0.95, "it should be hard, but fair");
    assert.ok(middle(games.map((g) => g.hits)) > 15);
  }
  assert.ok(many(blast, { choose: null }, 50).every((g) => !g.won && g.hits === 0 && g.seconds < LAST_MS / 2000));
});

test("Stare Down ends on a blink or a look away, and on nothing else", () => {
  const run = (f, ms = 20000) => {
    const ref = new Referee(0, [0.5, ASPECT / 2]);
    for (let t = 0; t < ms; t += MS) { const said = ref.see({ t, seen: true, blink: false, gaze: [0.52, 0.3], ...f(t) }); if (said) return [said, t]; }
    return null;
  };
  assert.equal(run(() => ({})), null, "staring");
  assert.equal(run((t) => ({ blink: t < 400 })), null, "a blink before it starts");
  assert.equal(run((t) => ({ blink: t === MS * 100 })), null, "one bad picture");
  const [why, when] = run((t) => ({ blink: t > 5000 && t < 5150 }));
  assert.equal(why, "blink");
  assert.ok(when < 5150);
  assert.equal(run((t) => ({ gaze: t > 5000 && t < 5600 ? [0.05, 0.1] : [0.5, 0.3] })), null, "a quick glance");
  assert.equal(run((t) => ({ gaze: t > 5000 ? [0.02, 0.1] : [0.5, 0.3] }))[0], "away");
  assert.equal(run((t) => ({ seen: t < 5000, gaze: null }))[0], "away", "leaving");
});
