// Measures the mind reader on simulated people, and draws the charts in the README. Run: node docs/charts.mjs
import { writeFileSync } from "node:fs";
import { game, many } from "../test/player.mjs";
import { random } from "../test/random.mjs";

const OUT = new URL("./", import.meta.url);
const PAPER = "#fffdf8", INK = "#1b1330", SOFT = "#6b6380", GRID = "#ebe5da", QUIET = "#c9c2d3", BLUE = "#2b6bff", RED = "#ff5a3c";
const W = 860, H = 430, L = 70, R = 190, T = 92, B = 62;
const text = (x, y, s, { size = 14, fill = SOFT, anchor = "start", weight = 400 } = {}) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="${weight}">${s}</text>`;
const line = (points, colour, wide = 2) => `<polyline points="${points.map((p) => p.map((v) => v.toFixed(1)).join()).join(" ")}" fill="none" stroke="${colour}" stroke-width="${wide}" stroke-linejoin="round" stroke-linecap="round"/>`;
const dot = ([x, y], colour) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="${colour}" stroke="${PAPER}" stroke-width="2"/>`;
const up = (p) => H - B - p * (H - T - B);
function chart(name, title, under, body, foot) {
  const grid = [0, 0.25, 0.5, 0.75, 1].map((p) => `<path d="M${L} ${up(p)}H${W - R}" stroke="${GRID}"/>${text(L - 10, up(p) + 5, `${100 * p}%`, { anchor: "end" })}`).join("");
  writeFileSync(new URL(name, OUT), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Segoe UI, Helvetica, Arial, sans-serif" role="img" aria-label="${title}">
<rect width="${W}" height="${H}" rx="14" fill="${PAPER}"/>
${text(28, 38, title, { size: 20, fill: INK, weight: 700 })}${text(28, 62, under)}
${grid}${body}${text(L + (W - L - R) / 2, H - 16, foot, { anchor: "middle" })}
</svg>\n`);
}

// ---------- The pipeline ----------
{
  const wide = 188, tall = 92, gap = 32, steps = [ // [column, row, colour, writing, title, line, line]
    [0, 0, INK, "#fff", "Webcam", "30 frames", "a second"], [1, 0, INK, "#fff", "MediaPipe", "478 points on", "your face"],
    [2, 0, BLUE, "#fff", "278 features", "irises, lids, head,", "eye pixels"], [3, 0, BLUE, "#fff", "Kernel regression", "trained on you", "in 25 seconds"],
    [3, 1, "#8f5bff", "#fff", "Drift correction", "you moved,", "so it moves back"], [2, 1, "#8f5bff", "#fff", "Hidden Markov model", "still searching,", "or found it?"],
    [1, 1, RED, INK, "Bayesian posterior", "13 thoughts x", "49 ways to drift"], [0, 1, "#ffe14d", INK, "Your card", "named once it is", "97% sure"],
    [1.5, 2, "#19c08a", INK, "Active learning", "not sure yet? Deals the", "most revealing shuffle"],
  ];
  const x = (c) => 28 + c * (wide + gap), y = (r) => 28 + r * (tall + 48), head = (px, py, turn) => `<path d="M-9-6L0 0L-9 6Z" fill="${SOFT}" transform="translate(${px} ${py}) rotate(${turn})"/>`;
  const arrow = (d, px, py, turn) => `<path d="${d}" fill="none" stroke="${SOFT}" stroke-width="2"/>${head(px, py, turn)}`, mid = (r) => y(r) + tall / 2, loop = 1.5;
  const arrows = [0, 1, 2].map((c) => arrow(`M${x(c) + wide} ${mid(0)}H${x(c + 1) - 8}`, x(c + 1) - 2, mid(0), 0) + arrow(`M${x(c + 1)} ${mid(1)}H${x(c) + wide + 8}`, x(c) + wide + 2, mid(1), 180)).join("")
    + arrow(`M${x(3) + wide / 2} ${y(0) + tall}V${y(1) - 8}`, x(3) + wide / 2, y(1) - 2, 90)
    + arrow(`M${x(1) + 50} ${y(1) + tall}V${mid(2)}H${x(loop) - 8}`, x(loop) - 2, mid(2), 0)
    + arrow(`M${x(loop) + wide} ${mid(2)}H${x(2) + wide - 50}V${y(1) + tall + 8}`, x(2) + wide - 50, y(1) + tall + 2, -90);
  const boxes = steps.map(([c, r, fill, ink, title, a, b]) => `<rect x="${x(c)}" y="${y(r)}" width="${wide}" height="${tall}" rx="16" fill="${fill}"/>${text(x(c) + wide / 2, y(r) + 34, title, { size: 16, fill: ink, anchor: "middle", weight: 700 })}${text(x(c) + wide / 2, y(r) + 56, a, { size: 13, fill: ink, anchor: "middle" })}${text(x(c) + wide / 2, y(r) + 74, b, { size: 13, fill: ink, anchor: "middle" })}`).join("");
  const w = x(3) + wide + 28, h = y(2) + tall + 28;
  writeFileSync(new URL("pipeline.svg", OUT), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="Segoe UI, Helvetica, Arial, sans-serif" role="img" aria-label="The pipeline, from webcam to card"><rect width="${w}" height="${h}" rx="14" fill="${PAPER}"/>${arrows}${boxes}</svg>\n`);
}

// ---------- One game: what it believes after every look ----------
{
  const steps = [];
  let card = 0;
  game(random(5), { miss: 3, moved: 4, watch: (round, belief, theirs) => { card = theirs; steps.push({ round, belief }); } });
  const at = (i) => L + ((i + 1) / steps.length) * (W - L - R), rounds = steps.at(-1).round + 1, each = steps.length / rounds;
  const path = (c) => [[L, up(1 / 12)], ...steps.map((s, i) => [at(i), up(s.belief[c])])];
  const marks = Array.from({ length: rounds }, (_, k) => `${k ? `<path d="M${at(k * each - 1)} ${T - 6}V${H - B}" stroke="${GRID}"/>` : ""}${text((at(k * each - 1) + at((k + 1) * each - 1)) / 2, H - B + 22, `Shuffle ${k + 1}`, { anchor: "middle" })}`).join("");
  const others = Array.from({ length: 12 }, (_, c) => c).filter((c) => c !== card).map((c) => line(path(c), QUIET, 1.5)).join(""), mine = path(card);
  chart("belief.svg", "Watching it make up its mind", "How likely it thinks each of the 12 cards is, after every fifth of a second. One simulated game.",
    marks + others + line(mine, BLUE, 2.5) + dot(mine.at(-1), BLUE)
    + text(W - R + 12, mine.at(-1)[1] + 1, "The card they picked", { fill: INK, weight: 600 }) + text(W - R + 12, mine.at(-1)[1] + 19, `${(100 * steps.at(-1).belief[card]).toFixed(1)}% sure`)
    + text(W - R + 12, up(0) - 4, "The other 11 cards"), "");
  console.log(`one game: ${rounds} shuffles, ${(100 * steps.at(-1).belief[card]).toFixed(1)}% sure`);
}

// ---------- Many games: how far someone can slump before it goes wrong ----------
const N = 500, SLIDES = [0, 2, 4, 6, 8, 10, 12];
{
  const on = SLIDES.map((moved) => many(N, 31, { moved }).right), off = SLIDES.map((moved) => many(N, 31, { moved, joint: false, centred: false }).right);
  const at = (cm) => L + (cm / 12) * (W - L - R), path = (list) => list.map((p, i) => [at(SLIDES[i]), up(p)]);
  const ends = [[on, BLUE, "With drift correction"], [off, RED, "Without it"]];
  chart("drift.svg", "People move. It notices.", `Games won when the player moves after calibration. ${N} simulated games per point.`,
    SLIDES.map((cm) => text(at(cm), H - B + 22, cm, { anchor: "middle" })).join("")
    + `<path d="M${L} ${up(1 / 12)}H${W - R}" stroke="${SOFT}" stroke-width="1.5" stroke-dasharray="6 4"/>`
    + ends.map(([list, colour]) => line(path(list), colour, 2.5) + path(list).map((p) => dot(p, colour)).join("")).join("")
    + ends.map(([list, , name]) => text(W - R + 14, up(list.at(-1)) - (list === off ? 14 : 0), name, { fill: INK, weight: 600 }) + text(W - R + 14, up(list.at(-1)) + (list === off ? 4 : 18), `${(100 * list.at(-1)).toFixed(0)}% at 12 cm`)).join("")
    + text(L + 8, up(1 / 12) - 8, "Pure guessing, 8%"), "How far every gaze reading slides, in cm");
  console.log("with", on.map((p) => (100 * p).toFixed(0)).join(" "), "\nwithout", off.map((p) => (100 * p).toFixed(0)).join(" "));
}

// ---------- The table ----------
for (const [name, how] of [["everything on", {}], ["no star recentring", { centred: false }], ["no joint drift inference", { joint: false }], ["neither", { joint: false, centred: false }], ["random shuffles", { smart: false }]]) {
  console.log(name.padEnd(26), [0, 4, 10].map((moved) => { const g = many(N, 47, { miss: 4, moved, ...how }); return `${moved} cm: ${(100 * g.right).toFixed(0)}% in ${g.rounds.toFixed(1)}`; }).join("   "));
}
for (const miss of [2, 3, 4, 5, 6, 8]) { const g = many(N, 53, { miss }); console.log(`gaze off by ${miss} cm: right ${(100 * g.right).toFixed(0)}%, ${g.rounds.toFixed(1)} shuffles, when sure right ${(100 * g.rightWhenSure).toFixed(0)}%`); }
