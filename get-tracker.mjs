// Downloads the face tracker (MediaPipe, Apache-2.0) into public/lib, and checks each file is the genuine one.
// Run: node get-tracker.mjs
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LIB = path.join(path.dirname(fileURLToPath(import.meta.url)), "public", "lib");

const LIBRARY = {
  url: "https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-1.5.0.tgz",
  sha512: "xO/MMBsBGxJAdFMWOh4B95tPC4sP1p7qIYL3M3Is69r/h7/Vc0dfYAj4+MQRXQDG8TwwPzflgldiH/2FGrX6EQ==", // from npm
  keep: ["vision_bundle.mjs", "LICENSE", "wasm/vision_wasm_module_internal.js", "wasm/vision_wasm_module_internal.wasm"],
};
const MODEL = {
  url: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
  sha512: "t/46bEzQVwM4duHt58E1cBbPd6u0Y5G4RNuV9MoGWuBDb7v3hQkD9xI7iEShAyipMLfWl4uATKCp+bJTUirEGw==",
};

async function download({ url, sha512 }) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  const body = Buffer.from(await res.arrayBuffer());
  if (createHash("sha512").update(body).digest("base64") !== sha512) throw new Error(`${url} did not send the expected file`);
  return body;
}

await fs.mkdir(path.join(LIB, "wasm"), { recursive: true });
await fs.writeFile(path.join(LIB, "face_landmarker.task"), await download(MODEL));

const unpacked = path.join(LIB, "unpacked");
await fs.mkdir(unpacked, { recursive: true });
await fs.writeFile(path.join(unpacked, "library.tgz"), await download(LIBRARY));
execFileSync("tar", ["-xzf", "library.tgz", ...LIBRARY.keep.map((f) => `package/${f}`)], { cwd: unpacked });
for (const file of LIBRARY.keep) await fs.rename(path.join(unpacked, "package", file), path.join(LIB, file));
await fs.rm(unpacked, { recursive: true });
console.log("The face tracker is ready.");
