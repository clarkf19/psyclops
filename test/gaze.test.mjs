// Checks that it can learn where a pretend person looks. Run: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { learn, look } from "../public/gaze.js";
import { spots, watchAt, WATCH_MS } from "../public/path.js";
import { random } from "./random.mjs";

const ASPECT = 0.625, SCREEN_CM = 34.5;

/** A pretend face 55 cm away. Gives the numbers the camera would see when it looks at a point. */
function person(r, { jitter = 1 } = {}) {
  const quirks = Array.from({ length: 8 }, () => r.bell());
  return (target, head = { x: 0, y: 0, yaw: 0 }) => {
    const across = Math.atan(((target[0] - 0.5) * SCREEN_CM - head.x) / 55), down = Math.atan((target[1] * SCREEN_CM + 1 - head.y) / 55);
    const e = [];
    for (const side of [0, 1]) {
      const u = -0.4 * Math.sin(across + 0.03 * quirks[side] - head.yaw), v = 0.4 * Math.sin(down + 0.03 * quirks[2 + side]) * 0.8;
      e.push(u + 0.006 * jitter * r.bell(), v + 0.008 * jitter * r.bell(), -0.16 + 0.35 * v + 0.006 * jitter * r.bell(), 0.1 + 0.1 * v + 0.006 * jitter * r.bell());
    }
    for (const side of [1, -1]) e.push(...[side * across, -side * across, -down, down].map((a) => Math.max(0, 1.6 * a) + 0.03 * jitter * r.bell()));
    const p = [];
    for (const side of [0, 1]) for (let row = 0; row < 8; row++) for (let col = 0; col < 16; col++) {
      const d = Math.hypot((col - 7.5) / 10.7 - e[side * 4], (row - 3.5) / 10.7 - e[side * 4 + 1]);
      p.push(1.5 / (1 + Math.exp((d - 0.2) * 25)) - 0.4 + 0.15 * jitter * r.bell());
    }
    return { e, h: [head.yaw * 57 + 0.4 * r.bell(), 0.4 * r.bell(), 0.3 * r.bell(), head.x / 9 + 0.004 * r.bell(), head.y / 9 + 0.004 * r.bell(), 0.004 * r.bell()], p };
  };
}

function followWatch(r, see, lag = 170) {
  const out = [];
  for (let t = 0; t < WATCH_MS; t += 33.3) out.push({ t, ...see(watchAt(t - lag, ASPECT)) });
  return out;
}

const cm = (a, b) => SCREEN_CM * Math.hypot(a[0] - b[0], a[1] - b[1]);

test("it learns where someone looks, and how far their eyes trail the watch", () => {
  const r = random(1), see = person(r), started = performance.now();
  const model = learn(followWatch(r, see), ASPECT);
  const took = performance.now() - started;
  assert.equal(model.ok, true, model.reason);
  assert.ok(Math.abs(model.lag - 170) <= 50, `lag ${model.lag}`);
  const misses = spots(ASPECT).map((s) => {
    const g = Array.from({ length: 6 }, () => look(model, see(s)));
    return cm([0, 1].map((d) => g.reduce((a, x) => a + x[d], 0) / 6), s);
  });
  const mean = misses.reduce((a, b) => a + b) / 12;
  assert.ok(mean < 1.5, `off by ${mean.toFixed(2)} cm`);
  assert.ok(model.error * SCREEN_CM > mean * 0.5, "its own estimate must not be wildly hopeful");
  assert.ok(took < 6000, `took ${took.toFixed(0)} ms`);
  console.log(`    off by ${mean.toFixed(2)} cm, thinks ${(model.error * SCREEN_CM).toFixed(2)} cm, learned in ${(took / 1000).toFixed(1)} s`);
});

test("it says so when the eyes did not follow the watch", () => {
  const r = random(2), see = person(r);
  const still = followWatch(r, see).map((s) => ({ ...see([0.5, 0.3]), t: s.t }));
  assert.equal(learn(still, ASPECT).ok, false);
  let at = [0.5, 0.3];
  const wandering = followWatch(r, see).map((s, i) => { if (i % 12 === 0) at = [r(), r() * ASPECT]; return { ...see(at), t: s.t }; });
  assert.equal(learn(wandering, ASPECT).ok, false);
  assert.equal(learn(followWatch(r, see).slice(0, 60), ASPECT).ok, false);
});

test("with very jittery eyes it still works, and does not claim to be better than it is", () => {
  const r = random(4), see = person(r, { jitter: 9 }), model = learn(followWatch(r, see), ASPECT);
  assert.equal(model.ok, true, model.reason);
  const miss = Array.from({ length: 10 }, () => spots(ASPECT)).flat().map((s) => {
    const g = Array.from({ length: 6 }, () => look(model, see(s)));
    return cm([0, 1].map((d) => g.reduce((a, x) => a + x[d], 0) / 6), s);
  });
  const mean = miss.reduce((a, b) => a + b) / miss.length, claimed = model.error * SCREEN_CM;
  console.log(`    jittery eyes: off by ${mean.toFixed(1)} cm, thinks ${claimed.toFixed(1)} cm`);
  assert.ok(mean < 4 && mean < 1.3 * claimed);
});

test("a few glances away do not spoil the learning", () => {
  const r = random(3), see = person(r);
  const s = followWatch(r, see).map((x) => ((x.t > 6000 && x.t < 7000) || (x.t > 15000 && x.t < 16200) ? { ...see([0.1, 0.05]), t: x.t } : x));
  const model = learn(s, ASPECT);
  assert.equal(model.ok, true);
  const mean = spots(ASPECT).reduce((a, p) => a + cm(look(model, see(p)), p), 0) / 12;
  assert.ok(mean < 2.8, `off by ${mean.toFixed(2)} cm`);
});
