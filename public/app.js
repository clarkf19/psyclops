// The show: learn the eyes from a flying monster, then let them choose a game.
import { blastTrick } from "./blast_trick.js";
import { cardTrick } from "./card_trick.js";
import { creepTrick } from "./creep_trick.js";
import { ladyTrick } from "./lady_trick.js";
import { numberTrick } from "./number_trick.js";
import * as party from "./party.js";
import { SETTLE_MS, WATCH_MS, watchAt } from "./path.js";
import { expectedSpread } from "./reader.js";
import { replay } from "./replay.js";
import { isOn, sound, speak, toggle, wake } from "./sound.js";
import { stareTrick } from "./stare_trick.js";
import { $, SCREEN_CM, Stopped, ask, eyes, guard, hush, lookedAt, looks, middle, mood, onLook, pause, round, say, scene, settle, show, star, steady, stop, unguard, unlessStopped, wait } from "./stage.js";

const TRICKS = [cardTrick, numberTrick, ladyTrick, creepTrick, blastTrick, stareTrick];
const GAMES = ["card", "number", "lady", "creep", "blast", "stare"];
const { C, CUTE } = party;
const FACES = [ // who stands on each tile of the menu
  CUTE.imp, { kind: 0, c: C.blue, eyes: 1, text: "7" }, { kind: 0, c: C.cream, eyes: 2, hat: true },
  CUTE.ghost, CUTE.alien, CUTE.cool,
];

addEventListener("resize", () => stop("size"));
document.addEventListener("visibilitychange", () => document.hidden && stop("away"));
eyes.onfail = (why) => { stop("camera"); $("hint").textContent = `${why} Reload the page to try again.`; };

// ---------- Getting seated ----------

onLook((look) => {
  if (document.body.dataset.scene === "seat") checkSeat();
  if (look.gaze && !look.blink) party.lookAt(...steady(look.gaze).map((v) => v * innerWidth)); // the monsters watch what you watch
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
  await sweep(0);
  party.clearCrowd();
  mood();
  scene("seat");
  sweep(1);
  const progress = setInterval(() => {
    if ($("camera").videoWidth) $("hint").textContent = eyes.loaded < 1 ? `Downloading the eye tracker: ${Math.floor(100 * eyes.loaded)}%` : "Waking up the eye tracker";
  }, 250);
  try {
    await eyes.start($("camera"));
    clearInterval(progress);
    $("hint").textContent = "Looking for you";
  } catch (err) {
    clearInterval(progress);
    $("hint").textContent = err.name === "NotAllowedError" ? "It needs your camera. Allow it in the address bar, then reload the page."
      : err.name === "NotFoundError" ? "It couldn't find a camera." : `Something went wrong: ${err.message}`;
    return new Promise(() => {});
  }
  await new Promise((r) => { $("begin").onclick = r; });
  try { await document.documentElement.requestFullscreen(); } catch { /* it still works in a window */ }
  await wait(700); // let the full-screen change settle
}

// ---------- Learning the eyes ----------

/** Puts the little monster where it should be. Its pupil is the thing to follow. */
function hangWatch(ms) {
  const [x, y] = watchAt(ms, show.aspect).map((v) => v * innerWidth), ahead = watchAt(ms + 60, show.aspect)[0] * innerWidth;
  $("watch").style.transform = `translate(${x}px, ${y}px) rotate(${Math.max(-0.3, Math.min(0.3, (ahead - x) * 0.012))}rad)`;
}

let sitting = 0; // which watch lesson the scores belong to

async function lesson() {
  show.aspect = innerHeight / innerWidth;
  scene("show");
  party.still();
  document.body.dataset.game = "";
  mood("swinging");
  $("cards").replaceChildren();
  hangWatch(0);
  await say("Keep your head still. Follow the little guy with just your eyes.", 4200);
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
  party.burst($("watch"), { n: 90, power: 820 });
  sound.pop(4);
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
  Object.assign(show, { learned, spread: expectedSpread(learned.spread), slide: undefined, moved: [0, 0] });
}

// ---------- Choosing a game ----------

/** Closes (0) or opens (1) the big eyelids between scenes. */
function sweep(where) {
  sound.blink(where);
  return unlessStopped(party.blink(where, where ? 620 : 480));
}

/** A look at the star before the menu, because people sit differently after the lesson and after a game. */
async function centre() {
  scene("show");
  document.body.dataset.game = "";
  mood("quiet");
  hush();
  $("cards").replaceChildren();
  await pause(250);
  const { at } = await star();
  await pause(200); // the last looks are still on their way
  settle(at);
}

/** Returns the number of the game they rest their eyes on or click, or -1 if they want to set up their eyes again. */
async function menu() {
  await sweep(0);
  party.clearCrowd();
  document.body.dataset.game = "";
  scene("menu");
  mood();
  $("cards").replaceChildren();
  const offers = [...document.querySelectorAll(".offer")];
  offers.forEach((o) => o.classList.remove("taken"));
  const crowd = offers.map((o, i) => {
    const b = o.getBoundingClientRect(), r = Math.min(b.height * 0.25, b.width * 0.2);
    return party.bring({ seed: i * 1.1, ...FACES[i], x: b.x + b.width / 2, y: b.y + b.height * 0.37, r, small: r, pops: true, quick: 16 }, { wait: 300 + 70 * i });
  });
  const tell = (i, full) => {
    offers[i].style.setProperty("--look", full);
    crowd[i].to.r = crowd[i].small * (1 + 0.28 * full);
    crowd[i].hops = full > 0.3;
  };
  sweep(1);
  const clicked = new Promise((r) => { offers.forEach((b, i) => { b.onclick = () => r(i); }); $("rewatch").onclick = () => r(-1); });
  const heard = say("Look at the game you want, and keep looking.", 1200);
  let gaze = null, help = 0;
  try {
    const first = await Promise.race([clicked, heard.then(() => null)]);
    if (first === null) {
      mood("lit");
      gaze = lookedAt(offers, tell);
      help = setTimeout(() => say("Keep looking at one, or just click it."), 9000);
    }
    const i = first ?? await unlessStopped(Promise.race([gaze.chosen, clicked]));
    clearTimeout(help);
    sound.chosen();
    if (i >= 0) {
      offers[i].classList.add("taken");
      Object.assign(crowd[i], { mouth: "open", puff: 0.4 });
      party.burst(offers[i], { n: 80, power: 900 });
      await pause(750);
      await sweep(0);
    }
    return i;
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
  if ("points" in result) return ending(result);
  const tally = count(trick, right);
  save(trick, { lesson: show.lesson, moved: show.moved, right, ...run }, result.looks, run.began);
  $("verdict").textContent = verdict;
  $("why").textContent = why;
  $("score").textContent = `${trick === "lady" ? `She has escaped ${tally.right} of ${tally.all} times.` : `Right ${tally.right} of ${tally.all} so far.`} ${note}`;
  hush();
  party.still();
  mood("dark");
  scene("secret");
  const over = replay(result);
  try {
    return (await ask("Another game", "Play again")) === 1;
  } finally {
    over();
  }
}

/** The end of an arcade game: the points, the best so far, and a crowd. */
async function ending({ trick, right, points, unit, word, line, run, looks }) {
  const all = JSON.parse(localStorage.getItem("bests") || "{}"), before = all[trick] ?? 0, record = points > before;
  if (record) localStorage.setItem("bests", JSON.stringify({ ...all, [trick]: points }));
  save(trick, { lesson: show.lesson, moved: show.moved, right, points, ...run }, looks, run.began);
  for (const [id, text] of Object.entries({ word, points, unit, how: line, best: record ? (before ? `New record! It was ${before}.` : "That's your first score.") : `Your best is ${before}.` })) $(id).textContent = text;
  hush();
  party.still();
  mood("dark");
  scene("over");
  party.cheer(right || record);
  if (right || (record && before)) party.shower();
  if (right) sound.reveal(); else sound.no();
  speak(word);
  try {
    return (await ask("Another game", "Play again")) === 1;
  } finally {
    party.still();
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

// ---------- Start ----------

addEventListener("pointermove", (e) => { if (!show.learned) party.lookAt(e.clientX, e.clientY); });

const showSound = () => { $("sound").textContent = isOn() ? "Sound is on" : "Sound is off"; $("sound").setAttribute("aria-pressed", isOn()); };
$("sound").onclick = () => { wake(); toggle(); showSound(); };
addEventListener("keydown", (e) => {
  if (e.key === "v" || e.key === "V") $("dot").classList.toggle("on");
  if (e.key === "m" || e.key === "M") $("sound").click();
});
showSound();
eyes.load(); // while they read the front page
party.poster();
addEventListener("resize", () => document.body.dataset.scene === "poster" && party.poster());
// Only the copy running on your own laptop can save anything. The public page has nowhere to send it.
if (["localhost", "127.0.0.1"].includes(location.hostname)) fetch("api/ready").then((r) => r.ok && r.json()).then((r) => { show.canSave = Boolean(r?.ready); $("keepRow").hidden = !show.canSave; return show.canSave && keepEarlier(); }, () => {});

$("start").onclick = async () => {
  wake();
  await sit();
  for (;;) {
    guard();
    try {
      if (!show.learned) await lesson();
      await centre();
      const i = await menu(), trick = TRICKS[i];
      if (!trick) { show.learned = null; continue; }
      party.still();
      document.body.dataset.game = GAMES[i];
      scene("show");
      sweep(1).catch(() => {}); // the game begins as they open
      while (await explain(await trick())) scene("show");
    } catch (err) {
      if (!(err instanceof Stopped)) throw err;
      unguard();
      party.still();
      speak("");
      $("star").classList.remove("on");
      $("cards").replaceChildren();
      $("choices").replaceChildren();
      if (err.message === "camera") { mood(); return scene("seat"); }
      if (err.message === "size") show.learned = null; // what it learned only fits the old screen
      scene("show");
      mood("centred");
      say(err.message === "size" ? "The screen changed size, so I need to learn your eyes again." : "You left for a moment. Ready to carry on?");
      await ask("Carry on");
      if (err.message === "size") { try { await document.documentElement.requestFullscreen(); } catch { /* fine in a window */ } await wait(700); }
    }
  }
};
