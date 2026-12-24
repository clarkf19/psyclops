// The show: learn the eyes from a swinging watch, then let them choose a trick.
import { cardTrick } from "./card_trick.js";
import * as magic from "./magic.js";
import { ladyTrick } from "./lady_trick.js";
import { numberTrick } from "./number_trick.js";
import { SETTLE_MS, WATCH_MS, watchAt } from "./path.js";
import { expectedSpread } from "./reader.js";
import { replay } from "./replay.js";
import { isOn, sound, speak, toggle, wake } from "./sound.js";
import { $, SCREEN_CM, Stopped, ask, eyes, guard, hush, lookedAt, looks, middle, mood, onLook, pause, round, say, scene, show, stop, unguard, unlessStopped, wait } from "./stage.js";

const TRICKS = [cardTrick, numberTrick, ladyTrick];

addEventListener("resize", () => stop("size"));
document.addEventListener("visibilitychange", () => document.hidden && stop("away"));
eyes.onfail = (why) => { stop("camera"); $("hint").textContent = `${why} Reload the page to try again.`; };

// ---------- Getting seated ----------

onLook((look) => {
  if (document.body.dataset.scene === "seat") checkSeat();
  if (look.gaze) $("dot").style.transform = `translate(${look.gaze[0] * innerWidth}px, ${look.gaze[1] * innerWidth}px)`;
});

function checkSeat() {
  const recent = looks.slice(-12), seen = recent.filter((l) => l.seen);
  const usual = (f) => middle(seen.map(f));
  let hint = "";
  if (recent.length < 12) hint = "Looking for you";
  else if (seen.length < 10) hint = "I can't see your face";
  else if (recent.at(-1).t - recent[0].t > 1500) hint = "The camera is running slowly. Add some light, or plug in the laptop.";
  else if (usual((l) => l.close) < 0.095) hint = "Come a little closer";
  else if (usual((l) => l.close) > 0.24) hint = "Move back a little";
  else if (Math.abs(usual((l) => l.middle[0]) - 0.5) > 0.22) hint = "Sit in the middle";
  else if (usual((l) => l.light) < 25) hint = "It's too dark to see your eyes";
  $("hint").textContent = hint || "I can see you. Hold still.";
  $("begin").disabled = Boolean(hint);
}

async function sit() {
  mood();
  scene("seat");
  sound.curtain();
  magic.curtain(1, 1700);
  try {
    await eyes.start($("camera"));
  } catch (err) {
    $("hint").textContent = err.name === "NotAllowedError" ? "It needs your camera. Allow it in the address bar, then reload the page."
      : err.name === "NotFoundError" ? "It couldn't find a camera." : `Something went wrong: ${err.message}`;
    return new Promise(() => {});
  }
  await new Promise((r) => { $("begin").onclick = r; });
  try { await document.documentElement.requestFullscreen(); } catch { /* it still works in a window */ }
  await wait(700); // let the full-screen change settle
}

// ---------- The watch ----------

function hangWatch(ms) {
  const [x, y] = watchAt(ms, show.aspect).map((v) => v * innerWidth), top = [innerWidth / 2, -0.35 * innerHeight];
  const long = Math.hypot(x - top[0], y - top[1]), lean = Math.atan2(top[0] - x, y - top[1]);
  $("watch").style.transform = `translate(${x}px, ${y}px) rotate(${lean}rad)`;
  $("chain").style.height = `${long - 0.06 * innerHeight}px`;
  $("chain").style.transform = `translate(${top[0]}px, ${top[1]}px) rotate(${lean}rad)`;
}

let sitting = 0; // which watch lesson the scores belong to

async function lesson() {
  show.aspect = innerHeight / innerWidth;
  scene("show");
  magic.still();
  mood("swinging");
  $("cards").replaceChildren();
  hangWatch(0);
  await say("Keep your head still. Follow the red jewel with just your eyes.", 4200);
  hush();
  mood("swinging", "quiet");
  await pause(500);

  const began = performance.now();
  let ticks = 0;
  await unlessStopped(new Promise((resolve) => requestAnimationFrame(function swing() {
    const ms = performance.now() - began;
    if (document.body.dataset.scene !== "show") return; // it was stopped
    hangWatch(ms);
    if (ms > 500 * ticks) sound.tick(ticks++ % 2);
    if (ms < WATCH_MS) requestAnimationFrame(swing); else resolve();
  })));
  await pause(300);
  magic.burst($("watch"), { n: 1100, power: 620 });
  sound.vanish();
  mood("centred");
  const taken = looks.filter((l) => l.t >= began && l.t < began + WATCH_MS);
  const samples = taken.filter((l) => l.seen && !l.blink).map(({ t, e, h, p }) => ({ t: t - began, e, h, p }));
  const [learned] = await Promise.all([unlessStopped(eyes.learn(samples, show.aspect)), say("Now I know your eyes.", 1500)]);
  show.lesson = await save("watch", { screen: [innerWidth, innerHeight, devicePixelRatio], camera: [$("camera").videoWidth, $("camera").videoHeight], learned, settle: SETTLE_MS }, taken, began);
  sitting = Date.now();
  keepScore({ trick: "watch", result: learned.ok ? "right" : "refused", off: SCREEN_CM * learned.error, lag: learned.lag });
  if (!learned.ok) {
    say("I couldn't follow your eyes. Put more light on your face, sit a bit closer, and keep your head still.");
    await ask("Try again");
    return lesson();
  }
  Object.assign(show, { learned, spread: expectedSpread(learned.spread), slide: undefined });
}

// ---------- Choosing a trick ----------

/** Closes (0) or opens (1) the curtains between scenes. */
function sweep(where) {
  sound.curtain();
  return unlessStopped(magic.curtain(where, where ? 950 : 650));
}

/** Returns the trick they rest their eyes on or click, or nothing if they want the watch again. */
async function menu() {
  await sweep(0);
  scene("menu");
  mood();
  sweep(1);
  $("cards").replaceChildren();
  const offers = [...document.querySelectorAll(".offer")], bills = offers.map((o) => o.querySelector(".bill"));
  offers.forEach((o) => o.classList.remove("taken"));
  const clicked = new Promise((r) => { bills.forEach((b, i) => { b.onclick = () => r(i); }); $("rewatch").onclick = () => r(-1); });
  const heard = say("Look at the jewel above the trick you want to see.", 1200);
  let gaze = null, help = 0;
  try {
    const first = await Promise.race([clicked, heard.then(() => null)]);
    if (first === null) {
      mood("lit");
      gaze = lookedAt(offers.map((o) => o.querySelector(".gem")));
      help = setTimeout(() => say("Keep looking at the jewel, or just click the trick you want."), 9000);
    }
    const i = first ?? await unlessStopped(Promise.race([gaze.chosen, clicked]));
    clearTimeout(help);
    sound.chosen();
    offers[i]?.classList.add("taken");
    if (i >= 0) {
      magic.burst(offers[i].querySelector(".gem"), { n: 900, power: 700 });
      await pause(750);
      await sweep(0);
    }
    return TRICKS[i];
  } finally {
    clearTimeout(help);
    gaze?.off();
    hush();
  }
}

// ---------- How it knew ----------

/** Shows the trick again from the inside. Returns true to play the same trick once more. */
async function explain(result) {
  const { trick, right, refused, verdict, why, note, run, score } = result;
  keepScore({ trick, result: refused ? "refused" : right ? "right" : "wrong", ...score });
  if (refused) return true;
  const tally = count(trick, right);
  save(trick, { lesson: show.lesson, right, ...run }, result.looks, run.began);
  $("verdict").textContent = verdict;
  $("why").textContent = why;
  $("score").textContent = `${trick === "lady" ? `She has escaped ${tally.right} of ${tally.all} times.` : `Right ${tally.right} of ${tally.all} so far.`} ${note}`;
  hush();
  magic.still();
  mood("dark");
  scene("secret");
  const over = replay(result);
  try {
    return (await ask("Another trick", "Play again")) === 1;
  } finally {
    over();
  }
}

function count(trick, right) {
  const all = JSON.parse(localStorage.getItem("tallies") || "{}"), tally = all[trick] || { right: 0, all: 0 };
  tally.right += Number(right);
  tally.all++;
  localStorage.setItem("tallies", JSON.stringify({ ...all, [trick]: tally }));
  return tally;
}

// ---------- Keeping the score ----------

/** Every game counts, so the total is honest. It holds how the game went, not the secret, and nothing about the eyes. */
async function keepScore(score) {
  if (!show.canSave) return false;
  try {
    return (await fetch("api/score", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sitting, ...score }) })).ok;
  } catch {
    return false; // the show goes on
  }
}

/** Games from before scores were kept are only counted in this browser, so they are written down once. */
async function keepEarlier() {
  if (localStorage.getItem("scoresKept")) return;
  const all = Object.entries(JSON.parse(localStorage.getItem("tallies") || "{}"));
  localStorage.setItem("scoresKept", "yes");
  for (const [trick, tally] of all) if (!(await keepScore({ trick, result: "earlier", ...tally }))) localStorage.removeItem("scoresKept");
}

// ---------- Saving a whole run, only if asked ----------

const pack = (l, began) => ({
  t: Math.round(l.t - began), blink: l.blink, gaze: l.gaze && round(l.gaze, 4), e: l.seen ? round(l.e) : null, h: l.seen ? round(l.h) : null,
  crop: l.seen ? btoa(String.fromCharCode(...l.crop)) : null,
});

async function save(kind, run, film, began) {
  if (!show.canSave || !$("keep").checked) return "";
  try {
    const res = await fetch(`api/run?kind=${kind}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...run, looks: film.map((l) => pack(l, began)) }) });
    return (await res.json()).saved || "";
  } catch {
    return ""; // the show goes on
  }
}

// ---------- Curtain up ----------

for (let i = 0; i < 12; i++) {
  const tick = document.createElementNS("http://www.w3.org/2000/svg", "line");
  for (const [k, v] of Object.entries({ class: "tick", y1: -38, y2: i % 3 ? -34 : -30, transform: `rotate(${i * 30})` })) tick.setAttribute(k, v);
  $("ticks").append(tick);
}
addEventListener("pointermove", ({ clientX, clientY }) => {
  const box = $("eye").getBoundingClientRect(), x = clientX - box.x - box.width / 2, y = clientY - box.y - box.height / 2, far = Math.hypot(x, y) || 1;
  const reach = Math.min(1, far / 300);
  $("pupil").setAttribute("transform", `translate(${(x / far) * reach * 46} ${(y / far) * reach * 14})`);
});

const showSound = () => { $("sound").textContent = isOn() ? "Sound is on" : "Sound is off"; $("sound").setAttribute("aria-pressed", isOn()); };
$("sound").onclick = () => { wake(); toggle(); showSound(); };
addEventListener("keydown", (e) => {
  if (e.key === "v" || e.key === "V") $("dot").classList.toggle("on");
  if (e.key === "m" || e.key === "M") $("sound").click();
});
showSound();
magic.overture();
fetch("api/ready").then((r) => r.ok && r.json()).then((r) => { show.canSave = Boolean(r?.ready); $("keepRow").hidden = !show.canSave; return show.canSave && keepEarlier(); }, () => {});

$("start").onclick = async () => {
  wake();
  await sit();
  for (;;) {
    guard();
    try {
      if (!show.learned) await lesson();
      const trick = await menu();
      if (!trick) { show.learned = null; continue; }
      scene("show");
      sweep(1).catch(() => {}); // the trick begins as they open
      while (await explain(await trick())) scene("show");
    } catch (err) {
      if (!(err instanceof Stopped)) throw err;
      unguard();
      magic.still();
      speak("");
      $("star").classList.remove("on");
      $("cards").replaceChildren();
      $("choices").replaceChildren();
      $("digits").replaceChildren();
      if (err.message === "camera") { mood(); return scene("seat"); }
      if (err.message === "size") show.learned = null; // what it learned only fits the old screen
      scene("show");
      mood("centred");
      say(err.message === "size" ? "The screen changed size, so I need to see your eyes follow the watch again." : "You left for a moment. Ready to carry on?");
      await ask("Carry on");
      if (err.message === "size") { try { await document.documentElement.requestFullscreen(); } catch { /* fine in a window */ } await wait(700); }
    }
  }
};
