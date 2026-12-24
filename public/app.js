// The show: follow the watch, pick a card, shuffle, reveal.
import { Eyes } from "./eyes.js";
import { Reader, nextLayout, pickDeck } from "./cards.js";
import { SETTLE_MS, WATCH_MS, spots, watchAt } from "./path.js";

const LOOK_MS = 3000;     // how long the cards stay face up
const MOMENT_MS = 200;
const SURE = 0.97;        // belief needed before it dares to name the card
const FAIR = 0.5;         // less than this after the last shuffle, and it admits it can't tell
const LEAST = 3, MOST = 8; // shuffles
const SCREEN_CM = 34.5;   // width of a 16-inch laptop screen, only used to describe errors

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const round = (list, n = 5) => Array.from(list, (v) => Number(v.toFixed(n)));

const eyes = new Eyes();
let looks = [];           // everything seen in the last minute
let aspect = 0.625, places = spots(aspect);
let learned = null, reader = null, lessonName = "";
let canSave = false;

// ---------- Stopping early ----------

class Stopped extends Error {}
let stopNow = () => {}, stopped = new Promise(() => {});

/** From here on, a change of screen, camera or tab ends the current part of the show. */
function guard() {
  stopped = new Promise((_, reject) => { stopNow = (why) => reject(new Stopped(why)); });
  stopped.catch(() => {});
}
const pause = (ms) => Promise.race([wait(ms), stopped]);

addEventListener("resize", () => stopNow("size"));
document.addEventListener("visibilitychange", () => document.hidden && stopNow("away"));
eyes.onfail = (why) => { stopNow("camera"); $("hint").textContent = `${why} Reload the page to try again.`; };

// ---------- Small helpers for the screen ----------

const scene = (name) => { document.body.dataset.scene = name; };
const say = (text) => { $("line").textContent = text; };
const mood = (...names) => { document.body.className = names.join(" "); };

/** Shows buttons and waits for one to be pressed. The first has focus, so Space works too. */
function ask(...labels) {
  return Promise.race([stopped, new Promise((resolve) => {
    $("choices").replaceChildren(...labels.map((label, i) => {
      const b = document.createElement("button");
      b.textContent = label;
      if (i === 0) b.className = "main";
      b.onclick = () => { $("choices").replaceChildren(); resolve(i); };
      return b;
    }));
    $("choices").firstChild.focus({ focusVisible: false });
  })]);
}

function put(card, [x, y], { tilt = 0, size = 1, up } = {}) {
  card.style.transform = `translate(${x * innerWidth}px, ${y * innerWidth}px) rotate(${tilt}deg) scale(${size})`;
  if (up !== undefined) card.classList.toggle("up", up);
}

// ---------- Getting seated ----------

eyes.onlook = (look) => {
  looks.push(look);
  if (looks.length > 2400) looks = looks.slice(-1800);
  if (document.body.dataset.scene === "seat") checkSeat();
  if (look.gaze) $("dot").style.transform = `translate(${look.gaze[0] * innerWidth}px, ${look.gaze[1] * innerWidth}px)`;
};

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
  scene("seat");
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
  const [x, y] = watchAt(ms, aspect).map((v) => v * innerWidth), top = [innerWidth / 2, -0.35 * innerHeight];
  const long = Math.hypot(x - top[0], y - top[1]), lean = Math.atan2(top[0] - x, y - top[1]);
  $("watch").style.transform = `translate(${x}px, ${y}px) rotate(${lean}rad)`;
  $("chain").style.height = `${long - 0.06 * innerHeight}px`;
  $("chain").style.transform = `translate(${top[0]}px, ${top[1]}px) rotate(${lean}rad)`;
}

async function lesson() {
  aspect = innerHeight / innerWidth;
  places = spots(aspect);
  scene("show");
  mood("swinging");
  guard();
  $("cards").replaceChildren();
  hangWatch(0);
  say("Keep your head still. Follow the red jewel with just your eyes.");
  await pause(4200);
  say("");
  mood("swinging", "quiet");
  await pause(500);

  const began = performance.now();
  await new Promise((resolve, reject) => {
    stopped.catch(reject);
    requestAnimationFrame(function swing() {
      const ms = performance.now() - began;
      hangWatch(ms);
      if (ms < WATCH_MS) requestAnimationFrame(swing); else resolve();
    });
  });
  await pause(300);
  mood("centred");
  say("Now I know your eyes.");
  const taken = looks.filter((l) => l.t >= began && l.t < began + WATCH_MS);
  const clear = taken.filter((l) => l.seen && !l.blink);
  const samples = clear.map(({ t, e, h, p }) => ({ t: t - began, e, h, p }));
  learned = await Promise.race([eyes.learn(samples, aspect), stopped]);
  lessonName = await save("watch", { screen: [innerWidth, innerHeight, devicePixelRatio], camera: [$("camera").videoWidth, $("camera").videoHeight], learned, settle: SETTLE_MS, looks: taken.map((l) => pack(l, began)) });
  if (!learned.ok) {
    learned = null;
    mood("centred");
    say("I couldn't follow your eyes. Put more light on your face, sit a bit closer, and keep your head still.");
    await ask("Try again");
    return lesson();
  }
  reader = new Reader(places, learned.spread.map((s) => Math.max(0.035, 1.15 * s)), aspect);
}

// ---------- The cards ----------

function makeCards(deck) {
  const cards = deck.map(({ short, symbol, name, red }) => {
    const card = document.createElement("button"), turn = document.createElement("div"), front = document.createElement("div"), back = document.createElement("div"), suit = document.createElement("span");
    card.className = "card";
    card.disabled = true;
    card.dataset.name = name;
    turn.className = "turn";
    front.className = red ? "front red" : "front";
    back.className = "back";
    front.append(short, suit);
    suit.textContent = symbol;
    turn.append(front, back);
    card.append(turn);
    card.setAttribute("aria-label", name);
    put(card, [0.5, aspect / 2]);
    return card;
  });
  $("cards").replaceChildren(...cards);
  return cards;
}

const gather = (cards) => cards.forEach((c, i) => put(c, [0.5, aspect / 2], { tilt: (i - 5.5) * 0.7, up: false }));

/** Looks averaged into short moments, leaving out blinks. */
function moments(from, to) {
  const out = [];
  for (let t = from; t < to; t += MOMENT_MS) {
    const now = looks.filter((l) => l.gaze && !l.blink && l.t >= t && l.t < t + MOMENT_MS);
    if (now.length) out.push([0, 1].map((d) => middle(now.map((l) => l.gaze[d]))));
  }
  return out;
}

async function game() {
  guard();
  scene("show");
  mood("quiet");
  say("");
  reader.newCard();
  const deck = pickDeck(), cards = makeCards(deck), rounds = [], film = [], began = performance.now();
  await pause(500);

  // Pick one. The cards sit a little higher here, to leave room for the words.
  cards.forEach((c, i) => put(c, [places[i][0] * 0.8 + 0.1, places[i][1] * 0.82 - aspect * 0.005], { size: 0.84, up: true }));
  await pause(700);
  mood();
  say("Pick one card in your head. Don't tell me which.");
  await ask("I've got one");

  let layout = null, card = -1, belief = [];
  mood("quiet", "centred");
  gather(cards);
  await pause(450);
  mood("quiet");
  say("Each time, find your card and look right at it until the cards turn over.");
  await pause(3400);
  say("");

  while (rounds.length < MOST) {
    // Everyone looks at the star, so it shows how far the readings have slid.
    $("star").classList.add("on");
    const starAt = performance.now();
    await pause(850);
    $("star").classList.remove("on");
    layout = nextLayout(reader.belief, layout, places, reader.spread);
    cards.forEach((c, i) => put(c, places[layout[i]]));
    await pause(480);
    cards.forEach((c) => c.classList.add("up"));
    await pause(200);
    const upAt = performance.now();
    await pause(LOOK_MS);
    const downAt = performance.now();
    gather(cards);
    await pause(520);

    film.push(...looks.filter((l) => l.t >= starAt && l.t < downAt));
    const star = moments(starAt + 350, starAt + 850), seen = moments(upAt + 150, downAt);
    if (seen.length < 7) {
      say("I lost your eyes for a moment. Look at the screen, and we'll do that one again.");
      await pause(2600);
      say("");
      if (rounds.push(null) >= MOST) break;
      continue;
    }
    reader.sawThemLookAt([0.5, aspect / 2], star);
    reader.sawThemSearch(layout, seen);
    belief = reader.belief;
    card = belief.slice(0, 12).indexOf(Math.max(...belief.slice(0, 12)));
    rounds.push({ layout, seen, star, belief: round(belief), starAt: starAt - began, upAt: upAt - began, downAt: downAt - began });
    const done = rounds.filter(Boolean).length;
    if (done >= LEAST && (belief[card] >= SURE || belief[12] >= 0.9)) break;
  }

  const played = rounds.filter(Boolean);
  if (!played.length || belief[12] >= 0.9) {
    mood("centred");
    cards.forEach((c) => c.remove());
    say(played.length ? "I don't think you looked at your card. Look right at it each time and I'll get it."
      : "I kept losing your eyes. Face the screen, with light on your face, and we'll go again.");
    await ask("Go again");
    return "again";
  }

  // The reveal.
  const sure = belief[card];
  let truth = card;
  if (sure < FAIR) {
    card = -1;
    truth = await askWhich(cards, card, "You beat me. Which one was it?");
  } else {
    mood("quiet", "reveal");
    say(sure >= SURE ? "I have it." : "You're hard to read, but I think I have it.");
    await pause(1500);
    cards.forEach((c, i) => { if (i !== card) c.style.opacity = 0; });
    cards[card].style.zIndex = 5;
    put(cards[card], [0.5, aspect * 0.42], { size: 2.1 });
    await pause(900);
    cards[card].classList.add("up");
    say(`Your card is the ${deck[card].name}.`);
    await pause(700);
    mood("reveal");
    if ((await ask("That's my card", "Wrong card")) === 1) truth = await askWhich(cards, card, "Which one was it?");
  }

  reader.learnTruth(truth);
  const right = truth === card, tally = count(right);
  const late = played.map((r) => r.seen.slice(-6)).map((s, i) => Math.hypot(middle(s.map((g) => g[0])) - places[played[i].layout[truth]][0], middle(s.map((g) => g[1])) - places[played[i].layout[truth]][1]));
  const off = (late.reduce((a, b) => a + b, 0) / late.length) * SCREEN_CM;
  save("game", { lesson: lessonName, deck: deck.map((c) => c.name), truth, guess: card, right, sure, off, rounds, looks: film.map((l) => pack(l, began)) });
  return explain({ verdict: right ? `Got it in ${played.length} shuffles` : card < 0 ? "You beat me" : "I got that one wrong", right, played, card: truth, off, tally });
}

/** Turns the cards over so they can point out the real one. */
async function askWhich(cards, wrong, question) {
  mood("choosing");
  say(question);
  cards.forEach((c, i) => {
    c.style.opacity = 1;
    c.style.zIndex = "";
    put(c, [places[i][0] * 0.8 + 0.1, places[i][1] * 0.82 - aspect * 0.005], { size: 0.84, up: true });
    c.disabled = i === wrong;
  });
  return Promise.race([stopped, new Promise((r) => cards.forEach((c, i) => { c.onclick = () => r(i); }))]);
}

// ---------- How it knew ----------

async function explain({ verdict, right, played, card, off, tally }) {
  const n = played.length, svg = "http://www.w3.org/2000/svg";
  $("cards").replaceChildren();
  $("verdict").textContent = verdict;
  $("why").textContent = "Each dot is where I think you looked. The red place is your card.";
  $("boards").classList.toggle("few", n < 5);
  $("boards").replaceChildren(...played.map((r, i) => {
    const figure = document.createElement("figure"), board = document.createElementNS(svg, "svg"), caption = document.createElement("figcaption");
    board.setAttribute("viewBox", `0 0 100 ${100 * aspect}`);
    const draw = (kind, name, values) => {
      const el = document.createElementNS(svg, kind);
      el.setAttribute("class", name);
      for (const [k, v] of Object.entries(values)) el.setAttribute(k, v);
      board.append(el);
    };
    places.forEach(([x, y], s) => {
      const h = 25 * aspect, w = h * 0.72;
      draw("rect", s === r.layout[card] ? "yours" : "place", { x: 100 * x - w / 2, y: 100 * y - h / 2, width: w, height: h, rx: 1 });
    });
    r.seen.forEach(([x, y], k) => draw("circle", "gaze", { cx: 100 * x, cy: 100 * y, r: 1.7, opacity: 0.18 + (0.72 * k) / r.seen.length }));
    const belief = Math.floor(100 * r.belief[card]);
    caption.textContent = right ? `Shuffle ${i + 1}: ${belief}% sure` : `Shuffle ${i + 1}: gave your card ${belief}%`;
    figure.append(board, caption);
    return figure;
  }));
  $("score").textContent = `Right ${tally.right} of ${tally.all} so far. My reading of your eyes was off by about ${off.toFixed(1)} cm on a 16-inch screen.`;
  say("");
  mood();
  scene("secret");
  return ["again", "watch"][await ask("Play again", "Follow the watch again")];
}

function count(right) {
  const tally = JSON.parse(localStorage.getItem("tally") || '{"right":0,"all":0}');
  tally.right += Number(right);
  tally.all++;
  localStorage.setItem("tally", JSON.stringify(tally));
  return tally;
}

// ---------- Saving a run, only if asked ----------

const pack = (l, began) => ({
  t: Math.round(l.t - began), blink: l.blink, gaze: l.gaze && round(l.gaze, 4), e: l.seen ? round(l.e) : null, h: l.seen ? round(l.h) : null,
  crop: l.seen ? btoa(String.fromCharCode(...l.crop)) : null,
});

async function save(kind, run) {
  if (!canSave || !$("keep").checked) return "";
  try {
    const res = await fetch(`api/run?kind=${kind}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(run) });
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
addEventListener("keydown", (e) => { if (e.key === "v" || e.key === "V") $("dot").classList.toggle("on"); });
fetch("api/ready").then((r) => r.ok && r.json()).then((r) => { canSave = Boolean(r?.ready); $("keepRow").hidden = !canSave; }, () => {});

$("start").onclick = async () => {
  await sit();
  for (;;) {
    try {
      if (!learned) await lesson();
      if ((await game()) === "watch") learned = null;
    } catch (err) {
      if (!(err instanceof Stopped)) throw err;
      $("star").classList.remove("on");
      $("cards").replaceChildren();
      $("choices").replaceChildren();
      stopNow = () => {};
      stopped = new Promise(() => {});
      if (err.message === "camera") return scene("seat");
      if (err.message === "size") learned = null; // what it learned only fits the old screen
      scene("show");
      mood("centred");
      say(err.message === "size" ? "The screen changed size, so I need to see your eyes follow the watch again." : "You left for a moment. Ready to carry on?");
      await ask("Carry on");
      if (err.message === "size") { try { await document.documentElement.requestFullscreen(); } catch { /* fine in a window */ } await wait(700); }
    }
  }
};
