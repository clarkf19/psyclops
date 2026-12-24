// Watches the eyes, away from the main page so the show stays smooth.
import "./hermit.js"; // keep this first
import { FaceLandmarker, FilesetResolver } from "./lib/vision_bundle.mjs";
import { learn, look } from "./gaze.js";

// Points on the face, named from the camera's side. Each eye runs from its left corner to its right corner.
const EYES = [
  { from: 33, to: 133, iris: 468, top: 159, bottom: 145 },
  { from: 362, to: 263, iris: 473, top: 386, bottom: 374 },
];
const HINTS = ["Right", "Left"].flatMap((side) => ["In", "Out", "Up", "Down"].map((way) => `eyeLook${way}${side}`));

const W = 32, H = 16; // size of the little picture taken of each eye
const canvas = new OffscreenCanvas(W * 2, H);
const pen = canvas.getContext("2d", { willReadFrequently: true });

let model = null, clock = 0, corners = null, usuallyOpen = 0;

// The two big files and their sizes. Fetched here first to show how far along they are. The tracker then finds them in the browser's cache.
const BIG = [["./lib/wasm/vision_wasm_module_internal.wasm", 13793942], ["./lib/face_landmarker.task", 3758596]];
async function fetchBig() {
  const done = BIG.map(() => 0);
  return Promise.all(BIG.map(async ([name, size], i) => {
    const res = await fetch(new URL(name, import.meta.url)), parts = [];
    if (!res.ok) throw new Error("The eye tracker could not be downloaded. Reload the page to try again.");
    for (let got = 0, reader = res.body.getReader(); ;) {
      const { done: over, value } = await reader.read();
      if (over) return new Uint8Array(await new Blob(parts).arrayBuffer());
      parts.push(value);
      done[i] = Math.min(1, (got += value.length) / size);
      postMessage({ type: "loading", part: (done[0] + done[1]) / 2 });
    }
  }));
}

const ready = (async () => {
  const [, face] = await fetchBig(), files = await FilesetResolver.forVisionTasks(new URL("./lib/wasm", import.meta.url).href, true);
  return FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: face, delegate: "CPU" },
    runningMode: "VIDEO", numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
  });
})();
ready.then(() => postMessage({ type: "ready" }), (err) => postMessage({ type: "failed", error: String(err?.message || err) }));

onmessage = async ({ data }) => {
  const tracker = await ready;
  if (data.type === "learn") {
    model = null;
    const learned = learn(data.samples, data.aspect);
    if (learned.ok) model = learned;
    const { ok, reason, error, spread, lag, mix, ridge, bins, used } = learned; // the rest is big and stays here
    return postMessage({ type: "learned", learned: { ok, reason, error, spread, lag, mix, ridge, bins, used } });
  }
  const { image, t } = data;
  clock = Math.max(clock + 1, Math.round(t)); // the tracker needs time to keep moving forward
  let seen = null;
  try {
    seen = await read(tracker.detectForVideo(image, clock), image);
  } catch (err) {
    console.error(err); // one bad picture should not stop the show
  }
  image.close();
  if (!seen) corners = null;
  postMessage({ type: "look", t, seen: Boolean(seen), ...seen, gaze: seen && model ? look(model, seen) : null });
};

async function read({ faceLandmarks, faceBlendshapes, facialTransformationMatrixes }, image) {
  const face = faceLandmarks[0];
  if (!face) return null;
  const at = (i) => [face[i].x * image.width, face[i].y * image.height];
  const shapes = Object.fromEntries(faceBlendshapes[0].categories.map((c) => [c.categoryName, c.score]));

  // Where each iris and lid sits, measured against the corners of that eye.
  const e = [];
  for (const { from, to, iris, top, bottom } of EYES) {
    const a = at(from), b = at(to), wide = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const along = [(b[0] - a[0]) / wide, (b[1] - a[1]) / wide], middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const place = (i) => { const p = at(i), x = p[0] - middle[0], y = p[1] - middle[1]; return [(x * along[0] + y * along[1]) / wide, (y * along[0] - x * along[1]) / wide]; };
    e.push(...place(iris), place(top)[1], place(bottom)[1]);
  }
  // A blink is an eye much more shut than usual. Looking down lowers the lids too, but not that far.
  const open = (e[3] - e[2] + e[7] - e[6]) / 2, blink = open < 0.45 * usuallyOpen;
  if (!blink) usuallyOpen += (usuallyOpen ? 0.02 : 1) * (open - usuallyOpen);
  e.push(...HINTS.map((name) => shapes[name] ?? 0));

  const m = facialTransformationMatrixes[0].data, degrees = 180 / Math.PI;
  const right = at(EYES[0].from), left = at(EYES[1].to), apart = Math.hypot(left[0] - right[0], left[1] - right[1]);
  const middle = [(right[0] + left[0]) / 2, (right[1] + left[1]) / 2];
  const h = [
    Math.atan2(m[8], m[10]) * degrees, Math.asin(Math.max(-1, Math.min(1, -m[9]))) * degrees, Math.atan2(m[1], m[5]) * degrees,
    middle[0] / apart, middle[1] / apart, Math.log(apart / image.width),
  ];

  const crop = await photograph(at, image);
  return {
    e, h, crop, p: compare(crop), blink,
    light: crop.reduce((a, v) => a + v, 0) / crop.length,
    close: apart / image.width, middle: [middle[0] / image.width, middle[1] / image.height],
  };
}

/** A small, straightened grey picture of both eyes, side by side. */
async function photograph(at, image) {
  const now = EYES.map(({ from, to }) => [...at(from), ...at(to)]);
  // Steady the frame a little, so jitter in the corners does not look like eye movement.
  const jumped = corners && now.some((c, i) => Math.hypot(c[0] - corners[i][0], c[1] - corners[i][1]) > 0.15 * Math.hypot(c[2] - c[0], c[3] - c[1]));
  corners = !corners || jumped ? now : corners.map((old, i) => old.map((v, k) => v + 0.4 * (now[i][k] - v)));

  // Copy just the part around the eyes. Bringing the whole picture back from the graphics chip is slow.
  const across = corners.flatMap(([ax, , bx]) => [ax, bx]), down = corners.flatMap(([, ay, , by]) => [ay, by]);
  const room = 0.3 * (Math.max(...across) - Math.min(...across));
  const x = Math.floor(Math.min(...across) - room), y = Math.floor(Math.min(...down) - room);
  const part = await createImageBitmap(image, x, y, Math.ceil(Math.max(...across) + room - x), Math.ceil(Math.max(...down) + room - y));

  corners.forEach(([ax, ay, bx, by], i) => {
    const wide = Math.hypot(bx - ax, by - ay), zoom = W / (1.5 * wide), mx = (ax + bx) / 2, my = (ay + by) / 2;
    const cos = (zoom * (bx - ax)) / wide, sin = (zoom * (by - ay)) / wide, cx = W * (i + 0.5), cy = H / 2;
    pen.save();
    pen.beginPath();
    pen.rect(W * i, 0, W, H);
    pen.clip();
    pen.setTransform(cos, -sin, sin, cos, cx - (cos * mx + sin * my), cy - (cos * my - sin * mx));
    pen.drawImage(part, x, y);
    pen.restore();
  });
  part.close();
  const rgba = pen.getImageData(0, 0, W * 2, H).data, grey = new Uint8Array(W * 2 * H);
  for (let i = 0; i < grey.length; i++) grey[i] = 0.299 * rgba[4 * i] + 0.587 * rgba[4 * i + 1] + 0.114 * rgba[4 * i + 2];
  return grey;
}

/** Shrinks each eye to 16 x 8 and evens out the light. */
function compare(grey) {
  const out = [];
  for (const eye of [0, 1]) {
    const small = [];
    for (let y = 0; y < H; y += 2) for (let x = eye * W; x < (eye + 1) * W; x += 2) {
      const i = y * W * 2 + x;
      small.push((grey[i] + grey[i + 1] + grey[i + W * 2] + grey[i + W * 2 + 1]) / 4);
    }
    const mean = small.reduce((a, v) => a + v, 0) / small.length;
    const spread = Math.sqrt(small.reduce((a, v) => a + (v - mean) ** 2, 0) / small.length);
    out.push(...small.map((v) => (v - mean) / Math.max(spread, 8)));
  }
  return out;
}
