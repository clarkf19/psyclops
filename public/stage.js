// What every trick shares: the table, the words, the buttons, and what the eyes did lately.
import { Eyes } from "./eyes.js";
import * as party from "./party.js";
import { MOMENT_MS, Reader, recentre, slideOf } from "./reader.js";
import { sound, speak } from "./sound.js";

export const $ = (id) => document.getElementById(id);
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
export const round = (list, n = 5) => Array.from(list, (v) => Number(v.toFixed(n)));
export const SCREEN_CM = 34.5; // width of a 16-inch laptop screen, only used to describe distances

/**
 * What it knows about this person on this screen. slide: how far the readings have moved since the lesson.
 * moved: how far every reading is moved back, because they sit differently now.
 * targets: what there is to look at in an arcade game, for the tests, as [x, y, how urgent] in pixels.
 */
export const show = { aspect: 0.625, learned: null, spread: null, slide: undefined, moved: [0, 0], lesson: "", canSave: false, targets: () => [] };

// ---------- The eyes ----------

export const eyes = new Eyes();
export let looks = []; // everything seen in the last minute
const listeners = new Set();

eyes.onlook = (look) => {
  if (look.gaze) { look.raw = look.gaze; look.gaze = look.raw.map((v, d) => v - show.moved[d]); }
  looks.push(look);
  if (looks.length > 2400) looks = looks.slice(-1800);
  for (const f of listeners) f(look);
};
export function onLook(f) {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** Where they are looking, allowing for how far the readings have slid. */
export function steady([x, y]) {
  const [dx, dy] = slideOf(show.slide);
  return [x - dx, y - dy];
}

/** Looks averaged into short moments, leaving out blinks: [x, y, when it ended]. */
export function moments(from, to) {
  const out = [];
  for (let t = from; t < to; t += MOMENT_MS) {
    const now = looks.filter((l) => l.gaze && !l.blink && l.t >= t && l.t < t + MOMENT_MS);
    if (now.length) out.push([middle(now.map((l) => l.gaze[0])), middle(now.map((l) => l.gaze[1])), t + MOMENT_MS]);
  }
  return out;
}

export const between = (from, to) => looks.filter((l) => l.t >= from && l.t < to);

// ---------- Stopping early ----------

export class Stopped extends Error {}
let stopNow = () => {}, stopped = new Promise(() => {});

/** From here on, a change of screen, camera or tab ends the current part of the show. */
export function guard() {
  stopped = new Promise((_, reject) => { stopNow = (why) => reject(new Stopped(why)); });
  stopped.catch(() => {});
}
export function unguard() {
  stopNow = () => {};
  stopped = new Promise(() => {});
}
export const stop = (why) => stopNow(why);
export const unlessStopped = (promise) => Promise.race([promise, stopped]);
export const pause = (ms) => unlessStopped(wait(ms));

// ---------- Words and buttons ----------

export const scene = (name) => { document.body.dataset.scene = name; };
export const mood = (...names) => { document.body.className = names.join(" "); };
export const hush = () => { $("line").textContent = ""; };

/** Shows a line and says it aloud. Resolves once it has been said, and has been up for at least this long. */
export function say(text, least = 0) {
  $("line").textContent = text;
  const said = unlessStopped(Promise.all([speak(text), wait(least)]));
  said.catch(() => {}); // not everyone waits for it to finish
  return said;
}

/** Shows buttons and waits for one to be pressed. The first has focus, so Space works too. */
export function ask(...labels) {
  return unlessStopped(new Promise((resolve) => {
    $("choices").replaceChildren(...labels.map((label, i) => {
      const b = document.createElement("button");
      b.textContent = label;
      if (i === 0) b.className = "main";
      b.onclick = () => { $("choices").replaceChildren(); resolve(i); };
      return b;
    }));
    $("choices").firstChild.focus({ focusVisible: false });
  }));
}

/**
 * Resolves with the one they rest their eyes on. The nearest one fills up while they look at it, and the others empty.
 * tell(i, full) is called as they fill.
 */
export function lookedAt(targets, tell, ms = 1400) {
  const full = targets.map(() => 0);
  let last = performance.now(), off;
  const chosen = new Promise((resolve) => {
    off = onLook((l) => {
      const gap = Math.min(100, Math.max(0, l.t - last));
      last = l.t;
      if (!l.gaze || l.blink) return;
      const [x, y] = steady(l.gaze).map((v) => v * innerWidth);
      const far = targets.map((el) => { const b = el.getBoundingClientRect(); return Math.hypot(x - b.x - b.width / 2, y - b.y - b.height / 2) / innerWidth; });
      const nearest = far.indexOf(Math.min(...far));
      targets.forEach((el, i) => {
        full[i] = Math.min(1, Math.max(0, full[i] + (i === nearest && far[i] < 0.2 ? gap : -2 * gap) / ms));
        tell(i, full[i]);
        if (full[i] === 1) resolve(i);
      });
    });
  });
  return { chosen, off() { off(); targets.forEach((el, i) => tell(i, 0)); } };
}

/** They looked at the star from `at` on. If the readings are far off, moves them back, and returns true. */
export function settle(at) {
  const resting = looks.filter((l) => l.raw && !l.blink && l.t >= at + 350 && l.t < at + 850).map((l) => l.raw);
  const moved = recentre(resting, [0.5, show.aspect / 2], show.moved);
  if (moved === show.moved) return false;
  Object.assign(show, { moved, slide: undefined });
  for (const l of looks) if (l.raw && l.t >= at) l.gaze = l.raw.map((v, d) => v - moved[d]);
  return true;
}

/** Before an arcade game: a look at the star shows how far the readings have slid, and then 3, 2, 1. */
export async function ready() {
  mood("quiet");
  hush();
  await pause(350);
  const middleLooks = await star(), centre = [0.5, show.aspect / 2];
  await pause(200); // the last looks are still on their way
  settle(middleLooks.at);
  const reader = new Reader([centre], show.spread, show.aspect, { slide: show.slide });
  reader.sawThemLookAt(centre, middleLooks.looks());
  show.slide = reader.slide;
  mood("quiet", "centred", "huge");
  for (const n of [3, 2, 1]) {
    $("line").textContent = n;
    sound.count(n);
    await pause(620);
  }
  hush();
  sound.count(0);
}

/** Follows their eyes during an arcade game. */
export function follow() {
  let at = null, seenAt = performance.now();
  const me = { shut: false, get eyes() { return performance.now() - seenAt < 600 ? at : null; } };
  me.off = onLook((l) => {
    me.shut = Boolean(l.seen && l.blink);
    if (!l.gaze || l.blink) return;
    const now = steady(l.gaze), jumped = !at || Math.hypot(now[0] - at[0], now[1] - at[1]) > 0.12;
    at = jumped ? now : at.map((v, d) => v + 0.55 * (now[d] - v)); // calm the jitter, but keep up with a jump
    seenAt = performance.now();
  });
  return me;
}

// ---------- Cards ----------

/** faces: [{ short, name, symbol, red }] */
export function makeCards(faces, kind = "") {
  const cards = faces.map((face) => {
    const card = document.createElement("button"), turn = document.createElement("div"), front = document.createElement("div"), back = document.createElement("div");
    card.className = `card ${kind}`;
    card.disabled = true;
    turn.className = "turn";
    back.className = "back";
    turn.append(front, back);
    card.append(turn);
    paint(card, face);
    put(card, [0.5, show.aspect / 2]);
    return card;
  });
  $("cards").replaceChildren(...cards);
  return cards;
}

/** Gives a card its face. */
export function paint(card, { short, symbol, name, red }) {
  const front = card.querySelector(".turn").firstChild, suit = document.createElement("span");
  front.className = red ? "front red" : "front";
  suit.textContent = symbol || "";
  front.replaceChildren(short, suit);
  card.dataset.name = name;
  card.setAttribute("aria-label", name);
}

export function put(card, [x, y], { tilt = 0, size = 1, up } = {}) {
  card.style.transform = `translate(${x * innerWidth}px, ${y * innerWidth}px) rotate(${tilt}deg) scale(${size})`;
  if (up !== undefined) card.classList.toggle("up", up);
}

export const gather = (cards) => cards.forEach((c, i) => put(c, [0.5, show.aspect / 2], { tilt: (i - (cards.length - 1) / 2) * 0.7, up: false }));

/** Deals cards out from the pile and turns them over. layout[card] is the place each one goes to. */
export async function deal(cards, places, layout) {
  sound.deal();
  cards.forEach((c, i) => { c.style.opacity = 1; put(c, places[layout[i]]); });
  await pause(480);
  sound.turn();
  cards.forEach((c) => c.classList.add("up"));
  await pause(200);
}

/** Lays the cards out a little smaller and higher, to leave room for the words. */
export const layOut = (cards, places, up = true) =>
  cards.forEach((c, i) => put(c, [places[i][0] * 0.8 + 0.1, places[i][1] * 0.82 - show.aspect * 0.005], { size: 0.84, up }));

/** Waits for a click on one of the cards. */
export function clickCard(cards, wrong = -1) {
  cards.forEach((c, i) => { c.disabled = i === wrong; });
  return unlessStopped(new Promise((resolve) => cards.forEach((c, i) => { c.onclick = () => resolve(i); })))
    .finally(() => cards.forEach((c) => { c.disabled = true; c.onclick = null; }));
}

/** Everyone looks at the star, so it shows how far the readings have slid. Returns a way to read them a little later. */
export async function star() {
  party.still(); // nothing may pull their eyes away while it is reading them
  const at = performance.now();
  sound.star();
  $("star").classList.add("on");
  await pause(850);
  $("star").classList.remove("on");
  return { at, looks: () => moments(at + 350, at + 850) };
}
