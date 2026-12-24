// Game six: a staring contest with three monsters. Whoever blinks first loses, and they cheat.
import * as party from "./party.js";
import { sound } from "./sound.js";
import { RIVALS, Referee } from "./stare.js";
import { between, hush, mood, onLook, pause, ready, say, show, steady, unlessStopped } from "./stage.js";

const { C } = party;
const FACES = [{ kind: 0, c: C.pink, eyes: 1 }, { kind: 1, c: C.blue, eyes: 2 }, { kind: 5, c: C.tomato, eyes: 2 }];
const CHEATS = ["wind", "fly", "boo", "yawn"], CHEAT_MS = { wind: 1700, fly: 2600, boo: 700, yawn: 1900 };
let played = 0;

export async function stareTrick() {
  const began = performance.now(), centre = [0.5, show.aspect * 0.5];
  let beaten = 0, longest = 0, why = null;
  mood("centred");
  if (!played++) await say("A staring contest. Blink, and you lose. So do they.", 2200);
  for (const [i, rival] of RIVALS.entries()) {
    mood("centred");
    await say(i ? `Rest your eyes. Next up is ${rival.name}.` : `First up is ${rival.name}.`, i ? 2600 : 1500);
    await ready();
    mood("quiet", "playing");
    const round = await duel(i, rival);
    longest = Math.max(longest, round.seconds);
    if (round.why) { why = round.why; break; }
    beaten++;
    mood("quiet", "centred");
    party.shower(90);
    sound.reveal();
    await say(`${rival.name} blinked!`, 1300);
    hush();
  }

  /** One contest. Returns why you lost, or nothing if the monster blinked first. */
  async function duel(i, { lasts }) {
    const from = performance.now(), gives = lasts * (0.88 + 0.24 * Math.random()), ref = new Referee(from, centre);
    let cheat = null, next = 2600, last = "", why = null, endAt = 0, over;
    const ended = new Promise((r) => { over = r; });
    const off = onLook((l) => {
      if (endAt) return;
      why = ref.see({ ...l, gaze: l.gaze && steady(l.gaze) });
      if (why) { endAt = performance.now(); sound.no(); }
    });
    const stop = party.play((pen, now) => {
      const ms = (endAt || now) - from;
      if (!endAt && ms / 1000 >= gives) { endAt = now; sound.lock(); }
      if (!endAt && ms > next && gives * 1000 - ms > 900) {
        const kind = CHEATS.filter((c) => c !== last)[Math.floor(Math.random() * 3)];
        cheat = { kind, from: now, seed: Math.random() * 6 };
        last = kind;
        next = ms + CHEAT_MS[kind] + 900 + 1300 * Math.random();
        if (kind === "boo") sound.boo(); else if (kind === "wind") sound.wind(); else if (kind === "fly") sound.fly();
      }
      if (cheat && now - cheat.from > CHEAT_MS[cheat.kind]) cheat = null;
      draw(pen, now, ms / 1000, { i, tired: Math.min(1, ms / 1000 / gives), cheat, endAt, why });
      if (endAt && now - endAt > 900) over();
    });
    try {
      await unlessStopped(ended);
    } finally {
      off();
      stop();
    }
    return { why, seconds: (endAt - from) / 1000 };
  }

  function draw(pen, now, seconds, { i, tired, cheat, endAt, why }) {
    const W = innerWidth, H = innerHeight, x = W / 2, y = H * 0.53, r = H * 0.33, at = cheat ? (now - cheat.from) / CHEAT_MS[cheat.kind] : 0;
    const boo = cheat?.kind === "boo" ? Math.sin(Math.PI * Math.min(1, at * 1.15)) : 0, yawn = cheat?.kind === "yawn" ? Math.sin(Math.PI * at) : 0, wind = cheat?.kind === "wind";
    const strain = tired ** 3, shake = strain * r * 0.022, lost = endAt && !why;
    party.monster({
      ...FACES[i], x: x + shake * Math.sin(now / 17), y: y + shake * Math.cos(now / 13), r: r * (1 + 0.38 * boo), look: "you",
      // Its eyelids get heavier until they shut.
      shut: lost ? 1 : why ? 0 : Math.min(0.62, 0.5 * strain + 0.1 * strain * Math.sin(now / 60)), pupil: 0.46 - 0.16 * strain,
      mouth: why ? "grin" : lost ? "sad" : boo > 0.1 || yawn > 0.15 ? "open" : wind ? "o" : tired > 0.6 ? "flat" : "smile", gape: boo > 0.1 ? 1.4 : 0.4 + yawn,
      turn: yawn * 0.05 * Math.sin(now / 300),
    }, now, pen);
    if (tired > 0.55 && !lost) for (const s of [-1, 1]) { // it sweats
      const f = (now / 900 + (s > 0 ? 0.5 : 0)) % 1;
      pen.fillStyle = C.sky; pen.strokeStyle = C.ink; pen.lineWidth = 3; pen.beginPath();
      const a = x + s * r * 0.82, b = y - r * 0.75 + f * r * 1.1, q = r * 0.055; pen.moveTo(a, b - q * 2); pen.bezierCurveTo(a + q * 1.8, b, a + q, b + q * 1.3, a, b + q * 1.3); pen.bezierCurveTo(a - q, b + q * 1.3, a - q * 1.8, b, a, b - q * 2); pen.globalAlpha = 1 - f; pen.fill(); pen.stroke(); pen.globalAlpha = 1;
    }
    if (wind) { // blowing in your eyes
      pen.strokeStyle = "#fff"; pen.lineCap = "round"; pen.lineWidth = H * 0.009;
      for (let k = 0; k < 16; k++) { const f = (at * 2.2 + k * 0.137) % 1, a = k * 2.4 + cheat.seed, d = (v) => [x + Math.cos(a) * v * W * 0.6, y + r * 0.4 + Math.sin(a) * v * H * 0.7]; pen.globalAlpha = 1 - f; pen.beginPath(); pen.moveTo(...d(0.12 + f)); pen.lineTo(...d(0.22 + f * 1.2)); pen.stroke(); }
      pen.globalAlpha = 1;
    }
    if (cheat?.kind === "fly") {
      const a = now / 240 + cheat.seed, fx = x + W * 0.3 * Math.sin(a) * (1 - at * 0.5), fy = y - H * 0.12 + H * 0.22 * Math.sin(a * 1.7);
      for (const s of [-1, 1]) { pen.fillStyle = "#ffffffd0"; pen.beginPath(); pen.ellipse(fx + s * H * 0.018, fy - H * 0.016, H * 0.018, H * 0.011, s * (0.6 + 0.5 * Math.sin(now / 12)), 0, 7); pen.fill(); }
      party.monster({ kind: 0, c: C.ink, eyes: 2, x: fx, y: fy, r: H * 0.02, look: "you", mouth: "none", shut: 0 }, now, pen);
    }
    pen.fillStyle = C.ink; pen.textAlign = "center"; pen.textBaseline = "middle"; pen.font = `900 ${H * 0.085}px "Arial Black", "Segoe UI Black", sans-serif`;
    pen.fillText(seconds.toFixed(1), x, H * 0.075);
    RIVALS.forEach((_, k) => { pen.beginPath(); pen.arc(W * 0.035 + k * H * 0.05, H * 0.06, H * 0.016, 0, 7); pen.lineWidth = 4; pen.strokeStyle = C.ink; pen.fillStyle = k < i ? C.ink : k === i ? C.sun : "transparent"; pen.fill(); pen.stroke(); });
  }

  const right = beaten === RIVALS.length;
  return {
    trick: "stare", right, points: Number(longest.toFixed(1)), unit: "seconds without blinking",
    word: right ? "Champion!" : why === "away" ? "You looked away!" : "You blinked!",
    line: right ? "You stared down all three of them." : beaten ? `You beat ${RIVALS.slice(0, beaten).map((v) => v.name).join(" and ")}, but not ${RIVALS[beaten].name}.` : `${RIVALS[0].name} wins this one.`,
    score: { points: beaten, seconds: longest }, run: { began, beaten }, looks: between(began, performance.now()),
  };
}
