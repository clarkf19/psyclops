// Checks that it works out the card a pretend person has in mind. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { LOOK_MS, nextLayout, pickDeck } from "../public/cards.js";
import { MOMENT_MS, Reader, expectedSpread, recentre } from "../public/reader.js";
import { spots } from "../public/path.js";
import { random } from "./random.mjs";

const ASPECT = 0.625, SCREEN_CM = 34.5, EVEN = Array(12).fill(1 / 12), MOMENTS = Math.floor((LOOK_MS - 150) / MOMENT_MS);

test("the deck has twelve cards that cannot be mixed up", () => {
  for (let i = 0; i < 200; i++) {
    const deck = pickDeck(random(i));
    assert.equal(deck.length, 12);
    assert.equal(new Set(deck.map((c) => c.rank)).size, 12);
    assert.ok(!(deck.some((c) => c.rank === "6") && deck.some((c) => c.rank === "9")));
  }
});

/**
 * One pretend game. The eyes search, land on the card after about 1.7 s, and sometimes glance off.
 * It expects the usual spread, whatever the real one is.
 * miss: how far off the eye reading is on average. moved: how far it has slid since the watch.
 * squash: up-down movement read as smaller than it was. lost: share of shuffles where they never find the card.
 * wrong: share of shuffles where they settle on some other card.
 */
function game(r, { miss = 3, moved = 0, squash = 0, lost = 0.05, wrong = 0, smart = true, most = 8 }) {
  const at = spots(ASPECT), s = miss / SCREEN_CM / 1.2533, spread = expectedSpread([0.025, 0.025]), card = Math.floor(r() * 12);
  const angle = r() * 6.28, slid = [Math.cos(angle), Math.sin(angle)].map((v) => (v * moved) / SCREEN_CM);
  const read = (p, bad) => [p[0] + slid[0] + bad[0] + 0.5 * s * r.bell(), ASPECT / 2 + (p[1] - ASPECT / 2) * (1 - squash) + slid[1] + bad[1] + 0.5 * s * r.bell()];
  const badness = () => [0.85 * s * r.bell(), 0.85 * s * r.bell()];
  const reader = new Reader(at, spread, ASPECT);
  let layout = null, round = 0, top = 0, back = [0, 0];
  const put = (looks) => looks.map((l) => l.map((v, d) => v - back[d]));
  while (round < most) {
    const middle = badness();
    const star = Array.from({ length: 12 }, () => read([0.5, ASPECT / 2], middle)), now = recentre(star, [0.5, ASPECT / 2], back);
    if (now !== back) { back = now; reader.recentred(); }
    reader.sawThemLookAt([0.5, ASPECT / 2], put(star.slice(0, 3)));
    layout = nextLayout(reader.belief(), layout, at, spread, r, smart ? 400 : 1);
    const bad = at.map(badness), theirs = r() < wrong ? Math.floor(r() * 12) : card, findAt = r() < lost ? 99 : 2 + Math.floor(-Math.log(1 - r()) * 7), looks = [];
    for (let k = 0, where = Math.floor(r() * 12); k < MOMENTS; k++) {
      if (k >= findAt) where = r() < 0.06 ? Math.floor(r() * 12) : layout[theirs];
      else if (k % 2 === 0) where = Math.floor(r() * 12);
      looks.push(read(at[where], bad[where]));
    }
    reader.sawThemSearch(layout, put(looks));
    round++;
    top = Math.max(...reader.belief().slice(0, 12));
    if (round >= 3 && (top >= 0.97 || reader.belief()[12] > 0.9)) break;
  }
  return { right: reader.belief().indexOf(top) === card, rounds: round, sure: top, cheat: reader.belief()[12] };
}

function many(n, seed, how) {
  const r = random(seed), all = Array.from({ length: n }, () => game(r, how));
  const mean = (f) => all.reduce((a, g) => a + Number(f(g)), 0) / n;
  const claimed = all.filter((g) => g.sure >= 0.97);
  return { right: mean((g) => g.right), rounds: mean((g) => g.rounds), sure: mean((g) => g.sure), cheat: mean((g) => g.cheat),
    claims: claimed.length / n, rightWhenSure: claimed.filter((g) => g.right).length / Math.max(1, claimed.length) };
}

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
