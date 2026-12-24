// How it knew: plays a trick again, a little faster, with your eyes and its thoughts on show.
import { slideOf } from "./reader.js";
import { $, makeCards, show, wait } from "./stage.js";

const SPEED = 1.5;
const TAIL_MS = 1100; // how long the light behind your eyes lasts
const STAGE = { left: 0.03, top: 0.17, size: 0.6 }; // where the small stage stands, as in style.css

// A copy of the eye on the poster. It looks where you looked, and blinks when you blinked.
const seer = $("eye").cloneNode(true), pupil = seer.querySelector("g");
seer.id = "seer";
pupil.removeAttribute("id");
$("step").before(seer);

/** Plays the takes over and over. Returns a way to stop. */
export function replay({ takes, faces, kind, names, reds = [], truth = [] }) {
  const cards = makeCards(faces, kind), [dx, dy] = slideOf(show.slide), page = $("trail"), pen = page.getContext("2d");
  const heat = new OffscreenCanvas(Math.ceil(innerWidth / 3), Math.ceil(innerHeight / 3)), warm = heat.getContext("2d");
  const left = STAGE.left * innerWidth, top = STAGE.top * innerHeight, wide = STAGE.size * innerWidth, tall = STAGE.size * innerHeight;
  let playing = true, count = 0, warmed = 0, next = 0, from = [0, 0];
  page.width = innerWidth;
  page.height = innerHeight;
  pen.lineCap = "round";
  pen.imageSmoothingQuality = "high";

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

  /** The stage glows where the eyes have rested. */
  function warmUp(line, t) {
    for (; warmed < line.length && line[warmed].t <= t; warmed++) {
      if (line[warmed].t < next) continue; // a few strong strokes look smoother than many faint ones
      next = line[warmed].t + 110;
      const x = ((line[warmed].x - left) / STAGE.size) / 3, y = ((line[warmed].y - top) / STAGE.size) / 3, r = heat.width * 0.062;
      const glow = warm.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, "rgb(255 120 20 / 0.17)");
      glow.addColorStop(1, "rgb(255 120 20 / 0)");
      warm.fillStyle = glow;
      warm.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  }

  /** A beam of light from the drawn eye to the place they looked at, and the path their eyes took. */
  function light(line, t) {
    pen.clearRect(0, 0, page.width, page.height);
    warmUp(line, t);
    pen.save();
    pen.beginPath();
    pen.rect(left, top, wide, tall);
    pen.clip();
    pen.drawImage(heat, left, top, wide, tall);
    const tail = line.filter((p) => p.t <= t && p.t > t - TAIL_MS), head = tail.at(-1);
    for (const [colour, thick] of [["rgb(226 73 44 / 0.28)", 17], ["#c2341d", 8], ["#ffd98a", 3]]) tail.forEach((p, i) => {
      if (!i) return;
      pen.strokeStyle = colour;
      pen.lineWidth = 1 + thick * (1 - (t - p.t) / TAIL_MS) ** 1.5;
      pen.beginPath();
      pen.moveTo(tail[i - 1].x, tail[i - 1].y);
      pen.lineTo(p.x, p.y);
      pen.stroke();
    });
    pen.restore();
    if (!head) return;
    const x = Math.min(left + wide, Math.max(left, head.x)), y = Math.min(top + tall, Math.max(top, head.y)), r = 0.021 * innerWidth;
    const across = x - from[0], down = y - from[1], far = Math.hypot(across, down) || 1, nx = -down / far, ny = across / far;
    const beam = pen.createLinearGradient(...from, x, y);
    beam.addColorStop(0, "rgb(255 214 130 / 0.5)");
    beam.addColorStop(1, "rgb(255 190 80 / 0.22)");
    pen.fillStyle = beam;
    pen.beginPath();
    pen.moveTo(from[0] + 3 * nx, from[1] + 3 * ny);
    pen.lineTo(x + r * nx, y + r * ny);
    pen.arc(x, y, r, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true);
    pen.lineTo(from[0] - 3 * nx, from[1] - 3 * ny);
    pen.fill();
    pen.beginPath();
    pen.arc(x, y, r, 0, 7);
    pen.fillStyle = "rgb(255 205 100 / 0.3)";
    pen.strokeStyle = "#c2341d";
    pen.lineWidth = 3;
    pen.fill();
    pen.stroke();
    pupil.setAttribute("transform", `translate(${(across / far) * 46} ${Math.max(-1, Math.min(1, (y - top) / tall * 2 - 1)) * 26})`);
  }

  async function play(take) {
    $("step").textContent = take.titles?.[0] ?? take.title;
    count = warmed = next = 0;
    warm.clearRect(0, 0, heat.width, heat.height);
    if (!names.length) $("count").textContent = "0";
    if (take.start) think(take.start);
    light([], 0);
    take.set(cards);
    await wait(850);
    const box = seer.getBoundingClientRect();
    from = [box.x + 0.4 * box.width, box.y + box.height / 2];
    const seen = take.looks.filter((l) => l.gaze && !l.blink);
    const line = seen.map((l, i) => { // each point is averaged with its neighbours, to calm the jitter
      const near = seen.slice(Math.max(0, i - 1), i + 2), mean = (d) => near.reduce((a, n) => a + n.gaze[d], 0) / near.length;
      return { t: l.t, x: left + STAGE.size * (mean(0) - dx) * innerWidth, y: top + STAGE.size * (mean(1) - dy) * innerWidth };
    });
    const cues = [
      ...(take.thinking || []).map(([t, belief, slot = 0]) => [t, () => { think(belief, slot); if (take.titles) $("step").textContent = take.titles[slot]; }]),
      ...(take.cues || []).map(([t, act]) => [t, () => { if (act(cards)) $("count").textContent = ++count; }]),
    ];
    const began = performance.now();
    await new Promise((over) => requestAnimationFrame(function frame() {
      if (!playing) return over();
      const t = take.from + (performance.now() - began) * SPEED;
      while (cues.length && cues[0][0] <= t) cues.shift()[1]();
      light(line, t);
      seer.classList.toggle("shut", Boolean(take.looks.findLast((l) => l.t <= t)?.blink));
      if (t < take.to) requestAnimationFrame(frame); else over();
    }));
    seer.classList.remove("shut");
    if (playing) await wait(900);
  }

  (async () => { while (playing) for (const take of takes) if (playing) await play(take); })();
  return () => { playing = false; pen.clearRect(0, 0, page.width, page.height); };
}
