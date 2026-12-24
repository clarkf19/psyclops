// Learns where one person is looking, from about 25 seconds of them following the watch.
//
// It compares a new look with every look it has already seen, and blends where those were
// pointing (kernel ridge regression). It tries several ways of comparing, and keeps the one
// that does best on parts of the swing it was not taught with.
import { watchAt } from "./path.js";

// How much each number usually changes when the eyes move, so they all count fairly.
// Eyes: iris across, iris down, top lid, bottom lid (right eye, left eye), then the tracker's
// own "looking in / out / up / down" for each eye.
const EYE_SCALE = [0.05, 0.03, 0.05, 0.05, 0.05, 0.03, 0.05, 0.05, ...Array(8).fill(0.25)];
// Head: turn, nod, tilt (degrees), position across and down (eye distances), closeness.
const HEAD_SCALE = [5, 5, 5, 0.3, 0.3, 0.05];

const BIN_MS = 120;      // average neighbouring pictures to calm the jitter
const BLOCK_MS = 2000;   // it is checked on blocks this long, each one left out of the teaching
const GAP_MS = 250;      // unused gap around each block, because neighbouring pictures are so alike
const WINDOW_MS = 240;   // errors are measured on short averages, the way the show uses them
const LAGS = [0, 50, 100, 150, 200, 250, 300, 350, 400];
const MIXES = [
  { eyes: 1, head: 0, pics: 0 },
  { eyes: 1, head: 0.3, pics: 0 },
  { eyes: 1, head: 0.3, pics: 3 },
  { eyes: 1, head: 0.3, pics: 12 },
  { eyes: 0.1, head: 0.3, pics: 12 },
];
const RIDGES = [0.01, 0.03, 0.1, 0.3, 1, 3];
const START = { mix: MIXES[2], ridge: 0.1 };

const GOOD_ERROR = 0.17; // in screen widths; worse than this and the eyes were not followed

/** samples: [{ t, e, h, p }], with t in ms since the watch appeared. */
export function learn(samples, aspect) {
  const bins = average(samples);
  if (bins.length < 100) return { ok: false, reason: "too few clear pictures", bins: bins.length };

  const data = prepare(bins);
  const parts = {
    eyes: gram(data.E, data.E, (d) => (1 + d) ** 2),
    head: gram(data.H, data.H),
    pics: gram(data.P, data.P),
  };
  const blocks = split(bins);

  // How far the eyes trail behind the watch, including the camera's own delay.
  let best = { error: Infinity };
  const first = checker(blend(parts, START.mix), START.ridge, blocks);
  for (const lag of LAGS) {
    const Y = targets(bins, lag, aspect), { error } = measure(bins, Y, first(Y), blocks);
    if (error < best.error) best = { error, lag };
  }
  // The best way of comparing two looks.
  const Y = targets(bins, best.lag, aspect);
  let guess = null;
  best.error = Infinity;
  for (const mix of MIXES) {
    const K = blend(parts, mix);
    for (const ridge of RIDGES) {
      const g = checker(K, ridge, blocks)(Y), { error } = measure(bins, Y, g, blocks);
      if (error < best.error) { best = { ...best, error, mix, ridge }; guess = g; }
    }
  }

  // Leave out moments when the eyes were clearly somewhere else, then learn from the rest.
  const miss = bins.map((_, i) => Math.hypot(guess[i][0] - Y[i][0], guess[i][1] - Y[i][1]));
  const usual = [...miss].sort((a, b) => a - b)[miss.length >> 1];
  const keep = miss.flatMap((m, i) => (m <= Math.max(3 * usual, 0.06) ? [i] : []));
  const { weights, centre } = solve(blend(parts, best.mix), keep, best.ridge, Y);
  const { spread } = measure(bins, Y, guess, blocks, new Set(keep));

  return {
    ok: best.error < GOOD_ERROR,
    reason: best.error < GOOD_ERROR ? "" : "could not follow the eyes",
    error: best.error, spread, lag: best.lag, mix: best.mix, ridge: best.ridge,
    bins: bins.length, used: keep.length,
    mean: data.mean, centre, weights,
    E: keep.map((i) => data.E[i]), H: keep.map((i) => data.H[i]), P: keep.map((i) => data.P[i]),
  };
}

/** Where one look is pointing, in screen widths. */
export function look(model, { e, h, p }) {
  const E = scaled(e, model.mean.e, EYE_SCALE), H = scaled(h, model.mean.h, HEAD_SCALE), P = pics(p, model.mean.p);
  const { mix, weights } = model;
  let x = model.centre[0], y = model.centre[1];
  for (let i = 0; i < weights.length; i++) {
    const k = mix.eyes * (1 + dot(E, model.E[i])) ** 2 + mix.head * dot(H, model.H[i]) + mix.pics * dot(P, model.P[i]);
    x += k * weights[i][0];
    y += k * weights[i][1];
  }
  return [Math.min(1.3, Math.max(-0.3, x)), Math.min(1.3, Math.max(-0.3, y))];
}

// ---------- Getting the numbers ready ----------

function average(samples) {
  const groups = new Map();
  for (const s of samples) {
    const key = Math.floor(s.t / BIN_MS);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  const mean = (list, name) => {
    const out = new Float64Array(list[0][name].length);
    for (const s of list) for (let i = 0; i < out.length; i++) out[i] += s[name][i] / list.length;
    return out;
  };
  return [...groups.values()].map((g) => ({
    t: g.reduce((a, s) => a + s.t, 0) / g.length, e: mean(g, "e"), h: mean(g, "h"), p: mean(g, "p"),
  })).sort((a, b) => a.t - b.t);
}

function prepare(bins) {
  const mean = {};
  for (const name of ["e", "h", "p"]) {
    mean[name] = new Float64Array(bins[0][name].length);
    for (const b of bins) for (let i = 0; i < mean[name].length; i++) mean[name][i] += b[name][i] / bins.length;
  }
  return {
    mean,
    E: bins.map((b) => scaled(b.e, mean.e, EYE_SCALE)),
    H: bins.map((b) => scaled(b.h, mean.h, HEAD_SCALE)),
    P: bins.map((b) => pics(b.p, mean.p)),
  };
}

function scaled(v, mean, scale) {
  const out = new Float64Array(v.length), size = Math.sqrt(v.length);
  for (let i = 0; i < v.length; i++) out[i] = (v[i] - mean[i]) / scale[i] / size;
  return out;
}

function pics(v, mean) {
  const out = new Float64Array(v.length), size = Math.sqrt(v.length);
  for (let i = 0; i < v.length; i++) out[i] = (v[i] - mean[i]) / size;
  return out;
}

const targets = (bins, lag, aspect) => bins.map((b) => watchAt(b.t - lag, aspect));

/** Blocks of time. `out` is everything left out of the teaching, `core` is the part that is checked. */
function split(bins) {
  const block = (t) => Math.floor(t / BLOCK_MS);
  return [...new Set(bins.map((b) => block(b.t)))].map((k) => ({
    core: bins.flatMap((b, i) => (block(b.t) === k ? [i] : [])),
    out: bins.flatMap((b, i) => ([0, -GAP_MS, GAP_MS].some((g) => block(b.t + g) === k) ? [i] : [])),
  }));
}

// ---------- The maths ----------

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function gram(A, B, shape = (d) => d) {
  const n = A.length, K = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) K[i * n + j] = K[j * n + i] = shape(dot(A[i], B[j]));
  return K;
}

function blend(parts, mix) {
  const K = new Float64Array(parts.eyes.length);
  for (let i = 0; i < K.length; i++) K[i] = mix.eyes * parts.eyes[i] + mix.head * parts.head[i] + mix.pics * parts.pics[i];
  return K;
}

/** Lower triangle L with L L' = K + ridge, for the chosen rows. */
function cholesky(K, rows, ridge) {
  const N = Math.sqrt(K.length), n = rows.length, L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      const a = i * n, b = j * n;
      let s = K[rows[i] * N + rows[j]] + (i === j ? ridge : 0);
      for (let k = 0; k < j; k++) s -= L[a + k] * L[b + k];
      L[a + j] = i === j ? Math.sqrt(Math.max(s, 1e-9)) : s / L[b + j];
    }
  }
  return L;
}

function backSolve(L, y) {
  const n = y.length, z = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = y[i];
    for (let k = 0; k < i; k++) s -= L[i * n + k] * z[k];
    z[i] = s / L[i * n + i];
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = z[i];
    for (let k = i + 1; k < n; k++) s -= L[k * n + i] * z[k];
    z[i] = s / L[i * n + i];
  }
  return z;
}

function solve(K, rows, ridge, Y) {
  const L = cholesky(K, rows, ridge);
  const centre = [0, 1].map((d) => rows.reduce((a, r) => a + Y[r][d], 0) / rows.length);
  const [x, y] = [0, 1].map((d) => backSolve(L, Float64Array.from(rows, (r) => Y[r][d] - centre[d])));
  return { centre, weights: rows.map((_, i) => [x[i], y[i]]) };
}

/**
 * Predicts every block as if it had been left out of the teaching, without teaching again each time.
 * With G the inverse of (K + ridge), the misses on a left-out block B are G_BB^-1 (G Y)_B.
 */
function checker(K, ridge, blocks) {
  const n = Math.sqrt(K.length), L = cholesky(K, Array.from({ length: n }, (_, i) => i), ridge);
  const I = new Float64Array(n * n); // the inverse of L, so G = I' I
  for (let i = 0; i < n; i++) {
    const row = i * n;
    I[row + i] = 1;
    for (let k = 0; k < i; k++) {
      const f = L[row + k], other = k * n;
      for (let j = 0; j <= k; j++) I[row + j] -= f * I[other + j];
    }
    for (let j = 0; j <= i; j++) I[row + j] /= L[row + i];
  }
  // Only the small square of G that belongs to each block is needed.
  const small = blocks.map(({ out }) => {
    const m = out.length, square = new Float64Array(m * m);
    for (let k = 0; k < n; k++) for (let a = 0; a < m; a++) {
      const f = I[k * n + out[a]];
      if (f) for (let c = 0; c <= a; c++) square[a * m + c] += f * I[k * n + out[c]];
    }
    for (let a = 0; a < m; a++) for (let c = 0; c < a; c++) square[c * m + a] = square[a * m + c];
    return cholesky(square, out.map((_, i) => i), 0);
  });
  return (Y) => {
    const centre = [0, 1].map((d) => Y.reduce((a, y) => a + y[d], 0) / n);
    const guess = Y.map((y) => [...y]);
    for (const d of [0, 1]) {
      const w = backSolve(L, Float64Array.from(Y, (y) => y[d] - centre[d]));
      blocks.forEach(({ out }, b) => {
        const miss = backSolve(small[b], Float64Array.from(out, (i) => w[i]));
        const inCore = new Set(blocks[b].core);
        out.forEach((i, k) => { if (inCore.has(i)) guess[i][d] = Y[i][d] - miss[k]; });
      });
    }
    return guess;
  };
}

/** Average miss, and spread in each direction, over short windows the model was not taught with. */
function measure(bins, Y, guess, blocks, only) {
  const windows = new Map();
  for (const { core } of blocks) for (const c of core) {
    if (only && !only.has(c)) continue;
    const key = Math.floor(bins[c].t / WINDOW_MS);
    windows.set(key, [...(windows.get(key) || []), [0, 1].map((d) => guess[c][d] - Y[c][d])]);
  }
  const misses = [...windows.values()].map((w) => [0, 1].map((d) => w.reduce((a, m) => a + m[d], 0) / w.length));
  const mean = (f) => misses.reduce((a, m) => a + f(m), 0) / misses.length;
  return { error: mean((m) => Math.hypot(...m)), spread: [0, 1].map((d) => Math.sqrt(mean((m) => m[d] ** 2))) };
}
