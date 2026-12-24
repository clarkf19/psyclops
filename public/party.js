// Everything that moves and isn't a card: the monsters, the confetti, and the big eyelids that close between scenes.
// One canvas over the page. It is empty and still whenever a trick is reading someone's eyes.

export const C = { tomato: "#ff5a3c", ink: "#1b1330", sun: "#ffe14d", blue: "#2b6bff", pink: "#ffb3d1", mint: "#19c08a", cream: "#fff6e6", sky: "#8fd3ff", grape: "#8f5bff", ghost: "#fbfaff" };
export const ALL = [C.sun, C.blue, C.pink, C.mint, C.cream, C.tomato];
const TAU = 2 * Math.PI;

const canvas = document.getElementById("magic"), g = canvas.getContext("2d");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let actors = [], bits = [], paint = null, running = false, last = 0;
let lids = { now: 1, from: 1, to: 1, began: 0, ms: 1, done: null };
let watching = null; // where everyone's eyes are, in pixels: your eyes, or the mouse before it knows them

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const spring = (t) => (t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(9 * t));
/** The colour behind everything right now, so nobody wears it and disappears. */
const behind = () => (document.body.dataset.scene === "poster" ? C.tomato : getComputedStyle(document.body).getPropertyValue("--game").trim());
const dark = (c) => c === C.ink || c === C.blue;

/** Tells the monsters where to look. */
export const lookAt = (x, y) => { watching = x === undefined ? null : [x, y]; };

// ---------- Drawing a monster ----------

const oval = (x, y, rx, ry, fill, pen = g) => { pen.fillStyle = fill; pen.beginPath(); pen.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, TAU); pen.fill(); };

/**
 * m: { x, y, r, kind, c (colour), eyes, seed, mouth, look, shut, stretch, turn, text, shades, almond, brows, wink }
 * mouth: smile, grin, open, o, sad, flat, smirk, tongue, beam or none. brows: sly or cross. look: a place in pixels, or "you" for straight ahead. shut: 0 to 1.
 */
export function monster(m, now, pen = g) {
  const { x, y, r, kind = 0, c, eyes = 2, seed = 0, mouth = "smile", stretch = 0, turn = 0 } = m, t = now / 1000;
  const line = dark(c) ? "#fff" : C.ink, look = m.look ?? watching;
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  pen.scale(1 - stretch, 1 + stretch);
  pen.fillStyle = pen.strokeStyle = c;
  pen.lineCap = pen.lineJoin = "round";

  // Arms up when they are cheering, then the body.
  if (m.arms) {
    pen.lineWidth = r * 0.17;
    for (const s of [-1, 1]) {
      const wave = Math.sin(9 * t + seed + s) * 0.16;
      pen.beginPath(); pen.moveTo(s * r * 0.75, r * 0.15); pen.quadraticCurveTo(s * r * 1.25, r * 0.1, s * r * (1.28 + wave), -r * 0.75); pen.stroke();
    }
  }
  if (kind === 5) { // horns
    for (const s of [-1, 1]) { pen.beginPath(); pen.moveTo(s * r * 0.35, -r * 0.8); pen.quadraticCurveTo(s * r * 0.85, -r * 0.95, s * r * 0.8, -r * 1.4); pen.quadraticCurveTo(s * r * 1.15, -r * 0.95, s * r * 0.85, -r * 0.4); pen.fill(); }
  }
  pen.beginPath();
  if (kind === 1) pen.roundRect(-r * 0.86, -r, r * 1.72, r * 2, r * 0.44);
  else if (kind === 2) for (let i = 0; i <= 90; i++) { const a = (i / 90) * TAU, q = r * (1 + 0.12 * Math.cos(9 * a + (calm.matches ? 0 : 0.8 * t))); pen.lineTo(q * Math.cos(a), q * Math.sin(a)); }
  else if (kind === 3) { pen.moveTo(-r * 0.95, r); pen.bezierCurveTo(-r * 0.95, -r * 1.6, r * 0.95, -r * 1.6, r * 0.95, r); for (let i = 0; i < 4; i++) { const w = (r * 1.9) / 4, from = r * 0.95 - i * w; pen.quadraticCurveTo(from - w / 2, r * 0.62, from - w, r); } }
  else if (kind === 6) { pen.moveTo(0, r); pen.bezierCurveTo(-r * 0.5, r, -r * 1.12, r * 0.2, -r * 0.98, -r * 0.35); pen.bezierCurveTo(-r * 0.85, -r * 1.2, r * 0.85, -r * 1.2, r * 0.98, -r * 0.35); pen.bezierCurveTo(r * 1.12, r * 0.2, r * 0.5, r, 0, r); }
  else pen.arc(0, 0, r, 0, TAU);
  pen.fill();
  if (r > 5) { // soft light from the top left, so they look round enough to squeeze
    const glow = pen.createRadialGradient(-r * 0.35, -r * 0.5, r * 0.1, 0, 0, r * 1.35), deep = c === C.ghost ? "120 100 200" : "40 10 90";
    glow.addColorStop(0, "rgb(255 255 255 / 0.34)"); glow.addColorStop(0.45, "rgb(255 255 255 / 0)"); glow.addColorStop(1, `rgb(${deep} / 0.3)`);
    pen.fillStyle = glow; pen.fill();
  }
  if (c === C.ghost) { pen.strokeStyle = "#cfc6ee"; pen.lineWidth = Math.max(1, r * 0.045); pen.stroke(); }
  pen.fillStyle = pen.strokeStyle = c;
  if (kind === 4) { pen.lineWidth = r * 0.1; pen.beginPath(); pen.moveTo(0, -r * 0.9); pen.quadraticCurveTo(r * 0.1, -r * 1.3, Math.sin(3 * t + seed) * r * 0.2, -r * 1.45); pen.stroke(); oval(Math.sin(3 * t + seed) * r * 0.2, -r * 1.5, r * 0.15, r * 0.15, c, pen); }

  if (m.hat) { // a crown
    pen.fillStyle = C.sun; pen.beginPath(); pen.moveTo(-r * 0.5, -r * 0.82);
    for (const [cx, cy] of [[-0.62, -1.5], [-0.27, -1.18], [0, -1.62], [0.27, -1.18], [0.62, -1.5], [0.5, -0.82]]) pen.lineTo(r * cx, r * cy);
    pen.closePath(); pen.strokeStyle = C.ink; pen.lineWidth = r * 0.07; pen.stroke(); pen.fill();
  }

  // Eyes. They never quite all blink together.
  const big = r * [0, 0.5, 0.37, 0.27][eyes], up = m.text !== undefined ? -r * 0.5 : -r * 0.16, size = m.text !== undefined ? big * 0.62 : big;
  const lid = m.shut ?? (calm.matches || (t + seed * 1.7) % 4.3 > 0.14 ? 0 : 1);
  if (m.shades) { shades(pen, r, t + seed); }
  else if (m.almond) almonds(pen, m, r, lid, look);
  else for (let i = 0; i < eyes; i++) {
    const ex = (i - (eyes - 1) / 2) * size * 2.1, ey = up, blink = m.wink && i === eyes - 1 && !m.angry ? 1 : lid;
    if (blink >= 0.95) { pen.strokeStyle = line; pen.lineWidth = Math.max(1.5, r * 0.055); pen.beginPath(); pen.moveTo(ex - size * 0.8, ey); pen.quadraticCurveTo(ex, ey + size * 0.35, ex + size * 0.8, ey); pen.stroke(); continue; }
    oval(ex, ey, size, size, "#fff", pen);
    if (c === C.cream || c === "#fff") { pen.strokeStyle = C.ink; pen.lineWidth = Math.max(1.5, r * 0.045); pen.stroke(); }
    let px = 0, py = 0;
    if (look && look !== "you") { const dx = look[0] - x - ex, dy = look[1] - y - ey, d = Math.hypot(dx, dy) || 1, f = Math.min(1, d / (r * 1.6)) * size * 0.47; px = (dx / d) * f; py = (dy / d) * f; }
    const p = size * (m.pupil ?? 0.56);
    oval(ex + px, ey + py, p, p, C.ink, pen);
    oval(ex + px - p * 0.32, ey + py - p * 0.36, p * 0.26, p * 0.26, "#fff", pen);
    if (blink > 0 || m.angry) { // a lid coming down, or a scowl
      pen.save(); pen.beginPath(); pen.arc(ex, ey, size * 1.04, 0, TAU); pen.clip(); pen.fillStyle = c;
      if (m.angry) { const s = eyes === 1 ? 0 : Math.sign(ex); pen.beginPath(); pen.moveTo(ex - size * 1.2, ey - size * 1.2); pen.lineTo(ex + size * 1.2, ey - size * 1.2); pen.lineTo(ex + size * 1.2, ey - size * (s > 0 ? 0.95 : 0.2)); if (!s) pen.lineTo(ex, ey - size * 0.35); pen.lineTo(ex - size * 1.2, ey - size * (s < 0 ? 0.95 : 0.2)); pen.fill(); }
      if (blink > 0) pen.fillRect(ex - size * 1.2, ey - size * 1.2, size * 2.4, size * 2.3 * blink);
      pen.restore();
      if (blink > 0) { pen.strokeStyle = line; pen.lineWidth = Math.max(1.5, r * 0.04); const h = ey - size * 1.2 + size * 2.3 * blink, w = Math.sqrt(Math.max(0, size * size - (h - ey) ** 2)); pen.beginPath(); pen.moveTo(ex - w, h); pen.lineTo(ex + w, h); pen.stroke(); }
    }
  }

  if (m.brows && m.text === undefined && !m.angry) { // sly ones point up at the ends, cross ones point down in the middle
    pen.strokeStyle = C.ink; pen.lineWidth = r * 0.085;
    for (const s of [-1, 1]) { pen.beginPath(); pen.moveTo(s * r * 0.14, -r * 0.5); pen.quadraticCurveTo(s * r * 0.45, -r * (m.brows === "sly" ? 0.62 : 0.6), s * r * 0.72, -r * (m.brows === "sly" ? 0.86 : 0.72)); pen.stroke(); }
  }
  if (m.text === undefined && eyes > 1 && !m.angry && !dark(c)) for (const s of [-1, 1]) oval(s * r * 0.64, r * 0.3, r * 0.15, r * 0.09, c === C.tomato || c === C.pink ? "rgb(220 30 90 / 0.28)" : c === C.mint ? "rgb(255 150 150 / 0.65)" : "rgb(255 80 130 / 0.4)", pen); // blushing

  // Mouth
  const my = m.text !== undefined ? -r * 0.12 : r * 0.4;
  pen.strokeStyle = line;
  pen.lineWidth = Math.max(1.5, r * 0.065);
  pen.beginPath();
  if (mouth === "smile" && m.text === undefined) { pen.arc(0, my - r * 0.06, r * 0.21, 0.14 * Math.PI, 0.86 * Math.PI); pen.stroke(); }
  if (mouth === "beam") { pen.lineWidth *= 1.25; pen.moveTo(-r * 0.42, my - r * 0.02); pen.quadraticCurveTo(0, my + r * 0.52, r * 0.42, my - r * 0.02); pen.stroke(); }
  if (mouth === "smirk") { pen.moveTo(-r * 0.26, my + r * 0.04); pen.quadraticCurveTo(r * 0.08, my + r * 0.3, r * 0.36, my - r * 0.06); pen.stroke(); }
  if (mouth === "tongue") {
    pen.fillStyle = C.ink; pen.moveTo(-r * 0.3, my - r * 0.04); pen.quadraticCurveTo(0, my + r * 0.04, r * 0.3, my - r * 0.04); pen.bezierCurveTo(r * 0.28, my + r * 0.34, -r * 0.28, my + r * 0.34, -r * 0.3, my - r * 0.04); pen.fill();
    pen.fillStyle = "#ff6f91"; pen.beginPath(); pen.roundRect(-r * 0.03, my + r * 0.08, r * 0.25, r * 0.33, r * 0.12); pen.fill();
  }
  if (mouth === "sad") { pen.arc(0, my + r * 0.24, r * 0.21, 1.16 * Math.PI, 1.84 * Math.PI); pen.stroke(); }
  if (mouth === "flat") { pen.moveTo(-r * 0.2, my + r * 0.06); pen.lineTo(r * 0.2, my + r * 0.06); pen.stroke(); }
  if (mouth === "o") { pen.ellipse(r * 0.05, my + r * 0.08, r * 0.09, r * 0.11, 0, 0, TAU); pen.stroke(); }
  if (mouth === "grin" || mouth === "open") {
    const w = r * (mouth === "open" ? 0.62 : 0.5), h = r * (mouth === "open" ? 0.62 * (m.gape ?? 1) : 0.3), top = my - r * 0.08;
    pen.fillStyle = dark(c) ? "#0b0716" : C.ink;
    pen.moveTo(-w, top); pen.quadraticCurveTo(0, top + r * 0.06, w, top); pen.bezierCurveTo(w, top + h * 1.3, -w, top + h * 1.3, -w, top); pen.fill();
    pen.save(); pen.clip();
    pen.fillStyle = C.tomato; pen.beginPath(); pen.ellipse(0, top + h * 1.15, w * 0.55, h * 0.45, 0, 0, TAU); if (c !== C.tomato) pen.fill();
    pen.fillStyle = "#fff"; pen.beginPath();
    for (let i = 0; i < 5; i++) { const a = -w + (i * 2 * w) / 5; pen.moveTo(a, top - r * 0.05); pen.lineTo(a + (2 * w) / 5, top - r * 0.05); pen.lineTo(a + w / 5, top + h * 0.42); }
    pen.fill(); pen.restore();
  }
  if (m.text !== undefined) { // a white belly with something written on it
    pen.fillStyle = "#fff"; pen.beginPath(); pen.roundRect(-r * 0.56, r * 0.02, r * 1.12, r * 0.86, r * 0.24); pen.fill();
    pen.fillStyle = C.ink; pen.font = `900 ${r * 0.82}px "Arial Black", "Segoe UI Black", sans-serif`; pen.textAlign = "center"; pen.textBaseline = "alphabetic"; pen.fillText(m.text, 0, r * 0.75);
  }
  pen.restore();
}

/** Sunglasses, with light sliding over them now and then. */
function shades(pen, r, t) {
  pen.fillStyle = pen.strokeStyle = C.ink; pen.lineWidth = r * 0.12;
  pen.beginPath(); pen.moveTo(-r * 0.97, -r * 0.3); pen.lineTo(r * 0.97, -r * 0.3); pen.stroke();
  pen.beginPath();
  for (const s of [-1, 1]) { pen.moveTo(s * r * 0.07, -r * 0.34); pen.lineTo(s * r * 0.82, -r * 0.34); pen.bezierCurveTo(s * r * 0.86, r * 0.2, s * r * 0.2, r * 0.26, s * r * 0.07, -r * 0.34); }
  pen.fill();
  pen.save(); pen.clip();
  pen.strokeStyle = "rgb(255 255 255 / 0.5)"; pen.lineWidth = r * 0.09;
  const slide = calm.matches ? 0 : Math.max(0, (t % 3.4) - 2.7) * r * 1.1;
  for (const s of [-1, 1]) for (const d of [0, 0.17]) { pen.beginPath(); pen.moveTo(s * r * 0.45 + r * (d - 0.12) + slide, -r * 0.4); pen.lineTo(s * r * 0.45 + r * (d - 0.36) + slide, r * 0.2); pen.stroke(); }
  pen.restore();
}

/** Big dark alien eyes. The light in them follows what they look at. */
function almonds(pen, m, r, shut, look) {
  for (const s of [-1, 1]) {
    pen.save(); pen.translate(s * r * 0.42, -r * 0.1); pen.rotate(s * -0.5);
    if (shut >= 0.95) { pen.strokeStyle = C.ink; pen.lineWidth = r * 0.06; pen.beginPath(); pen.moveTo(-r * 0.3, 0); pen.quadraticCurveTo(0, r * 0.14, r * 0.3, 0); pen.stroke(); pen.restore(); continue; }
    oval(0, 0, r * 0.36, r * 0.25 * (m.angry ? 0.75 : 1) * (1 - shut), C.ink, pen);
    pen.rotate(s * 0.5);
    let dx = -0.08, dy = -0.09;
    if (look && look !== "you") { const a = look[0] - m.x - s * r * 0.42, b = look[1] - m.y, d = Math.hypot(a, b) || 1; dx = (0.14 * a) / d; dy = (0.1 * b) / d; }
    if (shut < 0.4) { oval(dx * r, dy * r, r * 0.085, r * 0.085, "#fff", pen); oval(-dx * r * 0.7, -dy * r * 0.8, r * 0.04, r * 0.04, "rgb(255 255 255 / 0.75)", pen); }
    pen.restore();
  }
}

/** The five everyone knows. */
export const CUTE = {
  imp: { kind: 5, c: C.grape, eyes: 2, brows: "sly", mouth: "beam", pupil: 0.62 },
  cool: { kind: 0, c: C.sun, eyes: 2, shades: true, mouth: "smirk" },
  ghost: { kind: 3, c: C.ghost, eyes: 2, wink: true, mouth: "tongue", pupil: 0.66 },
  alien: { kind: 6, c: C.mint, eyes: 2, almond: true, mouth: "smile" },
  grump: { kind: 5, c: C.grape, eyes: 2, brows: "cross", mouth: "sad", pupil: 0.62 },
};
const FAMOUS = Object.values(CUTE);

/** A monster nobody has seen before, but the same one for the same number. */
export const someone = (n) => (n % 2 ? { ...FAMOUS[((n - 1) / 2) % 5], seed: (n * 2.399) % 6 } : { kind: [0, 1, 2, 4, 3, 5][n % 6], c: ALL[(n * 5 + (n / 6 | 0)) % 6], eyes: 1 + ((n * 7) % 3), seed: (n * 2.399) % 6 });

/** The same, but in a colour that shows up. */
function seen(n) {
  const who = someone(n);
  return who.c === behind() ? { ...who, c: who.shades || who.almond ? C.pink : C.ink } : who;
}

// ---------- The one loop ----------

function size() {
  const d = Math.min(2, devicePixelRatio || 1), w = Math.round(innerWidth * d), h = Math.round(innerHeight * d);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  g.setTransform(d, 0, 0, d, 0, 0);
}
function wake() {
  if (running) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(frame);
}

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  size();
  g.clearRect(0, 0, innerWidth, innerHeight);
  paint?.(g, now, dt);
  for (const a of actors) act(a, now, dt);
  actors = actors.filter((a) => !a.gone);
  throwBits(dt);
  closeLids(now);
  if (paint || actors.length || bits.length || lids.now < 1 || lids.done) requestAnimationFrame(frame);
  else { running = false; g.clearRect(0, 0, innerWidth, innerHeight); }
}

function act(a, now, dt) {
  const age = (now - a.born) / 1000;
  if (age < 0) return;
  const still = calm.matches, k = still ? 1 : 1 - Math.exp(-dt * (a.quick ?? 11));
  for (const v of ["x", "y", "r"]) a[v] += (a.to[v] - a[v]) * k;
  a.puff = (a.puff ?? 0) * Math.exp(-7 * dt);
  if (a.leaving && Math.abs(a.to.y - a.y) < 4) a.gone = true;
  const bob = still ? 0 : a.hops ? -Math.abs(Math.sin(now / 170 + a.seed)) * a.r * 0.4 : Math.sin(now / 420 + a.seed) * a.r * 0.045;
  monster({ ...a, y: a.y + bob, r: Math.max(0.1, a.r * (still || !a.pops ? 1 : spring(age * 1.5)) * (1 + a.puff)), arms: a.hops, stretch: still ? 0 : (a.hops ? 0.05 * Math.cos(now / 85 + 2 * a.seed) : 0.015 * Math.sin(now / 300 + a.seed)) }, now);
}

/** Brings on a monster. Change `to` to move it, and set `leaving` once it is on its way out. */
export function bring(who, { wait = 0 } = {}) {
  const a = { seed: 0, ...who, born: performance.now() + wait };
  a.to = { x: a.x, y: a.y, r: a.r, ...who.to };
  actors.push(a);
  wake();
  return a;
}
export const clearCrowd = () => { actors = []; };

/** The crowd on the front page: packed together at the side, or along the bottom of a narrow window. */
export function poster() {
  actors = [];
  const narrow = innerWidth < innerHeight * 1.15, r0 = Math.min(innerHeight * 0.115, innerWidth * 0.09), w = r0 * 2.12, h = r0 * 1.95;
  let n = 0;
  for (let y = innerHeight - r0 * 0.3, row = 0; y > (narrow ? innerHeight * 0.74 : r0 * 0.5); y -= h, row++)
    for (let x = innerWidth - r0 * (row % 2 ? 0.2 : 1.1); x > (narrow ? -r0 : innerWidth * (0.545 + 0.03 * Math.sin(row * 2.1))); x -= w, n++)
      bring({ ...seen(n + row), x, y, r: r0 * (0.86 + 0.2 * ((n * 0.618) % 1)), pops: true }, { wait: 250 + 34 * ((n * 7) % 23) });
  actors.sort((a, b) => a.y - b.y);
}

/** A row of monsters jumps up from below, happy or sad. */
export function cheer(happy = true, many = 9) {
  const r = Math.min(innerHeight * 0.085, innerWidth / many / 2.1);
  for (let i = 0; i < many; i++) {
    const x = ((i + 0.5) / many) * innerWidth, middle = Math.abs(x - innerWidth / 2) < innerWidth * 0.24;
    if (middle) continue; // the words and buttons go there
    const who = seen(i + 3);
    bring({ ...who, x, y: innerHeight + 2 * r, r, mouth: !happy ? "sad" : who.mouth && who.mouth !== "sad" ? who.mouth : "grin", hops: happy, to: { y: innerHeight - r * (happy ? 0.9 : 0.5) } }, { wait: 60 * i });
  }
}

// ---------- Your own drawing, for the games ----------

/** Calls f(pen, now, seconds since last time) for every frame, until it is told to stop. */
export function play(f) {
  paint = f;
  wake();
  return () => { if (paint === f) paint = null; };
}

// ---------- Confetti ----------

/** Flat shapes fly out of something on the screen, or of a place [x, y]. */
export function burst(from, { n = 60, tints = ALL, power = 620, size = 11, hearts = false } = {}) {
  if (calm.matches) return;
  tints = tints.filter((c) => c !== behind());
  let x, y, w = 0, h = 0;
  if (Array.isArray(from)) [x, y] = from;
  else { const b = from.getBoundingClientRect(); x = b.x + b.width / 2; y = b.y + b.height / 2; w = b.width; h = b.height; }
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, v = power * (0.25 + 0.75 * Math.random());
    bits.push({ x: x + (Math.random() - 0.5) * w, y: y + (Math.random() - 0.5) * h, vx: v * Math.cos(a), vy: v * Math.sin(a) - power * 0.35, turn: a, spin: 9 * (Math.random() - 0.5), s: size * (0.6 + 0.9 * Math.random()), c: tints[i % tints.length], k: hearts ? 4 : i % 4, life: 1.1 + 0.8 * Math.random() });
  }
  if (bits.length > 900) bits = bits.slice(-900);
  wake();
}
/** Confetti from the top of the screen. */
export function shower(n = 160) {
  if (calm.matches) return;
  const tints = [...ALL, "#ffffff"].filter((c) => c !== behind());
  for (let i = 0; i < n; i++) bits.push({ x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.7, vx: 60 * (Math.random() - 0.5), vy: 160 + 200 * Math.random(), turn: 6 * Math.random(), spin: 7 * (Math.random() - 0.5), s: 9 + 9 * Math.random(), c: tints[i % tints.length], k: i % 4, life: 4, light: true });
  wake();
}
function throwBits(dt) {
  for (const b of bits) {
    b.life -= dt;
    b.vy += (b.light ? 90 : 1300) * dt;
    b.vx *= 1 - 1.4 * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.turn += b.spin * dt;
    const s = b.s * clamp(b.life * 3);
    g.save(); g.translate(b.x, b.y); g.rotate(b.turn); g.fillStyle = g.strokeStyle = b.c; g.beginPath();
    if (b.k === 0) g.arc(0, 0, s * 0.6, 0, TAU);
    if (b.k === 1) g.rect(-s * 0.6, -s * 0.6, s * 1.2, s * 1.2);
    if (b.k === 2) { g.moveTo(0, -s * 0.8); g.lineTo(s * 0.75, s * 0.6); g.lineTo(-s * 0.75, s * 0.6); }
    if (b.k === 4) { g.moveTo(0, s); g.bezierCurveTo(-s * 1.7, -s * 0.2, -s * 0.8, -s * 1.3, 0, -s * 0.4); g.bezierCurveTo(s * 0.8, -s * 1.3, s * 1.7, -s * 0.2, 0, s); }
    if (b.k === 3) { g.lineWidth = s * 0.38; g.arc(0, 0, s * 0.62, 0, Math.PI); g.stroke(); } else g.fill();
    g.restore();
  }
  bits = bits.filter((b) => b.life > 0 && b.y < innerHeight + 40);
}

// ---------- The big eyelids ----------

/** Closes (0) or opens (1) the eyelids over the whole screen. Resolves when they have stopped. */
export function blink(open, ms = 520) {
  lids.done?.();
  if (calm.matches) ms = 1;
  return new Promise((done) => { lids = { now: lids.now, from: lids.now, to: open, began: performance.now(), ms, done }; wake(); });
}
function closeLids(now) {
  if (lids.done) {
    const t = clamp((now - lids.began) / lids.ms);
    lids.now = lids.from + (lids.to - lids.from) * t;
    if (t === 1) { const { done } = lids; lids.done = null; done(); }
  }
  if (lids.now >= 1) return;
  const w = innerWidth, h = innerHeight;
  [C.sun, C.pink, C.blue, C.ink].forEach((c, i) => { // each one follows the last a little later
    const o = ease(clamp(lids.now * 1.45 + (i - 3) * 0.15)), k = o * 2.6 * h;
    g.fillStyle = c;
    g.beginPath();
    g.rect(0, 0, w, h);
    if (o > 0) { g.moveTo(-0.25 * w, h / 2); g.quadraticCurveTo(w / 2, h / 2 - k, 1.25 * w, h / 2); g.quadraticCurveTo(w / 2, h / 2 + k, -0.25 * w, h / 2); }
    g.fill("evenodd");
  });
}

/** Clears everything at once. */
export function still() {
  actors = [];
  bits = [];
  paint = null;
  if (lids.done) { const { done } = lids; lids.done = null; done(); }
  lids.now = 1;
}

/** For the tests: whether anything is moving. */
export const busy = () => Boolean(paint || actors.length || bits.length || lids.now < 1);
