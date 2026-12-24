// How it knew: plays a trick again, a little faster, with your eyes and its thoughts on show.
import { slideOf } from "./reader.js";
import { $, makeCards, show, wait } from "./stage.js";

const SPEED = 1.5;
const TAIL_MS = 1100; // how long the line behind your eyes lasts

/** Plays the takes over and over. Returns a way to stop. */
export function replay({ takes, faces, kind, names, reds = [], truth = [] }) {
  const cards = makeCards(faces, kind), [dx, dy] = slideOf(show.slide), page = $("trail"), pen = page.getContext("2d");
  const strip = $("strip").getContext("2d"), picture = strip.createImageData(64, 16);
  let playing = true, count = 0;
  page.width = innerWidth;
  page.height = innerHeight;
  pen.lineCap = "round";
  pen.strokeStyle = pen.fillStyle = "#1c5650";

  const rows = names.map((name, i) => {
    const row = document.createElement("li"), label = document.createElement("b"), bar = document.createElement("i");
    label.textContent = name;
    label.className = reds[i] ? "red" : "";
    row.append(label, bar);
    return row;
  });
  $("bars").replaceChildren(...rows);
  $("count").textContent = names.length ? "" : "0";

  function think(belief, slot = 0) {
    rows.forEach((row, i) => {
      row.style.setProperty("--sure", belief[i]);
      row.classList.toggle("yours", i === truth[slot]);
    });
  }

  /** A line that follows the eyes, thick where they are now and thin where they were. */
  function trail(line, t) {
    pen.clearRect(0, 0, page.width, page.height);
    const tail = line.filter((p) => p.t <= t && p.t > t - TAIL_MS);
    tail.forEach((p, i) => {
      if (!i) return;
      pen.lineWidth = 3 + 17 * (1 - (t - p.t) / TAIL_MS) ** 1.5;
      pen.beginPath();
      pen.moveTo(tail[i - 1].x, tail[i - 1].y);
      pen.lineTo(p.x, p.y);
      pen.stroke();
    });
    const head = tail.at(-1);
    if (!head) return;
    pen.beginPath();
    pen.arc(head.x, head.y, 17, 0, 7);
    pen.fill();
  }

  /** The little picture of both eyes that it works from. */
  function eyes(look) {
    if (!look?.crop) return;
    look.crop.forEach((v, i) => picture.data.set([v, 0.95 * v, 0.86 * v, 255], 4 * i));
    strip.putImageData(picture, 0, 0);
  }

  async function play(take) {
    $("step").textContent = take.titles?.[0] ?? take.title;
    count = 0;
    if (!names.length) $("count").textContent = "0";
    if (take.start) think(take.start);
    trail([], 0);
    take.set(cards);
    await wait(850);
    const seen = take.looks.filter((l) => l.gaze && !l.blink);
    const line = seen.map((l, i) => { // each point is averaged with its neighbours, to calm the jitter
      const near = seen.slice(Math.max(0, i - 1), i + 2), mean = (d) => near.reduce((a, n) => a + n.gaze[d], 0) / near.length;
      return { t: l.t, x: (mean(0) - dx) * innerWidth, y: (mean(1) - dy) * innerWidth };
    });
    const cues = [
      ...(take.thinking || []).map(([t, belief, slot = 0]) => [t, () => { think(belief, slot); if (take.titles) $("step").textContent = take.titles[slot]; }]),
      ...(take.cues || []).map(([t, act]) => [t, () => { act(cards); $("count").textContent = ++count; }]),
    ];
    const began = performance.now();
    await new Promise((over) => requestAnimationFrame(function frame() {
      if (!playing) return over();
      const t = take.from + (performance.now() - began) * SPEED;
      while (cues.length && cues[0][0] <= t) cues.shift()[1]();
      trail(line, t);
      eyes(take.looks.findLast((l) => l.t <= t));
      if (t < take.to) requestAnimationFrame(frame); else over();
    }));
    if (playing) await wait(900);
  }

  (async () => { while (playing) for (const take of takes) if (playing) await play(take); })();
  return () => { playing = false; trail([], 0); };
}
