// The spectacle: velvet curtains and thousands of specks of gold dust, drawn by the graphics card.
// It is only decoration. Without WebGL, or for people who prefer less motion, the show goes on without it.
// Nothing here moves while the eyes are being read, so it can't pull them away or slow the camera down.

const page = document.getElementById("magic");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const gl = calm ? null : page.getContext("webgl2", { antialias: false });
const MOST = 14000, PARTS = 8; // x, y, size, red, green, blue, strength, spin (0 for a speck, otherwise a turning heart)
const FREE = 0, SWIRL = 1, HOME = 2;

export const GOLD = [[1, 0.76, 0.3], [1, 0.88, 0.58], [0.86, 0.5, 0.14]];
export const CARD = [[1, 0.76, 0.3], [0.95, 0.27, 0.16], [1, 0.9, 0.72], [0.95, 0.27, 0.16]];
export const ROSE = [[0.93, 0.17, 0.15], [0.76, 0.09, 0.12], [1, 0.42, 0.36]];

// ---------- Shaders ----------

const FULL = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0, 1); }`;

const VELVET = `#version 300 es
precision highp float;
uniform vec2 size;
uniform float open, time;
out vec4 color;

float folds(float along, float down, float side) {
  float a = along * 56.0 + 0.5 * sin(down * 2.1 + time * 0.45 + side * 2.0) + 0.35 * sin(along * 11.0 + side * 4.0);
  return 0.5 + 0.5 * (0.78 * sin(a) + 0.22 * sin(a * 2.0 + 1.3 + down));
}
vec3 cloth(float fold) {
  vec3 c = mix(vec3(0.17, 0.012, 0.022), vec3(0.52, 0.036, 0.045), smoothstep(0.0, 0.8, fold));
  return c + vec3(0.42, 0.10, 0.07) * pow(fold, 7.0);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size;
  float shape = size.x / size.y, side = step(0.5, p.x), in_ = min(p.x, 1.0 - p.x);
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  // The top is pulled first, and the hem trails behind.
  float edge = 0.512 - 0.60 * open + 0.13 * sin(3.14159 * open) * p.y * p.y + 0.003 * sin(p.y * 8.0 + time * 0.7);
  float spot = 0.30 + 1.05 * exp(-2.6 * (pow((p.x - 0.5) * shape / 1.25, 2.0) + pow(p.y - 0.42, 2.0) * 1.7));
  vec4 c = vec4(0);
  if (in_ < edge) {
    float along = in_ * 0.5 / max(edge, 0.03), fold = folds(along, p.y, side);
    vec3 v = cloth(fold);
    float hem = 0.955 + 0.006 * fold;
    if (p.y > hem) v = mix(vec3(0.30, 0.15, 0.03), vec3(0.95, 0.66, 0.24), fold) * (0.72 + 0.28 * sin(in_ * size.x * 1.1));
    else if (p.y > hem - 0.012) v = mix(vec3(0.45, 0.24, 0.05), vec3(1.0, 0.78, 0.36), fold);
    c = vec4((v * spot) * (1.0 + 0.16 * grain), 1.0);
    c.rgb *= 1.0 - 0.55 * smoothstep(0.02, 0.0, edge - in_);
  } else c.a = 0.45 * exp(-(in_ - edge) * 34.0) * (1.0 - open); // its shadow on the stage
  // The short curtain along the top.
  float lift = p.y + 0.3 * open, swag = abs(sin(p.x * 3.14159 * 5.0)), rim = 0.085 + 0.052 * swag;
  if (lift < rim) {
    float fold = 0.5 + 0.5 * sin(lift * 150.0 / (0.6 + swag) + 2.0 * swag);
    vec3 v = cloth(0.25 + 0.6 * fold);
    if (lift > rim - 0.014) v = mix(vec3(0.5, 0.27, 0.06), vec3(1.0, 0.8, 0.4), 0.5 + 0.5 * sin(p.x * size.x * 0.9));
    c = vec4(v * (0.35 + 0.75 * spot) * (1.0 + 0.14 * grain), 1.0);
  } else if (lift < rim + 0.05) { float s = 0.6 * (1.0 - (lift - rim) / 0.05) * (1.0 - open); c = vec4(c.rgb * (1.0 - s), max(c.a, s * c.a)); }
  color = c;
}`;

const PLACE = `#version 300 es
layout(location = 0) in vec3 spot;
layout(location = 1) in vec3 tint;
layout(location = 2) in vec2 how;
uniform vec2 size;
uniform float scale;
out vec3 hue;
out vec2 kind;
void main() {
  gl_Position = vec4(spot.x / size.x * 2.0 - 1.0, 1.0 - spot.y / size.y * 2.0, 0, 1);
  gl_PointSize = spot.z * scale;
  hue = tint;
  kind = how;
}`;

const SPECK = `#version 300 es
precision highp float;
in vec3 hue;
in vec2 kind;
uniform float solid; // on a bright stage dust has to cover what is behind it, and on a dark one it glows
out vec4 color;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float a;
  vec3 c = hue;
  if (kind.y != 0.0) {
    float s = sin(kind.y), k = cos(kind.y);
    p = mat2(k, s, -s, k) * p * vec2(1.25 + 0.9 * abs(sin(kind.y * 1.7)), -1.25);
    p.y += 0.12;
    float h = p.x * p.x + pow(p.y - 0.62 * sqrt(abs(p.x)), 2.0);
    a = smoothstep(0.62, 0.52, h);
    color = vec4(c * (0.75 + 0.35 * p.y), 1.0) * a * kind.x;
    return;
  }
  float r = dot(p, p);
  a = (exp(-r * 22.0) + 0.34 * exp(-r * 4.5) * (1.0 - r)) * step(r, 1.0) * kind.x;
  c = mix(c, vec3(1.0, 0.96, 0.86), exp(-r * 40.0) * (1.0 - solid));
  color = vec4(c * a, a * solid);
}`;

function program(vertex, fragment) {
  const it = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(it, shader);
  }
  gl.linkProgram(it);
  if (!gl.getProgramParameter(it, gl.LINK_STATUS)) throw new Error(it && gl.getProgramInfoLog(it) + gl.getAttachedShaders(it).map((s) => gl.getShaderInfoLog(s)));
  return { it, at: (name) => gl.getUniformLocation(it, name) };
}

let velvet, dust, live = false;
if (gl) {
  velvet = program(FULL, VELVET);
  dust = program(PLACE, SPECK);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, MOST * PARTS * 4, gl.DYNAMIC_DRAW);
  [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([i, n, from]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, PARTS * 4, from); });
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  live = true;
  page.addEventListener("webglcontextlost", () => { live = false; page.hidden = true; });
}

// ---------- The dust ----------

const drawn = new Float32Array(MOST * PARTS);
const x = new Float32Array(MOST), y = new Float32Array(MOST), vx = new Float32Array(MOST), vy = new Float32Array(MOST);
const homeX = new Float32Array(MOST), homeY = new Float32Array(MOST), wide = new Float32Array(MOST), left = new Float32Array(MOST), lasts = new Float32Array(MOST);
const spin = new Float32Array(MOST), turning = new Float32Array(MOST), hue = new Float32Array(MOST * 3), state = new Uint8Array(MOST);
let many = 0, eye = [0, 0], floating = false;

const some = (a, b) => a + (b - a) * Math.random();
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function add(px, py, sx, sy, size, life, tint, how = FREE, heart = false) {
  if (many >= MOST) return -1;
  const i = many++;
  x[i] = px; y[i] = py; vx[i] = sx; vy[i] = sy; wide[i] = size; left[i] = lasts[i] = life; state[i] = how;
  spin[i] = heart ? some(0.1, 6) : 0;
  turning[i] = heart ? some(-3, 3) : 0;
  hue.set(tint, 3 * i);
  return i;
}
function drop(i) { // the last speck takes its place
  const j = --many;
  for (const list of [x, y, vx, vy, homeX, homeY, wide, left, lasts, spin, turning, state]) list[i] = list[j];
  hue.copyWithin(3 * i, 3 * j, 3 * j + 3);
}

function move(dt, now) {
  for (let i = many - 1; i >= 0; i--) {
    if (state[i] === FREE) {
      const heart = spin[i] !== 0, slow = Math.exp(-(heart ? 1.5 : 1.9) * dt);
      vx[i] = vx[i] * slow + (heart ? 90 * Math.sin(now * 2 + i) * dt : 0);
      vy[i] = vy[i] * slow + (heart ? 330 : 260) * dt;
      if ((left[i] -= dt) <= 0 || y[i] > innerHeight + 40) { drop(i); continue; }
    } else if (state[i] === SWIRL) {
      // Round and round the middle, each speck at its own distance.
      const dx = x[i] - eye[0], dy = (y[i] - eye[1]) * 1.7, r = Math.hypot(dx, dy) || 1, far = homeX[i], fast = 420 + 90000 / (far + 90);
      const pull = 5 * (far - r);
      vx[i] += ((-dy / r) * fast + (dx / r) * pull - vx[i]) * 4.5 * dt;
      vy[i] += (((dx / r) * fast + (dy / r) * pull) / 1.7 - vy[i]) * 4.5 * dt;
    } else {
      const wobble = 1.6 * Math.sin(now * 2.3 + i * 1.7);
      vx[i] += ((homeX[i] + wobble - x[i]) * 95 - vx[i] * 14) * dt;
      vy[i] += ((homeY[i] + wobble - y[i]) * 95 - vy[i] * 14) * dt;
    }
    x[i] += vx[i] * dt;
    y[i] += vy[i] * dt;
    if (spin[i]) spin[i] += turning[i] * dt || 1e-4;
  }
  if (floating) while (many < 90) { // motes hanging in the spotlight
    const i = add(some(0.15, 0.85) * innerWidth, some(0.02, 0.8) * innerHeight, 0, 0, some(5, 13), some(4, 9), GOLD[1]);
    vx[i] = some(-60, 60); vy[i] = some(-150, -60);
  }
}

// ---------- Drawing ----------

let open = 1, from = 1, to = 1, began = 0, took = 1, last = 0, running = false;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2);

function start() {
  if (!live || running) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(frame);
}

function frame(now) {
  const dt = Math.min(0.033, Math.max(0, now - last) / 1000), scale = Math.min(1.25, devicePixelRatio), w = Math.round(innerWidth * scale), h = Math.round(innerHeight * scale);
  last = now;
  if (!live) { running = false; return; }
  if (page.width !== w || page.height !== h) { page.width = w; page.height = h; }
  gl.viewport(0, 0, w, h);
  gl.clear(gl.COLOR_BUFFER_BIT);
  open = from + (to - from) * ease(Math.min(1, Math.max(0, now - began) / took));
  if (open < 1) {
    gl.useProgram(velvet.it);
    gl.uniform2f(velvet.at("size"), w, h);
    gl.uniform1f(velvet.at("open"), open);
    gl.uniform1f(velvet.at("time"), now / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  move(dt, now / 1000);
  if (many) {
    for (let i = 0; i < many; i++) {
      const fade = state[i] === FREE ? Math.min(1, (left[i] / lasts[i]) * 2.2) * (floating ? Math.min(1, (lasts[i] - left[i]) * 1.2) * 0.5 : 1) : 1;
      const twinkle = spin[i] ? 1 : 0.72 + 0.28 * Math.sin(now / 90 + i * 2.4);
      drawn.set([x[i], y[i], wide[i], hue[3 * i], hue[3 * i + 1], hue[3 * i + 2], fade * twinkle, spin[i]], i * PARTS);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, drawn, 0, many * PARTS);
    gl.useProgram(dust.it);
    gl.uniform2f(dust.at("size"), innerWidth, innerHeight);
    gl.uniform1f(dust.at("scale"), scale);
    gl.uniform1f(dust.at("solid"), open < 1 || document.body.classList.contains("dark") ? 0 : 1);
    gl.drawArrays(gl.POINTS, 0, many);
  }
  if (many || open < 1 || to < 1) requestAnimationFrame(frame);
  else running = false; // the last picture drawn was empty
}

// ---------- What the show can ask for ----------

/** Opens (1) or closes (0) the curtains. Resolves when they have stopped. */
export function curtain(where, ms = 0) {
  from = ms ? open : where;
  to = where;
  began = performance.now();
  took = Math.max(1, ms);
  floating = false;
  start();
  return new Promise((r) => setTimeout(r, live ? ms : 0));
}

/** Closed curtains with dust drifting in the light, for before the show. */
export function overture() {
  curtain(0);
  floating = true;
}

/** Turns something on the screen to dust. swirl: the dust stays, and circles the middle. */
export function burst(el, { n = 700, tints = GOLD, power = 420, hearts = false, swirl = false, big = 1 } = {}) {
  if (!live) return;
  const box = el.getBoundingClientRect(), mid = [box.x + box.width / 2, box.y + box.height / 2];
  for (let k = 0; k < n; k++) {
    const px = some(box.x, box.x + box.width), py = some(box.y, box.y + box.height), a = Math.atan2(py - mid[1], px - mid[0]) + some(-0.5, 0.5), fast = power * some(0.15, 1.5);
    const size = big * (hearts ? some(13, 30) : some(4, 14)), i = add(px, py, Math.cos(a) * fast, Math.sin(a) * fast - (swirl ? 0 : 0.35 * power), size, some(1.2, hearts ? 4.2 : 2.8), pick(tints), swirl ? SWIRL : FREE, hearts);
    if (i < 0) break;
    if (swirl) homeX[i] = innerHeight * (0.16 + 0.42 * Math.random() ** 0.8);
  }
  start();
}

/** Where the circling dust goes round, in pixels. */
export const around = (px, py) => { eye = [px, py]; };

/** Dust from everywhere, already circling. */
export function gale(n, tints = GOLD) {
  if (!live) return;
  for (let k = 0; k < n; k++) {
    const a = some(0, 7), far = innerWidth * some(0.5, 0.8), i = add(eye[0] + far * Math.cos(a), eye[1] + far * Math.sin(a), 0, 0, some(4, 13), 3, pick(tints), SWIRL);
    if (i < 0) break;
    homeX[i] = innerHeight * (0.12 + 0.45 * Math.random());
  }
  start();
}

/** Circling dust settles into the shape of a letter, centred on a place. share: how much of what is still circling to use. */
export function form(letter, [px, py], tall, { font = "serif", share = 1 } = {}) {
  if (!live) return;
  const S = 220, sheet = new OffscreenCanvas(2 * S, 2 * S), pen = sheet.getContext("2d");
  pen.font = `700 ${S}px ${font}`;
  pen.textAlign = "center";
  pen.fillText(letter, S, 1.35 * S);
  const ink = pen.getImageData(0, 0, 2 * S, 2 * S).data, on = [];
  let top = 2 * S, bottom = 0, near = 2 * S, wideEnd = 0;
  for (let k = 0; k < 4 * S * S; k++) if (ink[4 * k + 3] > 128) {
    const c = k % (2 * S), r = Math.floor(k / (2 * S));
    on.push([c, r]);
    top = Math.min(top, r); bottom = Math.max(bottom, r); near = Math.min(near, c); wideEnd = Math.max(wideEnd, c);
  }
  if (!on.length) return;
  const zoom = tall / (bottom - top), circling = [];
  for (let i = 0; i < many; i++) if (state[i] === SWIRL) circling.push(i);
  for (const i of circling) {
    if (Math.random() > share) continue;
    const [c, r] = pick(on);
    homeX[i] = px + (c + Math.random() - (near + wideEnd) / 2) * zoom;
    homeY[i] = py + (r + Math.random() - (top + bottom) / 2) * zoom;
    state[i] = HOME;
  }
}

/** Everything flies apart from the middle, then falls. */
export function scatter(power = 900) {
  for (let i = 0; i < many; i++) {
    if (state[i] === FREE) continue;
    const a = Math.atan2(y[i] - eye[1], x[i] - eye[0]) + some(-0.4, 0.4), fast = power * some(0.2, 1.6);
    state[i] = FREE;
    vx[i] = Math.cos(a) * fast;
    vy[i] = Math.sin(a) * fast - 0.3 * power;
    left[i] = lasts[i] = some(0.9, 2.6);
  }
}

/** Clears the air at once, and opens the curtains. */
export function still() {
  many = 0;
  floating = false;
  from = to = open = 1;
}

/** Where the middle of a letter's ink is, in pixels, and how tall it is, for a letter alone in a box one line high. */
export function inkOf(el) {
  const box = el.getBoundingClientRect(), style = getComputedStyle(el), pen = new OffscreenCanvas(1, 1).getContext("2d");
  pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  pen.textAlign = "center";
  const m = pen.measureText(el.textContent), line = box.y + (box.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
  return { at: [box.x + box.width / 2 + (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, line + (m.actualBoundingBoxDescent - m.actualBoundingBoxAscent) / 2], tall: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, font: style.fontFamily };
}

/** For the tests: whether anything is moving. */
export const busy = () => running && (many > 0 || open < 1);
