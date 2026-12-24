// Game four: monsters creep up on you, but only the ones you are not looking at.
import { Creepers, WIN_MS, lairs } from "./creep.js";
import * as party from "./party.js";
import { sound } from "./sound.js";
import { between, follow, mood, pause, ready, say, show, unlessStopped } from "./stage.js";

const { C } = party;
const LOOKS = [ // one for each lair
  { kind: 5, c: C.tomato, eyes: 2 }, { kind: 2, c: C.sun, eyes: 3 }, { kind: 0, c: C.ink, eyes: 1 },
  { kind: 3, c: C.pink, eyes: 2 }, { kind: 1, c: C.blue, eyes: 2 }, { kind: 4, c: C.cream, eyes: 1 },
];
let played = 0;

/** A sunny day in the hills. The far monsters come over the ridge, and the near ones up the slope. */
function scenery(pen, now) {
  const W = innerWidth, H = innerHeight;
  pen.fillStyle = C.sun; pen.beginPath(); pen.arc(W * 0.655, H * 0.15, H * 0.075, 0, 7); pen.fill();
  pen.fillStyle = "#fff";
  for (const [x, y, s] of [[0.33, 0.13, 1], [0.93, 0.1, 0.8], [0.06, 0.09, 0.7]]) {
    const cx = (((x + now / 9e5) % 1.2) - 0.1) * W;
    for (const [dx, dy, r] of [[-0.05, 0.008, 0.028], [0, 0, 0.042], [0.052, 0.01, 0.026]]) { pen.beginPath(); pen.arc(cx + dx * s * H * 1.6, (y + dy) * H, r * s * H * 1.25, 0, 7); pen.fill(); }
  }
  const hill = (c, y, tall, waves, shift) => {
    pen.fillStyle = c; pen.beginPath(); pen.moveTo(0, H);
    for (let i = 0; i <= 40; i++) pen.lineTo((i / 40) * W, H * (y - tall * Math.sin((i / 40) * waves * Math.PI + shift)));
    pen.lineTo(W, H); pen.fill();
  };
  hill("#7fd6a2", 0.375, 0.022, 3, 0.4);
  hill("#53c98d", 0.56, 0.03, 2.2, 2.1);
  hill(C.mint, 0.775, 0.026, 2.6, 0.9);
}

export async function creepTrick() {
  mood("centred");
  if (!played++) {
    await say("Monsters creep up on you, but only when you aren't looking at them.", 2600);
    await say(`Look at one and it backs off. Last ${WIN_MS / 1000} seconds, and don't blink.`, 2400);
  }
  await ready();
  mood("quiet", "playing");

  const game = new Creepers(lairs(show.aspect)), eyes = follow(), began = performance.now();
  let caughtAt = 0, step = 0, over;
  const ended = new Promise((r) => { over = r; });
  show.targets = () => game.all.filter((m) => m.here).map((m) => [m.at[0] * innerWidth, m.at[1] * innerWidth, m.near]);
  const stop = party.play((pen, now, dt) => {
    const before = game.caught;
    game.step(dt * 1000, eyes.eyes, eyes.shut);
    if (game.caught && !before) { caughtAt = now; sound.boo(); }
    if (game.won) over();
    if (caughtAt && now - caughtAt > 1500) over();
    if (!caughtAt && game.t > step) { // footsteps, faster as they get closer
      const nearest = Math.max(0, ...game.all.map((m) => (m.watched ? 0 : m.near)));
      sound.step();
      step = game.t + 780 - 560 * nearest;
    }
    draw(pen, now);
  });
  try {
    await unlessStopped(ended);
  } finally {
    eyes.off();
    stop();
    show.targets = () => [];
  }

  function draw(pen, now) {
    scenery(pen, now);
    const W = innerWidth, H = innerHeight, jump = caughtAt ? Math.min(1, (now - caughtAt) / 190) : 0;
    for (const m of game.all.filter((o) => o.here).sort((a, b) => (a === game.caught) - (b === game.caught) || a.near - b.near)) {
      const mine = m === game.caught, moving = !m.watched && !game.caught, lurch = moving ? Math.sin(now / 95 + m.i * 2) : 0;
      let r = W * (0.036 + 0.098 * m.near ** 1.2) * Math.min(1, m.since ? (now - m.since) / 300 : 0), x = m.at[0] * W, y = m.at[1] * W;
      m.since ??= now;
      if (mine) { r += (0.62 * W - r) * jump; x += (W / 2 - x) * jump; y += (H * 0.46 - y) * jump; x += 7 * Math.sin(now / 21); y += 7 * Math.cos(now / 17); }
      else { // its shadow
        pen.fillStyle = "rgb(27 19 48 / 0.16)"; pen.beginPath(); pen.ellipse(x, y + r * 1.12, r * 0.85, r * 0.16, 0, 0, 7); pen.fill();
      }
      party.monster({
        ...LOOKS[m.i], x: x + lurch * r * 0.07, y: y - Math.abs(lurch) * r * 0.1, r: Math.max(1, r), seed: m.i, turn: lurch * 0.09, shut: 0,
        // While you look, it stands still and pretends it was never going anywhere.
        look: m.watched ? [x + (m.i % 2 ? 900 : -900), y - 700] : "you",
        mouth: m.watched ? "o" : mine || m.near > 0.4 ? "open" : "grin", gape: mine ? 1.35 : 1, angry: moving && m.near > 0.25, pupil: mine ? 0.26 : 0.46,
      }, now, pen);
    }
    if (caughtAt) return;
    // How long is left
    const wide = W * 0.3, tall = H * 0.026, x = (W - wide) / 2, y = H * 0.026;
    pen.fillStyle = "#fff"; pen.strokeStyle = C.ink; pen.lineWidth = 4;
    pen.beginPath(); pen.roundRect(x, y, wide, tall, tall / 2); pen.fill();
    pen.save(); pen.clip(); pen.fillStyle = C.ink; pen.fillRect(x, y, wide * (1 - game.t / WIN_MS), tall); pen.restore();
    pen.stroke();
  }

  const seconds = game.t / 1000;
  return {
    trick: "creep", right: game.won, points: Math.floor(seconds), unit: "seconds",
    word: game.won ? "You held them off!" : "Boo!",
    line: game.won ? "All six of them, with nothing but your eyes." : "One of them got you while you were looking somewhere else.",
    score: { seconds, points: Math.floor(seconds) }, run: { began }, looks: between(began, performance.now()),
  };
}
