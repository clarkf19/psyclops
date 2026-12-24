// Checks that it works out the card a pretend person has in mind. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { nextLayout, pickDeck } from "../public/cards.js";
import { recentre } from "../public/reader.js";
import { spots } from "../public/path.js";
import { ASPECT, many } from "./player.mjs";
import { random } from "./random.mjs";

const EVEN = Array(12).fill(1 / 12);

test("the deck has twelve cards that cannot be mixed up", () => {
  for (let i = 0; i < 200; i++) {
    const deck = pickDeck(random(i));
    assert.equal(deck.length, 12);
    assert.equal(new Set(deck.map((c) => c.rank)).size, 12);
    assert.ok(!(deck.some((c) => c.rank === "6") && deck.some((c) => c.rank === "9")));
  }
});

const pc = (x) => `${(100 * x).toFixed(0)}%`;
const show = (name, g) => console.log(`    ${name}: right ${pc(g.right)} in ${g.rounds.toFixed(1)} shuffles, sure ${pc(g.claims)} of the time and then right ${pc(g.rightWhenSure)}`);

for (const [name, how, atLeast] of [
  ["good tracking, off by 2.4 cm", { miss: 2.4 }, 0.97],
  ["poor tracking, off by 4 cm", { miss: 4 }, 0.94],
  ["bad tracking, off by 6 cm", { miss: 6 }, 0.8],
  ["moved 4 cm since the watch", { miss: 3, moved: 4 }, 0.93],
  ["moved 4 cm, and up-down read 30% too small", { miss: 3, moved: 4, squash: 0.3 }, 0.88],
  ["sat up, so everything is read 10 cm off", { miss: 3, moved: 10 }, 0.93],
  ["loses their card on 3 shuffles in 10", { miss: 3, lost: 0.3 }, 0.93],
  ["stares at a wrong card on 2 shuffles in 10", { miss: 3, wrong: 0.2 }, 0.93],
]) {
  test(`it names the right card: ${name}`, () => {
    const g = many(150, 7, how);
    show(name, g);
    assert.ok(g.right >= atLeast, `right only ${pc(g.right)}`);
    assert.ok(g.rightWhenSure >= 0.93, `when sure it is right only ${pc(g.rightWhenSure)}`);
  });
}

test("it moves the readings back only when someone rests their eyes far from where they should be", () => {
  const r = random(3), at = [0.5, 0.3], around = (x, y, wobble) => Array.from({ length: 14 }, () => [x + wobble * r.bell(), y + wobble * r.bell()]);
  const near = (a, b) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02, `${a} is not ${b}`);
  near(recentre(around(0.41, 0.58, 0.012), at), [-0.09, 0.28]);
  near(recentre(around(0.5, 0.3, 0.012), at, [-0.09, 0.28]), [0, 0]);
  const before = [0.1, 0];
  assert.equal(recentre(around(0.66, 0.33, 0.012), at, before), before, "a small slide");
  assert.equal(recentre(around(0.41, 0.58, 0.15), at, before), before, "eyes that wander");
  assert.equal(recentre(around(0.41, 0.58, 0.012).slice(0, 4), at, before), before, "hardly any looks");
});

test("smart shuffles beat random ones", () => {
  const smart = many(150, 8, { miss: 5 }), plain = many(150, 8, { miss: 5, smart: false });
  show("smart ", smart);
  show("random", plain);
  assert.ok(smart.rounds < plain.rounds && smart.right >= plain.right - 0.02);
});

test("it notices when someone is not looking for a card", () => {
  const g = many(200, 9, { miss: 3, lost: 1 });
  console.log(`    says "no card" with ${pc(g.cheat)} belief, wrongly sure ${pc(g.claims)} of the time`);
  assert.ok(g.cheat > 0.7 && g.claims < 0.06);
});

test("it does not name a card when someone settles on a different one each time", () => {
  const g = many(400, 11, { miss: 3, wrong: 1 });
  console.log(`    says "no card" with ${pc(g.cheat)} belief, wrongly sure ${pc(g.claims)} of the time`);
  assert.ok(g.claims < 0.15); // by luck, some of them do look at one card several times
});

test("every card moves on every shuffle", () => {
  const r = random(10), at = spots(ASPECT);
  let last = nextLayout(EVEN, null, at, [0.08, 0.08], r);
  for (let i = 0; i < 30; i++) {
    const next = nextLayout(EVEN, last, at, [0.08, 0.08], r);
    assert.equal(new Set(next).size, 12);
    assert.ok(next.every((s, c) => s !== last[c]));
    last = next;
  }
});
