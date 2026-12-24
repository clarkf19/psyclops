// Trick one: think of a card, and it names it.
import { LOOK_MS, nextLayout, pickDeck } from "./cards.js";
import * as party from "./party.js";
import { spots } from "./path.js";
import { Reader } from "./reader.js";
import { sound } from "./sound.js";
import { SCREEN_CM, ask, between, clickCard, deal, gather, hush, layOut, makeCards, middle, moments, mood, pause, put, round, say, settle, show, star } from "./stage.js";

const SURE = 0.97;         // belief needed before it dares to name the card
const FAIR = 0.5;          // less than this after the last shuffle, and it admits it can't tell
const LEAST = 3, MOST = 8; // shuffles

export async function cardTrick() {
  const places = spots(show.aspect), reader = new Reader(places, show.spread, show.aspect, { slide: show.slide });
  const deck = pickDeck(), cards = makeCards(deck), rounds = [], began = performance.now();
  mood("quiet");
  hush();
  await pause(500);
  layOut(cards, places);
  sound.deal();
  await pause(700);
  mood();
  say("Pick one card in your head. Don't tell me which.");
  await ask("I've got one");

  mood("quiet", "centred");
  gather(cards);
  await pause(450);
  await say("Each time, find your card and look right at it until the cards turn over.", 3200);
  hush();

  let layout = null, card = -1, belief = [], lost = 0;
  while (rounds.length + lost < MOST) {
    const middleLooks = await star();
    layout = nextLayout(reader.belief(), layout, places, show.spread);
    await deal(cards, places, layout);
    const upAt = performance.now();
    await pause(LOOK_MS);
    const downAt = performance.now();
    sound.turn();
    gather(cards);
    await pause(520);

    if (settle(middleLooks.at)) reader.recentred();
    const seen = moments(upAt + 150, downAt), atStar = middleLooks.looks();
    if (seen.length < 7) {
      lost++;
      await say("I lost your eyes for a moment. Look at the screen, and we'll do that one again.", 2400);
      hush();
      continue;
    }
    reader.sawThemLookAt([0.5, show.aspect / 2], atStar);
    const thinking = seen.map((s, k) => [s[2], reader.peek(layout, seen.slice(0, k + 1))]);
    reader.sawThemSearch(layout, seen);
    belief = reader.belief();
    card = belief.indexOf(Math.max(...belief.slice(0, 12)));
    rounds.push({ layout, seen, star: atStar, belief, thinking, starAt: middleLooks.at, upAt, downAt, looks: between(middleLooks.at, downAt) });
    if (rounds.length >= LEAST && (belief[card] >= SURE || belief[12] >= 0.9)) break;
    sound.heart();
  }

  show.slide = reader.slide;
  if (!rounds.length || belief[12] >= 0.9) {
    mood("centred");
    cards.forEach((c) => c.remove());
    say(rounds.length ? "I don't think you looked at your card. Look right at it each time and I'll get it."
      : "I kept losing your eyes. Face the screen, with light on your face, and we'll go again.");
    await ask("Go again");
    return { trick: "card", refused: true, score: { rounds: rounds.length } };
  }

  // The reveal.
  const sure = belief[card];
  let truth = card;
  if (sure < FAIR) {
    card = -1;
    truth = await which("You beat me. Which one was it?");
  } else {
    await unmask();
    mood("dark", "reveal");
    if ((await ask("That's my card", "Wrong card")) === 1) truth = await which("Which one was it?");
  }

  reader.learnTruth(truth);
  show.slide = reader.slide;
  const right = truth === card;
  const off = SCREEN_CM * rounds.reduce((sum, r) => {
    const late = r.seen.slice(-6), at = places[r.layout[truth]];
    return sum + Math.hypot(middle(late.map((g) => g[0])) - at[0], middle(late.map((g) => g[1])) - at[1]) / rounds.length;
  }, 0);

  /** A monster eats the cards it has ruled out, least likely first. Then it coughs up yours. */
  async function unmask() {
    const centre = [0.5, show.aspect * 0.42], [x, y] = centre.map((v) => v * innerWidth), last = cards[card];
    const doomed = cards.map((_, i) => i).filter((i) => i !== card).sort((a, b) => belief[a] - belief[b]);
    mood("quiet", "dark", "reveal");
    const glutton = party.bring({ ...party.CUTE.imp, x, y: innerHeight * 1.4, r: innerHeight * 0.1, mouth: "smile", shut: 0, to: { y } });
    sound.deal();
    [...doomed, card].forEach((i, k) => {
      const a = (k / 12) * 2 * Math.PI;
      put(cards[i], [centre[0] + 0.36 * Math.sin(a), centre[1] - 0.185 * Math.cos(a)], { tilt: 24 * Math.sin(a), size: 0.5 });
    });
    const said = say(sure >= SURE ? "I have it." : "You're hard to read, but I think I have it.", 1500);
    sound.drum(3.9);
    await pause(750);
    for (const [k, i] of doomed.entries()) {
      const box = cards[i].getBoundingClientRect();
      Object.assign(glutton, { mouth: "open", gape: 1.15, look: [box.x + box.width / 2, box.y + box.height / 2] });
      put(cards[i], centre, { size: 0.08, tilt: 200 });
      await pause(130);
      cards[i].style.opacity = 0;
      Object.assign(glutton, { mouth: "smile", puff: 0.16 });
      glutton.to.r += innerHeight * 0.0085;
      sound.chomp(k);
      await pause(70);
    }
    const box = last.getBoundingClientRect();
    Object.assign(glutton, { mouth: "flat", look: [box.x + box.width / 2, box.y + box.height / 2] });
    await Promise.all([said, pause(650)]);
    Object.assign(glutton, { mouth: "open", gape: 1.2 }); // and the last one
    put(last, centre, { size: 0.08 });
    await pause(260);
    last.style.opacity = 0;
    Object.assign(glutton, { mouth: "flat", puff: 0.2, look: "you" });
    sound.chomp(12);
    await pause(700);
    Object.assign(glutton, { mouth: "open", gape: 1.4, puff: 0.5 });
    sound.burp();
    await pause(160);
    glutton.leaving = true;
    glutton.to.y = innerHeight * 1.5;
    last.style.opacity = 1;
    put(last, centre, { size: 2.1, up: true });
    party.burst([x, y], { n: 170, power: 1150, size: 14 });
    party.cheer(true);
    sound.reveal();
    say(`Your card is the ${deck[card].name}.`);
    await pause(900);
  }

  /** Turns the cards over so they can point out the real one. */
  async function which(question) {
    party.still();
    mood("choosing");
    say(question);
    cards.forEach((c) => { c.style.opacity = 1; c.style.zIndex = ""; });
    layOut(cards, places);
    return clickCard(cards, card);
  }

  return {
    trick: "card", right,
    verdict: right ? `Got it in ${rounds.length} shuffles` : card < 0 ? "You beat me" : "I got that one wrong",
    why: "The line is where I think you looked. The bars are how sure I was of each card.",
    note: `When the cards turned over, your eyes seemed about ${off.toFixed(1)} cm from your card, on a 16-inch screen.`,
    score: { sure, off, rounds: rounds.length },
    names: deck.map((c) => c.short + c.symbol), reds: deck.map((c) => c.red),
    faces: deck, truth: [truth],
    takes: rounds.map((r, i) => ({
      title: `Shuffle ${i + 1} of ${rounds.length}`, from: r.upAt, to: r.downAt, looks: r.looks,
      set(cards) { cards.forEach((c, k) => put(c, places[r.layout[k]], { up: true })); },
      start: i ? rounds[i - 1].belief : [...Array(12).fill(1 / 12)],
      thinking: r.thinking,
    })),
    run: { deck: deck.map((c) => c.name), truth, guess: card, sure, off, began, rounds: rounds.map(({ looks, thinking, ...r }) => ({ ...r, belief: round(r.belief) })) },
    looks: rounds.flatMap((r) => r.looks),
  };
}
