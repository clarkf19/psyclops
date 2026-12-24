// Plays the whole show in a real browser, with a made-up person in front of the camera.
// Needs Chrome and Playwright. If Playwright lives in another folder, put the path to its index.mjs in PLAYWRIGHT.
//   node test/show.mjs            every scene, three at a time
//   node test/show.mjs play       one scene
// Pictures of the screen go to test/out.
import { execFileSync, spawn } from "node:child_process";
import assert from "node:assert/strict";
import { promises as fs, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, "out");
const SCENES = ["play", "moved", "small", "never-looks", "changes-mind", "looks-away", "seat", "blocked"];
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
async function arrive(settings = {}) {
  await page.addInitScript((s) => { window.pretend = s; }, settings);
  await page.addInitScript({ path: path.join(HERE, "pretend-person.js") });
  await page.goto(`http://localhost:${PORT}`);
  await page.waitForSelector("#keepRow:not([hidden])");
  await page.check("#keep");
  if (scene === "play") await picture("0-poster");
  fullSpeed();
  await page.click("#start");
  await page.waitForTimeout(400);
  fullSpeed(); // again, for the helper that just started
}
async function begin() {
  await until("the seat check", () => page.isEnabled("#begin"));
  await page.click("#begin");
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

/** One game, checked against the card the person really had in mind. */
async function play(round, { pretendWrong = false } = {}) {
  const { names, secret } = await pickCard(), first = round === 1;
  if (first) await picture("2-pick");
  await press("I've got one");
  if (first) {
    await page.waitForSelector("#star.on", { timeout: 20000 });
    await page.waitForTimeout(250);
    await picture("3-star");
    await until("the cards", () => page.evaluate(() => document.querySelectorAll(".card.up").length === 12));
    await page.waitForTimeout(700);
    await picture("4-shuffle");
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
  await until("how it knew", () => page.evaluate(() => document.body.dataset.scene === "secret"));
  await page.waitForTimeout(500);
  await picture(pretendWrong ? "8-wrong" : "6-secret");
  assert.match(await read("#verdict"), pretendWrong ? /got that one wrong/ : /^Got it in \d shuffles$/);
  const game = latest("game");
  report.push(`   game ${round}: right, the ${secret}, after ${game.rounds.length} shuffles${pretendWrong ? ". Then it was told that was wrong" : `, eyes off by ${game.off.toFixed(1)} cm`}`);
}

// ---------- The scenes ----------

const scenes = {
  async play() {
    await arrive();
    await begin();
    await mood("swinging quiet");
    await page.waitForTimeout(6000);
    await picture("1-watch");
    await play(1);
    tellLesson();
    await press("Play again");
    await play(2);
    await press("Play again");
    await play(3, { pretendWrong: true });
  },
  async moved() { // shifts in the chair after the watch
    await arrive();
    await begin();
    await page.waitForSelector("#choices button", { timeout: 60000 });
    await person({ shift: [18, 12, 25] });
    await play(1);
    await press("Play again");
    await play(2);
  },
  async small() { // a smaller, wider screen
    await arrive();
    await begin();
    await play(1);
    tellLesson();
  },
  async "never-looks"() { // searches the cards but never settles on one
    await arrive({ looksForCard: false });
    await begin();
    await pickCard();
    await press("I've got one");
    await says(/don't think you looked at your card/, 80000);
    await picture("refuses");
    await press("Go again");
    await pickCard();
  },
  async "changes-mind"() { // settles on a different card each time, so there is nothing to find
    await arrive({ fickle: true });
    await begin();
    await pickCard();
    await press("I've got one");
    await says(/You beat me|don't think you looked at your card|^Your card is/, 90000);
    const end = await read("#line");
    report.push(`   it ended with: ${end}`);
    assert.doesNotMatch(end, /^Your card is/, "it should not name a card");
    if (/You beat me/.test(end)) {
      await page.waitForTimeout(600);
      await page.click(".card");
      await until("how it knew", () => page.evaluate(() => document.body.dataset.scene === "secret"));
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
  async seat() {
    await arrive({ here: false });
    await hint(/can't see your face/);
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
