// Game five: things fly at you, and you blast them by looking at them.
import { Blaster, LAST_MS, LIVES } from "./blast.js";
import * as party from "./party.js";
import { sound } from "./sound.js";
import { between, follow, mood, pause, ready, say, show, unlessStopped } from "./stage.js";

const { C, CUTE } = party, COLOURS = [C.mint, C.sun, C.pink, C.mint, C.tomato];
const CREW = [CUTE.alien, { kind: 2, eyes: 3 }, { kind: 4, eyes: 1 }, CUTE.alien, { kind: 5, eyes: 2 }];
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let played = 0;

export async function blastTrick() {
  mood("centred", "bright");
  if (!played++) {
    await say("They're coming straight at you. Look at one to blast it.", 2400);
    await say("Let three get through and it's over.", 1700);
  }
  await ready();
  mood("quiet", "playing");

  const game = new Blaster(show.aspect), eyes = follow(), began = performance.now();
  const stars = Array.from({ length: 70 }, () => [Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random()]);
  let beams = [], shake = 0, endAt = 0, over;
  const ended = new Promise((r) => { over = r; });
  show.targets = () => game.foes.map((f) => [f.at[0] * innerWidth, f.at[1] * innerWidth, f.near]);
  const stop = party.play((pen, now, dt) => {
    for (const [what, foe] of game.step(dt * 1000, eyes.eyes)) {
      const at = foe.at.map((v) => v * innerWidth);
      if (what === "pop") {
        beams.push({ at, born: now, c: colour(foe) });
        party.burst(at, { n: 34, power: 640 + 300 * foe.near, tints: [colour(foe), "#fff", C.sun] });
        sound.pop(game.hits);
      } else {
        shake = 1;
        party.burst(at, { n: 60, power: 1200, tints: [C.tomato, "#fff"], size: 16 });
        sound.ouch();
      }
    }
    if (game.over) { endAt ||= now; if (now - endAt > 700) over(); }
    shake *= Math.exp(-6 * dt);
    draw(pen, now, dt);
  });
  try {
    await unlessStopped(ended);
  } finally {
    eyes.off();
    stop();
    show.targets = () => [];
  }

  function draw(pen, now, dt) {
    const W = innerWidth, H = innerHeight;
    pen.save();
    if (shake > 0.02 && !calm.matches) pen.translate(shake * 16 * Math.sin(now / 19), shake * 16 * Math.cos(now / 23));
    pen.lineCap = "round";
    // Two planets a long way off
    pen.fillStyle = "#4a83ff"; pen.beginPath(); pen.arc(W * 0.86, H * 0.86, H * 0.3, 0, 7); pen.fill();
    pen.strokeStyle = "#6b9aff"; pen.lineWidth = H * 0.022; pen.beginPath(); pen.ellipse(W * 0.86, H * 0.86, H * 0.45, H * 0.1, -0.35, 0, 7); pen.stroke();
    pen.fillStyle = "#1d58e6"; pen.beginPath(); pen.arc(W * 0.1, H * 0.3, H * 0.13, 0, 7); pen.fill();
    pen.fillStyle = "#2b6bff"; for (const [x, y, r] of [[0.085, 0.27, 0.026], [0.12, 0.34, 0.036], [0.128, 0.25, 0.015]]) { pen.beginPath(); pen.arc(W * x, H * y, H * r, 0, 7); pen.fill(); }
    for (const s of stars) { // flying forwards
      s[2] -= dt * 0.24;
      if (s[2] <= 0.04) s[2] = 1;
      const at = (z) => [W / 2 + (s[0] * W * 0.35) / z, H / 2 + (s[1] * H * 0.35) / z], a = at(s[2]), b = at(s[2] + 0.025);
      pen.strokeStyle = `rgb(255 255 255 / ${0.55 * (1 - s[2])})`; pen.lineWidth = 1 + 3.5 * (1 - s[2]);
      pen.beginPath(); pen.moveTo(...a); pen.lineTo(...b); pen.stroke();
    }
    for (const f of [...game.foes].sort((a, b) => a.near - b.near)) {
      const r = W * (0.02 + 0.075 * f.near ** 1.6), hot = f.heat, x = f.at[0] * W + hot * 5 * Math.sin(now / 13), y = f.at[1] * W + hot * 5 * Math.cos(now / 11);
      party.monster({ ...CREW[f.id % 5], c: colour(f), seed: f.id, x, y, r: r * (1 + 0.18 * hot), turn: 0.16 * Math.sin(now / 260 + f.id), look: "you", mouth: hot > 0.15 ? "o" : "grin", angry: hot <= 0.15, shut: 0 }, now, pen);
      if (hot > 0.02) {
        pen.strokeStyle = "#fff"; pen.lineWidth = W * 0.0065; pen.beginPath(); pen.arc(x, y, r * 1.55 + W * 0.012, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.min(1, hot)); pen.stroke();
      }
    }
    beams = beams.filter((b) => now - b.born < 170);
    for (const b of beams) { // from both bottom corners, like two eyes
      const left = 1 - (now - b.born) / 170;
      for (const x of [W * 0.18, W * 0.82]) for (const [c, wide] of [[b.c, 26], ["#fff", 10]]) { pen.strokeStyle = c; pen.lineWidth = wide * left; pen.beginPath(); pen.moveTo(x, H * 1.05); pen.lineTo(...b.at); pen.stroke(); }
    }
    pen.restore();

    // Lives, points and time
    for (let i = 0; i < LIVES; i++) heart(pen, W * 0.03 + i * H * 0.062 + H * 0.02, H * 0.052, H * 0.021, i < game.lives);
    pen.fillStyle = "#fff"; pen.textAlign = "right"; pen.textBaseline = "middle"; pen.font = `900 ${H * 0.07}px "Arial Black", "Segoe UI Black", sans-serif`;
    pen.fillText(game.hits, W * 0.97, H * 0.055);
    const wide = W * 0.3, tall = H * 0.018;
    pen.fillStyle = "rgb(255 255 255 / 0.25)"; pen.beginPath(); pen.roundRect((W - wide) / 2, H * 0.045, wide, tall, tall / 2); pen.fill();
    pen.fillStyle = "#fff"; pen.beginPath(); pen.roundRect((W - wide) / 2, H * 0.045, Math.max(tall, wide * (1 - game.t / LAST_MS)), tall, tall / 2); pen.fill();
  }

  const right = game.lives > 0, seconds = game.t / 1000;
  return {
    trick: "blast", right, points: game.hits, unit: "blasted",
    word: right ? "You made it!" : "They got you!",
    line: right ? `You lasted the full minute${game.lives === LIVES ? " without a scratch" : ""}.` : `You lasted ${Math.floor(seconds)} seconds.`,
    score: { points: game.hits, seconds }, run: { began }, looks: between(began, performance.now()),
  };
}

const colour = (f) => COLOURS[(f.id * 3) % 5];

function heart(pen, x, y, s, full) {
  pen.beginPath(); pen.moveTo(x, y + s); pen.bezierCurveTo(x - s * 1.9, y - s * 0.2, x - s * 0.9, y - s * 1.4, x, y - s * 0.4); pen.bezierCurveTo(x + s * 0.9, y - s * 1.4, x + s * 1.9, y - s * 0.2, x, y + s);
  pen.fillStyle = full ? C.tomato : "rgb(255 255 255 / 0.18)"; pen.strokeStyle = full ? "#fff" : "rgb(255 255 255 / 0.4)"; pen.lineWidth = 3; pen.fill(); pen.stroke();
}
