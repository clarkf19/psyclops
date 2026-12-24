// Plays the card game with pretend people, without a screen. Used by the tests and by docs/charts.mjs.
import { LOOK_MS, nextLayout } from "../public/cards.js";
import { MOMENT_MS, Reader, expectedSpread, recentre } from "../public/reader.js";
import { spots } from "../public/path.js";
import { random } from "./random.mjs";

export const ASPECT = 0.625, SCREEN_CM = 34.5;
const MOMENTS = Math.floor((LOOK_MS - 150) / MOMENT_MS);

/**
 * One pretend game. The eyes search, land on the card after about 1.7 s, and sometimes glance off.
 * It expects the usual spread, whatever the real one is.
 * miss: how far off the eye reading is on average. moved: how far it has slid since the watch.
 * squash: up-down movement read as smaller than it was. lost: share of shuffles where they never find the card.
 * joint and centred: whether it works out the slide together with the card, and whether the star moves the readings back.
 * wrong: share of shuffles where they settle on some other card.
 */
export function game(r, { miss = 3, moved = 0, squash = 0, lost = 0.05, wrong = 0, smart = true, most = 8, joint = true, centred = true, watch = null }) {
  const at = spots(ASPECT), s = miss / SCREEN_CM / 1.2533, spread = expectedSpread([0.025, 0.025]), card = Math.floor(r() * 12);
  const angle = r() * 6.28, slid = [Math.cos(angle), Math.sin(angle)].map((v) => (v * moved) / SCREEN_CM);
  const read = (p, bad) => [p[0] + slid[0] + bad[0] + 0.5 * s * r.bell(), ASPECT / 2 + (p[1] - ASPECT / 2) * (1 - squash) + slid[1] + bad[1] + 0.5 * s * r.bell()];
  const badness = () => [0.85 * s * r.bell(), 0.85 * s * r.bell()];
  const reader = new Reader(at, spread, ASPECT);
  if (!joint) { reader.weigh = () => {}; reader.slide = reader.slide.map((_, s, all) => Number(s === all.length >> 1)); } // the middle one is no slide
  let layout = null, round = 0, top = 0, back = [0, 0];
  const put = (looks) => looks.map((l) => l.map((v, d) => v - back[d]));
  while (round < most) {
    const middle = badness();
    const star = Array.from({ length: 12 }, () => read([0.5, ASPECT / 2], middle)), now = !centred ? back : recentre(star, [0.5, ASPECT / 2], back);
    if (now !== back) { back = now; reader.recentred(); }
    reader.sawThemLookAt([0.5, ASPECT / 2], put(star.slice(0, 3)));
    layout = nextLayout(reader.belief(), layout, at, spread, r, smart ? 400 : 1);
    const bad = at.map(badness), theirs = r() < wrong ? Math.floor(r() * 12) : card, findAt = r() < lost ? 99 : 2 + Math.floor(-Math.log(1 - r()) * 7), looks = [];
    for (let k = 0, where = Math.floor(r() * 12); k < MOMENTS; k++) {
      if (k >= findAt) where = r() < 0.06 ? Math.floor(r() * 12) : layout[theirs];
      else if (k % 2 === 0) where = Math.floor(r() * 12);
      looks.push(read(at[where], bad[where]));
    }
    if (watch) for (let k = 1; k <= looks.length; k++) watch(round, reader.peek(layout, put(looks.slice(0, k))), card);
    reader.sawThemSearch(layout, put(looks));
    round++;
    top = Math.max(...reader.belief().slice(0, 12));
    if (round >= 3 && (top >= 0.97 || reader.belief()[12] > 0.9)) break;
  }
  return { right: reader.belief().indexOf(top) === card, rounds: round, sure: top, cheat: reader.belief()[12] };
}

export function many(n, seed, how) {
  const r = random(seed), all = Array.from({ length: n }, () => game(r, how));
  const mean = (f) => all.reduce((a, g) => a + Number(f(g)), 0) / n;
  const claimed = all.filter((g) => g.sure >= 0.97);
  return { right: mean((g) => g.right), rounds: mean((g) => g.rounds), sure: mean((g) => g.sure), cheat: mean((g) => g.cheat),
    claims: claimed.length / n, rightWhenSure: claimed.filter((g) => g.right).length / Math.max(1, claimed.length) };
}
