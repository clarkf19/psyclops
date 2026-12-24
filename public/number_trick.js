// Trick two: make up a secret number, and it reads it from your eyes.
import * as party from "./party.js";
import { BEATS, LEAST, MOST, OVER_MS, SKIP_MS, SURE, digitSpots, guess, nextOrder } from "./number.js";
import { Reader } from "./reader.js";
import { sound, speak } from "./sound.js";
import { $, ask, between, clickCard, deal, hush, layOut, makeCards, moments, mood, pause, put, round, say, settle, show, star } from "./stage.js";

const WORDS = ["First", "Second", "Third", "Fourth"];
const NAMES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const DIGITS = NAMES.map((_, d) => ({ short: String(d), name: String(d) }));

export async function numberTrick() {
  const places = digitSpots(show.aspect), reader = new Reader(places, show.spread, show.aspect, { secrets: 4, find: 0.3, slide: show.slide });
  const lamps = [...$("lamps").children], rounds = [], used = [], began = performance.now();
  let cards = makeCards(DIGITS);
  const beliefs = () => WORDS.map((_, i) => reader.belief(i));
  light(-1);
  lamps.forEach((l) => l.style.setProperty("--sure", 0));
  mood("quiet");
  hush();
  fold();
  await pause(500);
  mood("centred");
  say("Make up a secret number with four digits. Not a real PIN.");
  await ask("I've got one");

  mood("quiet", "centred");
  await say("When the first lamp lights up, look at your first digit, and keep looking. Then the second, the third and the fourth.", 5200);
  hush();
  mood("quiet", "counting");

  let best = null, lost = 0;
  while (rounds.length + lost < MOST) {
    const middleLooks = await star(), layout = nextOrder(beliefs(), used, places, show.spread);
    used.push(layout);
    await deal(cards, places, layout);
    const upAt = performance.now(), beats = [];
    await pause(300);
    for (const [i, word] of WORDS.entries()) {
      beats.push(performance.now());
      light(i);
      sound.lamp(i);
      speak(word);
      await pause(BEATS[i]);
    }
    beats.push(performance.now());
    light(-1);
    await pause(OVER_MS + 120); // the last looks are still on their way
    sound.turn();
    fold();

    if (settle(middleLooks.at)) reader.recentred();
    const seen = WORDS.map((_, i) => moments(beats[i] + SKIP_MS, beats[i + 1] + OVER_MS)), atStar = middleLooks.looks();
    if (seen.some((s) => s.length < 4)) {
      lost++;
      await say("I lost your eyes for a moment. Look at the screen, and we'll do that one again.", 2400);
      hush();
      continue;
    }
    reader.sawThemLookAt([0.5, show.aspect / 2], atStar);
    const thinking = seen.flatMap((looks, i) => {
      const steps = looks.map((s, k) => [s[2], reader.peek(layout, looks.slice(0, k + 1), i), i]);
      reader.sawThemSearch(layout, looks, i);
      return steps;
    });
    best = guess(beliefs());
    rounds.push({ layout, seen, star: atStar, thinking, beliefs: beliefs(), starAt: middleLooks.at, upAt, beats, downAt: performance.now(), looks: between(middleLooks.at, performance.now()) });

    // The lamps show how sure it is of each digit, but not which digits they are.
    await pause(420);
    for (const [i, lamp] of lamps.entries()) {
      const before = Number(lamp.style.getPropertyValue("--sure"));
      lamp.style.setProperty("--sure", best.each[i]);
      if (before < 0.9 && best.each[i] >= 0.9) { sound.lock(); await pause(170); }
    }
    await pause(700);
    if (rounds.length >= LEAST && best.sure >= SURE) break;
  }

  show.slide = reader.slide;
  if (!rounds.length || beliefs().every((b) => b[10] > 0.8)) {
    mood("centred");
    cards.forEach((c) => c.remove());
    say(rounds.length ? "I don't think you looked at your digits. Look right at each one and I'll get it."
      : "I kept losing your eyes. Face the screen, with light on your face, and we'll go again.");
    await ask("Go again");
    return { trick: "number", refused: true, score: { rounds: rounds.length } };
  }

  // The reveal. Four monsters each hide one digit, and show it one at a time.
  mood("quiet", "dark", "reveal");
  cards.forEach((c) => c.remove());
  const r = Math.min(innerWidth * 0.092, innerHeight * 0.2);
  const four = best.digits.map((_, i) => party.bring({
    kind: [0, 1, 4, 5][i], c: [party.C.blue, party.C.sun, party.C.tomato, party.C.mint][i], eyes: [2, 1, 3, 2][i], seed: i * 1.3, text: "?", look: "you",
    x: innerWidth * (0.5 + (i - 1.5) * 0.215), y: -2 * r, r, to: { y: innerHeight * 0.42 },
  }, { wait: 130 * i }));
  sound.drum(2.6);
  await say(best.sure >= SURE ? "I have it." : "You're hard to read, but I think I have it.", 1900);
  await say("Your number is", 900);
  for (const [i, d] of best.digits.entries()) {
    Object.assign(four[i], { text: String(d), puff: 0.4 });
    party.burst([four[i].x, four[i].y], { n: 46, power: 760 });
    sound.lock();
    speak(NAMES[d]);
    await pause(i < 3 ? 780 : 600);
  }
  party.shower();
  for (const m of four) m.hops = true;
  sound.reveal();
  $("line").textContent = `Your number is ${best.digits.join(" ")}.`;
  await pause(500);
  mood("dark", "reveal");
  let truth = best.digits;
  const said = await ask("That's my number", "Not quite");
  if (said === 1) {
    party.still();
    mood("choosing");
    cards = makeCards(DIGITS);
    layOut(cards, places);
    truth = [];
    while (truth.length < 4) {
      say(`Click your ${WORDS[truth.length].toLowerCase()} digit.`);
      truth.push(await clickCard(cards));
      sound.lamp(truth.length - 1);
    }
  }

  reader.learnTruth(...truth);
  show.slide = reader.slide;
  const hits = truth.filter((d, i) => d === best.digits[i]).length, right = hits === 4;
  return {
    trick: "number", right,
    verdict: right ? "Got all four digits" : hits ? `Got ${hits} of your 4 digits` : "You beat me",
    why: "The line is where I think you looked. The bars are how sure I was of each digit.",
    note: `It took ${rounds.length} rounds. The digits change places each time, so one bad reading can't fool me.`,
    score: { sure: best.sure, hits, rounds: rounds.length },
    names: DIGITS.map((d) => d.short), faces: DIGITS, truth,
    takes: rounds.map((r, n) => ({
      title: `Round ${n + 1} of ${rounds.length}`, from: r.beats[0], to: r.beats[4], looks: r.looks,
      set(cards) { cards.forEach((c, d) => put(c, places[r.layout[d]], { up: true })); },
      start: n ? rounds[n - 1].beliefs[0] : [...Array(10).fill(0.1)],
      thinking: r.thinking, titles: WORDS.map((w) => `Round ${n + 1}, ${w.toLowerCase()} digit`),
    })),
    run: { truth, guess: best.digits, sure: best.sure, each: round(best.each), began, rounds: rounds.map(({ looks, thinking, ...r }) => ({ ...r, beliefs: r.beliefs.map((b) => round(b)) })) },
    looks: rounds.flatMap((r) => r.looks),
  };

  /** The digits slip away into the middle, so the lamps and the star are clear to see. */
  function fold() {
    cards.forEach((c) => { put(c, [0.5, show.aspect / 2], { size: 0.2, up: false }); c.style.opacity = 0; });
  }
  function light(i) {
    lamps.forEach((l, k) => l.classList.toggle("on", k === i));
    if (i < 0) delete document.body.dataset.beat; else document.body.dataset.beat = i;
  }
}
