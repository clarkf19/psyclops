// Trick three: find the Queen. She never lies still, and she runs when your eyes come near, so only the other people in the room can see her.
import { shuffled } from "./cards.js";
import { Lady } from "./lady.js";
import * as party from "./party.js";
import { spots } from "./path.js";
import { sound } from "./sound.js";
import { between, clickCard, deal, gather, hush, makeCards, mood, onLook, paint, pause, put, say, show, steady, unlessStopped } from "./stage.js";

const HUNT_MS = 20000;
const RANKS = [["A", "Ace"], ...["2", "3", "4", "5", "7", "8", "9", "10"].map((r) => [r, r]), ["J", "Jack"], ["Q", "Queen"], ["K", "King"]];
// All hearts. A black card turning red would be easy to spot from the corner of your eye.
const HEARTS = RANKS.map(([short, rank]) => ({ short, symbol: "\u2665", name: `${rank} of Hearts`, red: true }));
const QUEEN = 10, HEARTS_RED = [party.C.pink, "#fff", party.C.sun];

export async function ladyTrick() {
  const places = spots(show.aspect), began = performance.now();
  mood("quiet", "reveal");
  hush();
  const [portrait] = makeCards([HEARTS[QUEEN]]);
  put(portrait, [0.5, show.aspect * 0.42], { size: 1.9 });
  sound.deal();
  await pause(600);
  portrait.classList.add("up");
  party.burst(portrait, { n: 60, tints: HEARTS_RED, hearts: true, power: 760, size: 13 });
  sound.turn();
  await say("This is the Queen of Hearts.", 1800);
  await say("She will be on the table, face up. Find her, then press Space.", 3000);
  hush();
  gather([portrait]);
  await pause(500);
  party.still();

  // faces[i] is the card lying at place i. Cards never move here. They only change faces.
  // She starts in a corner, because everyone starts by looking at the middle.
  const corner = shuffled([0, 3, 8, 11])[0], faces = shuffled(HEARTS.filter((_, i) => i !== QUEEN)).toSpliced(corner, 0, HEARTS[QUEEN]);
  const cards = makeCards(faces, "small"), start = [...faces];
  mood("quiet", "hunting");
  await pause(300);
  await deal(cards, places, places.map((_, i) => i));

  const from = performance.now(), hops = []; // hops holds every change on the table. `lady` marks hers, `ran` the ones your eyes caused.
  let eyes = [0.5, show.aspect / 2];
  const lady = new Lady(places, corner);
  const off = onLook((l) => {
    if (l.gaze && !l.blink) eyes = steady(l.gaze); // she keeps moving while they blink
    const old = lady.at, to = lady.look(l.t, eyes);
    if (to < 0) return;
    const [a, b] = lady.decoys(eyes, old), t = performance.now();
    if (b !== undefined) {
      [faces[a], faces[b]] = [faces[b], faces[a]];
      swap(cards, faces, a, b, 90);
      hops.push({ t, from: a, to: b });
    }
    [faces[old], faces[to]] = [faces[to], faces[old]];
    const close = Math.hypot(places[old][0] - eyes[0], places[old][1] - eyes[1]) < 0.13;
    swap(cards, faces, old, to, close ? 0 : 90);
    hops.push({ t, from: old, to, lady: true, ran: lady.ran });
  });
  let key;
  const found = await unlessStopped(Promise.race([
    new Promise((r) => { key = (e) => (e.type === "click" ? !e.target.closest("#sound") : e.key === " " || e.key === "Enter") && r(true); addEventListener("keydown", key); addEventListener("click", key); }),
    pause(HUNT_MS).then(() => false),
  ])).finally(() => { off(); removeEventListener("keydown", key); removeEventListener("click", key); });
  const to = performance.now(), looks = between(from, to);

  // They point to where they saw her.
  mood("choosing", "reveal");
  sound.turn();
  cards.forEach((c, i) => put(c, [places[i][0] * 0.8 + 0.1, places[i][1] * 0.82 - show.aspect * 0.005], { size: 0.84, up: false }));
  say(found ? "Where is she? Click her card." : "Time's up. Where is she? Click a card.");
  const picked = await clickCard(cards), caught = picked === lady.at;
  mood("quiet", "dark", "reveal");
  cards[picked].classList.add("up");
  sound.turn();
  await pause(700);
  const petals = () => party.burst(cards[lady.at], { n: 110, tints: HEARTS_RED, hearts: true, power: 1000, size: 15 });
  if (caught) {
    cards[picked].classList.add("lady");
    petals();
    sound.reveal();
    await say("You caught her. You're quicker than I am.", 2200);
  } else {
    sound.no();
    await say(`No, that's the ${faces[picked].name}.`, 1700);
    cards[lady.at].classList.add("up", "lady");
    petals();
    sound.reveal();
    await say("She's here. She was on the table the whole time.", 2600);
  }
  hush();

  const seconds = Math.round((to - from) / 1000), moves = hops.filter((h) => h.lady).length, ran = hops.filter((h) => h.ran).length;
  let table = [], plays = 0; // who lies where during the replay, and how often it has run
  return {
    trick: "lady", right: !caught,
    verdict: caught ? "You caught her" : `She moved ${moves} times`,
    why: "The line is where I think you looked. The gold card is the Queen.",
    note: `In ${seconds} seconds she moved ${moves} times, and ${ran} of those were to get away from your eyes.`,
    score: { hops: moves, seconds },
    names: [], faces: start, kind: "small",
    takes: [{
      title: "Watch her run", from, to, looks,
      set(cards) {
        table = [...start];
        plays++;
        cards.forEach((c, i) => { paint(c, table[i]); put(c, places[i], { up: true }); c.classList.toggle("lady", i === corner); });
      },
      cues: hops.map((h) => [h.t, (cards) => {
        [table[h.from], table[h.to]] = [table[h.to], table[h.from]];
        swap(cards, table, h.from, h.to, 0);
        if (!h.lady) return false; // only her own moves are counted
        cards[h.from].classList.remove("lady");
        cards[h.to].classList.add("lady");
        if (plays === 1 && h.ran) sound.vanish(); // it repeats, and that would soon be annoying
        return true;
      }]),
    }],
    run: { start: start.map((f) => f.name), hops, found, picked, at: lady.at, caught, began, from, to },
    looks,
  };
}

/** Two cards trade faces, quickly and quietly. */
function swap(cards, faces, a, b, ms) {
  const change = () => [a, b].forEach((i) => paint(cards[i], faces[i]));
  if (!ms) return change();
  for (const i of [a, b]) cards[i].querySelector(".front").animate([{ color: "transparent", offset: 0.5 }], { duration: ms });
  setTimeout(change, ms / 2);
}
