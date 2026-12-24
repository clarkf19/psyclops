// Plays the whole show in a real browser, with a made-up person in front of the camera.
// Needs Chrome and Playwright. If Playwright lives in another folder, put the path to its index.mjs in PLAYWRIGHT.
//   node test/show.mjs            every scene, three at a time
//   node test/show.mjs card       one scene
// Pictures of the screen go to test/out.
import { execFileSync, spawn } from "node:child_process";
import assert from "node:assert/strict";
import { promises as fs, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, "out");
const SCENES = ["card", "number", "lady", "moved", "sat-up", "small", "never-looks", "changes-mind", "looks-away", "seat", "blocked", "creep", "blast", "stare"];
const scene = process.argv[2];

if (!scene) {
  const waiting = [...SCENES];
  const next = async () => {
    for (let s = waiting.shift(); s; s = waiting.shift()) {
      const code = await new Promise((done) => spawn(process.execPath, [fileURLToPath(import.meta.url), s], { stdio: "inherit" }).on("exit", done));
      if (code) process.exitCode = 1;
    }
  };
  await Promise.all([next(), next(), next()]);
  process.exit();
}

const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT) : "playwright");
const PORT = String(4400 + SCENES.indexOf(scene)), RUNS = path.join(OUT, `runs-${scene}`);
await fs.rm(RUNS, { recursive: true, force: true });
await fs.mkdir(OUT, { recursive: true });
const server = spawn(process.execPath, [path.join(HERE, "..", "server.mjs")], { env: { ...process.env, PORT, RUNS_DIR: RUNS }, stdio: ["ignore", "pipe", "inherit"] });
await new Promise((ready) => server.stdout.once("data", ready));
const host = await chromium.launchServer({ channel: "chrome", headless: true }), browser = await chromium.connect(host.wsEndpoint());
const page = await browser.newPage({ viewport: scene === "small" ? { width: 1280, height: 720 } : { width: 1600, height: 1000 } });
const report = [`== ${scene}`], errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && !m.text().startsWith("INFO:") && errors.push(m.text())); // MediaPipe logs INFO lines as errors

// ---------- Helpers ----------

const read = (id) => page.textContent(id);
const picture = (name) => page.screenshot({ path: path.join(OUT, `${scene}-${name}.png`) });
const person = (now) => page.evaluate((n) => Object.assign(window.pretend, n), now);
const latest = (kind) => { const f = readdirSync(RUNS).filter((n) => n.endsWith(`${kind}.json`)).sort().at(-1); return JSON.parse(readFileSync(path.join(RUNS, f), "utf8")); };

const scores = () => readFileSync(path.join(RUNS, "scores.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
/** How the games so far were written down, checked against what should have happened. */
function kept(trick, results) {
  const mine = scores().filter((s) => s.trick === trick);
  assert.deepEqual(mine.map((s) => s.result), results);
  assert.ok(mine.every((s) => s.sitting > 0 && !("truth" in s) && !("looks" in s)));
}

async function until(what, check, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(40)) if (await check()) return;
  throw new Error(`waited too long for ${what}. It says "${await read("#line")}", hint "${await read("#hint")}"`);
}
const says = (words, ms) => until(words, async () => (await read("#line")).match(words), ms);
const hint = (words) => until(words, async () => (await read("#hint")).match(words));
const mood = (name) => until(name, () => page.evaluate((n) => document.body.className === n, name), 60000);
async function press(label, ms = 60000) {
  await page.waitForSelector(`#choices button:text-is("${label}")`, { timeout: ms });
  await page.click(`#choices button:text-is("${label}")`, { timeout: 3000 });
}

const fullSpeed = () => process.platform === "win32" && execFileSync("python", ["-I", path.join(HERE, "fullspeed.py"), String(host.process().pid)]);
async function arrive({ keep = true, ...settings } = {}) {
  await page.addInitScript((s) => { window.pretend = s; }, settings);
  await page.addInitScript(() => { // a silent voice that takes as long as a real one, so the tests don't talk out loud
    let line = null, timer = 0;
    window.spoken = [];
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    const over = () => { clearTimeout(timer); const l = line; line = null; l?.onend?.(); };
    Object.defineProperty(window, "speechSynthesis", { value: {
      getVoices: () => [{ name: "Far away", lang: "en-GB", localService: false }, { name: "Test", lang: "en-US", localService: true }],
      cancel: over, speak(l) { line = l; window.spoken.push([l.text, l.voice.name]); timer = setTimeout(over, 300 + 62 * l.text.length); },
    } });
  });
  await page.addInitScript({ path: path.join(HERE, "pretend-person.js") });
  await page.goto(`http://localhost:${PORT}`);
  await page.waitForSelector("#keepRow:not([hidden])");
  if (keep) await page.check("#keep");
  if (scene === "card") { await page.waitForTimeout(600); await picture("0-poster"); }
  fullSpeed();
  await page.click("#start");
  await page.waitForTimeout(400);
  fullSpeed(); // again, for the helper that just started
}
async function begin() {
  await until("the seat check", () => page.isEnabled("#begin"));
  await page.click("#begin");
}
/** Chooses a trick with nothing but the eyes. */
async function choose(trick, name) {
  await person({ wants: trick });
  await until("the menu", () => page.evaluate(() => document.body.dataset.scene === "menu"), 90000);
  await until("the tiles", () => page.evaluate(() => document.body.classList.contains("lit")));
  const from = Date.now();
  if (name) { await page.waitForTimeout(900); await picture(name); }
  await until("the trick to be chosen", () => page.evaluate(() => document.querySelector(".offer.taken") !== null), 15000);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll(".offer")].findIndex((o) => o.classList.contains("taken"))), trick);
  report.push(`   chose trick ${trick + 1} by eye in ${((Date.now() - from) / 1000).toFixed(1)} s`);
}
async function pickCard() {
  await page.waitForSelector('#choices button:text-is("I\'ve got one")', { timeout: 60000 });
  await page.waitForTimeout(700);
  const names = await page.$$eval(".card", (cards) => cards.map((c) => c.dataset.name)), secret = names[Math.floor(Math.random() * 12)];
  await person({ secret });
  return { names, secret };
}
function tellLesson() {
  const { learned: l, looks } = latest("watch");
  report.push(`   lesson: off by ${(34.5 * l.error).toFixed(1)} cm, eyes trail by ${l.lag} ms, ${(looks.length / 25.4).toFixed(0)} looks a second${l.ok ? "" : `, refused: ${l.reason}`}`);
}

const knew = () => until("how it knew", () => page.evaluate(() => document.body.dataset.scene === "secret"));

/** One card trick, checked against the card the person really had in mind. */
async function playCard(round, { pretendWrong = false } = {}) {
  const { names, secret } = await pickCard(), first = round === 1 && scene === "card";
  const [box, curtain] = await page.evaluate(async () => {
    const b = document.querySelector(".card.up .front").getBoundingClientRect();
    return [[b.width, b.height], (await import("./party.js")).busy()];
  });
  assert.ok(box[1] > 100 && Math.abs(box[0] / box[1] - 0.72) < 0.02, `the cards should look like cards, not ${box}`);
  assert.equal(curtain, false, "the big eyelids should be open");
  if (first) await picture("2-pick");
  await press("I've got one");
  if (first) {
    await page.waitForSelector("#star.on", { timeout: 20000 });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(async () => (await import("./party.js")).busy()), false, "nothing should be flying about while it reads their eyes");
    await picture("3-star");
    await until("the cards", () => page.evaluate(() => document.querySelectorAll(".card.up").length === 12));
    await page.waitForTimeout(700);
    await picture("4-shuffle");
  }
  if (first) {
    await says(/I have it|hard to read/, 80000);
    for (const [i, ms] of [600, 700, 700, 600, 500].entries()) { await page.waitForTimeout(ms); await picture(`5-unmask-${i + 1}`); }
  }
  await page.waitForSelector('#choices button:text-is("That\'s my card")', { timeout: 80000 });
  await page.waitForTimeout(400);
  if (first) await picture("5-reveal");
  assert.equal(await read("#line"), `Your card is the ${secret}.`);
  if (pretendWrong) {
    await press("Wrong card");
    await says(/Which one/);
    await page.waitForTimeout(600);
    await picture("7-which");
    await page.click(`.card[data-name="${names.find((n) => n !== secret)}"]`);
  } else await press("That's my card");
  await knew();
  await page.waitForTimeout(first ? 3600 : 1200);
  await picture(pretendWrong ? "8-wrong" : `6-knew-${round}`);
  assert.match(await read("#verdict"), pretendWrong ? /got that one wrong/ : /^Got it in \d shuffles$/);
  const game = latest("card");
  report.push(`   card ${round}: right, the ${secret}, after ${game.rounds.length} shuffles${pretendWrong ? ". Then it was told that was wrong" : `, eyes off by ${game.off.toFixed(1)} cm`}`);
}

/** One number trick, checked against the number the person really made up. */
async function playNumber(round, { notQuite = false } = {}) {
  const number = Array.from({ length: 4 }, () => Math.floor(Math.random() * 10)).join(""), first = round === 1;
  await says(/Make up a secret number/, 60000);
  await person({ number });
  assert.equal(await page.$eval("#menu", (m) => getComputedStyle(m).opacity), "0", "the menu should be gone before the words come up");
  if (first) await picture("1-make-up");
  await press("I've got one");
  const from = Date.now();
  if (first) {
    await until("the second lamp", () => page.evaluate(() => document.body.dataset.beat === "1"), 30000);
    await page.waitForTimeout(500);
    await picture("2-lamps");
    await until("the end of the round", () => page.evaluate(() => document.body.dataset.beat === undefined && !document.querySelector(".card.up")));
    await page.waitForTimeout(900);
    await picture("3-sure");
  }
  if (first) {
    await says(/Your number is/, 100000);
    for (const [i, ms] of [100, 1900, 1500].entries()) { await page.waitForTimeout(ms); await picture(`4-writing-${i + 1}`); }
  }
  await page.waitForSelector('#choices button:text-is("That\'s my number")', { timeout: 100000 });
  const said = (await read("#line")).replace(/\D/g, ""), game = (Date.now() - from) / 1000;
  await page.waitForTimeout(400);
  if (first) await picture("4-reveal");
  if (notQuite) {
    await press("Not quite");
    for (const [i, d] of [...number].entries()) { await says([/first/, /second/, /third/, /fourth/][i]); await page.waitForTimeout(500); if (!i) await picture("6-show-me"); await page.click(`.card[data-name="${d}"]`); }
  } else await press("That's my number");
  await knew();
  await page.waitForTimeout(3400);
  await picture(`5-knew-${round}`);
  const run = latest("number");
  report.push(`   number ${round}: it was ${number}, it said ${said}, ${run.rounds.length} rounds, ${game.toFixed(0)} s, ${(100 * run.sure).toFixed(0)}% sure${notQuite ? ". Then it was told the real one" : ""}`);
  assert.equal(said, number);
  assert.equal(run.truth.join(""), number);
}

/** One hunt for the Queen. early: says "there she is" after this many ms instead of waiting for the end. */
async function playLady(round, { early = 0 } = {}) {
  await person({ glimpses: [] });
  await says(/This is the Queen/, 60000);
  if (round === 1) { await page.waitForTimeout(900); await picture("1-queen"); }
  await until("the hunt", () => page.evaluate(() => document.body.classList.contains("hunting") && document.querySelectorAll(".card.up").length === 12), 30000);
  if (round === 1) {
    await page.waitForTimeout(2500);
    await picture("2-hunt");
    for (const now of ["Sound is off", "Sound is on"]) { await page.keyboard.press("m"); assert.equal(await read("#sound"), now); }
    await page.waitForTimeout(300);
    assert.ok(await page.evaluate(() => document.body.classList.contains("hunting")), "turning the sound off should not end the hunt");
  }
  if (early) { await page.waitForTimeout(early); await page.keyboard.press("Space"); }
  await says(/Where is she/, 40000);
  await page.waitForTimeout(700);
  if (round === 1) await picture("3-where");
  const queen = await page.evaluate(() => [...document.querySelectorAll(".card")].findIndex((c) => c.dataset.name === "Queen of Hearts")), pick = early ? queen : (queen + 5) % 12;
  await page.click(`.card >> nth=${pick}`);
  await says(early ? /You caught her/ : /She's here/, 10000);
  await page.waitForTimeout(700);
  await picture(`4-found-${round}`);
  await knew();
  await page.waitForTimeout(4200);
  await picture(`5-knew-${round}`);
  const run = latest("lady"), moves = run.hops.filter((h) => h.lady).length, glimpses = await page.evaluate(() => window.pretend.glimpses);
  report.push(`   lady ${round}: she moved ${moves} times in ${((run.to - run.from) / 1000).toFixed(0)} s. They looked right at her ${glimpses.length} times, at most for ${Math.max(0, ...glimpses)} ms`);
  assert.equal(await read("#verdict"), early ? "You caught her" : `She moved ${moves} times`);
  if (!early) assert.ok(moves >= 30 && Math.max(0, ...glimpses) < 330, "she should get away");
}

const wins = (trick) => scores().filter((s) => s.trick === trick).map((s) => s.result);
/** One arcade game, from the instructions to the points. */
async function playArcade(game, round) {
  if (round === 1) {
    await until("the game to start", () => page.evaluate(() => document.body.classList.contains("playing")), 60000);
    for (const [i, ms] of [1500, 5000, 6000].entries()) { await page.waitForTimeout(ms); await picture(`${i + 1}-play`); }
  }
  await until("the end", async () => {
    if (round === 2 && !shot && game === "creep" && await page.evaluate(async () => (await import("./stage.js")).show.targets().some((t) => t[2] > 0.85))) { shot = true; await page.waitForTimeout(900); await picture("4-boo"); }
    return page.evaluate(() => document.body.dataset.scene === "over");
  }, 110000);
  await page.waitForTimeout(1300);
  await picture(`5-over-${round}`);
  const [word, points, best] = await Promise.all([read("#word"), read("#points"), read("#best")]), run = latest(game);
  report.push(`   ${game} ${round}: "${word}" ${points} ${await read("#unit")}. ${best}`);
  assert.equal(run.points, Number(points));
  return { word, points: Number(points) };
}
let shot = false;

// ---------- The scenes ----------

const scenes = {
  async card() {
    await arrive();
    await begin();
    await mood("swinging quiet");
    await page.waitForTimeout(6000);
    await picture("1-watch");
    await choose(0, "1-menu");
    await playCard(1);
    tellLesson();
    await press("Play again");
    await playCard(2);
    await press("Play again");
    await playCard(3, { pretendWrong: true });
    const spoken = await page.evaluate(() => window.spoken);
    kept("watch", ["right"]);
    kept("card", ["right", "right", "wrong"]);
    assert.ok(spoken.length > 10 && spoken.every(([, voice]) => voice === "Test"), "it should only use voices on this laptop");
  },
  async number() {
    await arrive();
    await begin();
    await choose(1);
    await playNumber(1);
    await press("Play again");
    await playNumber(2, { notQuite: true });
    kept("number", ["right", "right"]);
  },
  async lady() {
    await arrive();
    await begin();
    await choose(2);
    await playLady(1);
    await press("Play again");
    await playLady(2, { early: 4000 });
    kept("lady", ["right", "wrong"]);
    await press("Another game");
    await choose(0);
    await pickCard();
  },
  async moved() { // shifts in the chair after the watch
    await arrive();
    await begin();
    await until("the menu", () => page.evaluate(() => document.body.dataset.scene === "menu"), 90000);
    await person({ shift: [18, 12, 25] });
    await choose(0);
    await playCard(1);
    await press("Another game");
    await choose(1);
    await playNumber(2);
  },
  async "sat-up"() { // right after the lesson it sits so differently that everything is read 9 cm too low, as happened to a real player
    await arrive();
    await begin();
    await says(/Now I know your eyes/, 90000);
    await person({ sits: [-20, 90] });
    await choose(0); // in the top row
    await playCard(1);
    await press("Another game");
    await choose(3);
    await playArcade("creep", 1);
    assert.ok(Math.abs(latest("creep").moved[1] - 0.26) < 0.12, `moved back by ${latest("creep").moved}`);
    assert.ok(scores().at(-1).seconds > 20, "the monsters should notice when it looks at them");
  },
  async small() { // a smaller, wider screen
    await arrive();
    await begin();
    await choose(1, "1-menu");
    await playNumber(1);
    tellLesson();
    await press("Another game");
    await choose(2);
    await playLady(1);
  },
  async "never-looks"() { // searches the cards but never settles on one
    await page.addInitScript(() => localStorage.setItem("tallies", '{"card":{"right":2,"all":3}}'));
    await arrive({ looksForCard: false, keep: false });
    await begin();
    await choose(0);
    await pickCard();
    await press("I've got one");
    await says(/don't think you looked at your card/, 80000);
    await picture("refuses");
    await press("Go again");
    await pickCard();
    assert.deepEqual(readdirSync(RUNS), ["scores.jsonl"], "without the tick, only the score should be kept");
    assert.deepEqual(scores().map((s) => `${s.trick} ${s.result}`), ["card earlier", "watch right", "card refused"]);
    assert.deepEqual([scores()[0].right, scores()[0].all], [2, 3]);
  },
  async "changes-mind"() { // settles on a different card each time, so there is nothing to find
    await arrive({ fickle: true });
    await begin();
    await choose(0);
    await pickCard();
    await press("I've got one");
    await says(/You beat me|don't think you looked at your card|^Your card is/, 90000);
    const end = await read("#line");
    report.push(`   it ended with: ${end}`);
    assert.doesNotMatch(end, /^Your card is/, "it should not name a card");
    if (/You beat me/.test(end)) {
      await page.waitForTimeout(600);
      await page.click(".card");
      await knew();
      assert.equal(await read("#verdict"), "You beat me");
    }
    await picture("end");
  },
  async "looks-away"() { // ignores the watch the first time
    await arrive({ follows: false });
    await begin();
    await says(/couldn't follow your eyes/, 60000);
    tellLesson();
    await picture("refuses");
    await person({ follows: true });
    await press("Try again");
    await choose(0);
    const { secret } = await pickCard();
    tellLesson();
    await until("them to find their card", () => page.evaluate(() => window.pretend.settled));
    await page.keyboard.press("v"); // shows a dot where it thinks they are looking
    const away = [];
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(100);
      away.push(await page.evaluate((name) => {
        const middle = (el) => { const b = el.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; };
        const dot = middle(document.getElementById("dot")), card = middle(document.querySelector(`.card[data-name="${name}"]`));
        return (34.5 * Math.hypot(dot[0] - card[0], dot[1] - card[1])) / innerWidth;
      }, secret));
    }
    const usual = away.sort((a, b) => a - b)[20];
    report.push(`   the dot stays ${usual.toFixed(1)} cm from the card they look at`);
    assert.equal(await page.$eval("#dot", (d) => getComputedStyle(d).opacity), "0.75");
    assert.ok(usual < 4);
    await picture("dot");
  },
  async creep() { // looks at whichever monster is closest, then falls asleep
    await arrive();
    await begin();
    await choose(3, "0-menu");
    await playArcade("creep", 1);
    await press("Play again");
    await person({ dozes: true });
    const { points } = await playArcade("creep", 2);
    assert.ok(points < 20, "nobody can hold them off without looking");
    kept("creep", [(await wins("creep"))[0], "wrong"]);
  },
  async blast() {
    await arrive();
    await begin();
    await choose(4);
    const { points } = await playArcade("blast", 1);
    assert.ok(points >= 12, `it should hit what they look at, not just ${points}`);
    await press("Play again");
    await person({ dozes: true });
    const asleep = await playArcade("blast", 2);
    assert.ok(asleep.points < points / 2, "it should not aim by itself");
    await press("Another game");
    await until("the menu", () => page.evaluate(() => document.body.dataset.scene === "menu"));
  },
  async stare() {
    await arrive();
    await begin();
    await person({ stares: true });
    await choose(5);
    const won = await playArcade("stare", 1);
    assert.match(won.word, /Champion/);
    assert.ok(won.points > 15);
    await press("Play again");
    await mood("quiet playing");
    await page.waitForTimeout(3000);
    await person({ stares: false }); // blinks
    const lost = await playArcade("stare", 2);
    assert.match(lost.word, /You blinked/);
    assert.ok(lost.points > 2.5 && lost.points < 4.5, `it should notice the blink at once, not after ${lost.points} s`);
    kept("stare", ["right", "wrong"]);
  },
  async seat() {
    await arrive({ here: false });
    await hint(/can't see your face/);
    assert.equal(await page.$eval("#hint", (h) => getComputedStyle(h).color), "rgb(27, 19, 48)", "dark words on the bright stage");
    assert.equal(await page.isEnabled("#begin"), false);
    await person({ here: true, shift: [0, 0, 420] });
    await hint(/closer/);
    await person({ shift: [0, 0, -310] });
    await hint(/Move back/);
    await person({ shift: [230, 0, 0] });
    await hint(/middle/);
    await person({ shift: [0, 0, 0] });
    await hint(/I can see you/);
    await picture("ready");
    await begin();
    await mood("swinging quiet");
    await page.setViewportSize({ width: 1300, height: 820 });
    await says(/changed size/);
    await press("Carry on");
    await mood("swinging quiet");
  },
  async blocked() {
    await arrive({ blocked: true });
    await hint(/needs your camera/);
    assert.equal(await page.isEnabled("#begin"), false);
  },
};

try {
  await scenes[scene]();
  assert.deepEqual(errors, []);
  report.push("   PASS");
} catch (err) {
  report.push(`   FAIL ${err.stack.split("\n").slice(0, 5).join("\n   ")}`, ...errors.map((e) => `   page error: ${e}`));
  await picture("fail").catch(() => {});
  process.exitCode = 1;
}
await browser.close();
await host.close();
server.kill();
console.log(report.join("\n"));
