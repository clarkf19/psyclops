// Checks that the server only talks to this laptop, and saves runs safely. Run: node --test
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = 4377, HOST = `localhost:${PORT}`;
let server, folder, runs;

/** fetch() tidies paths and hides the Host header, so this sends exactly what it is told to. */
function ask(url, { method = "GET", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: url, method, headers: { host: HOST, ...headers } }, async (res) => {
      const parts = [];
      for await (const part of res) parts.push(part);
      resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(parts).toString() });
    });
    req.on("error", reject);
    req.end(body);
  });
}

before(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), "mind-reader-"));
  runs = path.join(folder, "runs");
  server = spawn(process.execPath, [fileURLToPath(new URL("../server.mjs", import.meta.url))], { env: { ...process.env, PORT, RUNS_DIR: runs } });
  await new Promise((resolve, reject) => { server.stdout.once("data", resolve); server.once("exit", () => reject(new Error("the server stopped"))); });
});
after(async () => {
  server.kill();
  await fs.rm(folder, { recursive: true });
});

test("it serves the show", async () => {
  const page = await ask("/");
  assert.equal(page.status, 200);
  assert.match(page.text, /The Mind Reader/);
  assert.match(page.headers["content-security-policy"], /default-src 'self'/);
  for (const file of ["/app.js", "/worker.js", "/style.css"]) assert.equal((await ask(file)).status, 200, file);
});

test("other websites and other files are refused", async () => {
  assert.equal((await ask("/", { headers: { host: "evil.example" } })).status, 403);
  assert.equal((await ask("/api/run?kind=game", { method: "POST", headers: { origin: "https://evil.example" }, body: "{}" })).status, 403);
  for (const file of ["/../server.mjs", "/..%2Fserver.mjs", "/lib/../../server.mjs", "/lib/..%2f..%2fpackage.json", "/.gitignore", "/runs", "/nothing.js"]) assert.equal((await ask(file)).status, 404, file);
  assert.equal((await ask("/", { method: "DELETE" })).status, 405);
});

test("it saves a run, and refuses damaged ones", async () => {
  const post = (kind, body) => ask(`/api/run?kind=${kind}`, { method: "POST", headers: { origin: `http://${HOST}` }, body });
  assert.equal((await post("..%2Fgame", "{}")).status, 400);
  assert.equal((await post("game", "not a run")).status, 400);
  await assert.rejects(fs.readdir(runs)); // nothing has been written yet
  const { saved } = JSON.parse((await post("game", '{"right":true}')).text);
  assert.match(saved, /-game\.json$/);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(runs, saved), "utf8")), { right: true });
});
