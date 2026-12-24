// Serves the show on this laptop only, keeps the score, and keeps whole runs if you choose to save them. Run: node server.mjs
import http from "node:http";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(HERE, "public");
const RUNS = process.env.RUNS_DIR || path.join(HERE, "runs");
const PORT = Number(process.env.PORT || 4311);
const HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
const MAX_RUN_BYTES = 80 * 1024 * 1024;

const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".wasm": "application/wasm", ".task": "application/octet-stream",
};

const send = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
};

async function saveRun(req, res, kind) {
  if (!TRICKS.includes(kind)) return send(res, 400, { error: "Unknown kind of run" });
  const parts = [];
  let size = 0;
  for await (const part of req) {
    if ((size += part.length) > MAX_RUN_BYTES) return send(res, 413, { error: "That run is too big" });
    parts.push(part);
  }
  const text = Buffer.concat(parts).toString("utf8");
  try { JSON.parse(text); } catch { return send(res, 400, { error: "That run is damaged" }); }
  await fs.mkdir(RUNS, { recursive: true });
  const saved = `${new Date().toISOString().replace(/[:.]/g, "-")}-${kind}.json`;
  await fs.writeFile(path.join(RUNS, saved), text, { flag: "wx" });
  send(res, 201, { saved });
}

const TRICKS = ["watch", "card", "number", "lady", "creep", "blast", "stare"], RESULTS = ["right", "wrong", "refused", "earlier"];
const NUMBERS = ["sitting", "sure", "off", "rounds", "hits", "hops", "seconds", "points", "lag", "right", "all"];

/** One line for each game: how it went, but never what the card or number was, and nothing about the eyes. */
async function keepScore(req, res) {
  let text = "", sent;
  for await (const part of req) if ((text += part).length > 2000) return send(res, 413, { error: "That score is too big" });
  try { sent = JSON.parse(text); } catch { sent = null; }
  if (!TRICKS.includes(sent?.trick) || !RESULTS.includes(sent.result)) return send(res, 400, { error: "That is not a score" });
  const score = { at: new Date().toISOString(), trick: sent.trick, result: sent.result };
  for (const name of NUMBERS) if (Number.isFinite(sent[name])) score[name] = Number(sent[name].toFixed(3));
  await fs.mkdir(RUNS, { recursive: true });
  await fs.appendFile(path.join(RUNS, "scores.jsonl"), `${JSON.stringify(score)}\n`);
  send(res, 201, { kept: true });
}

const server = http.createServer(async (req, res) => {
  try {
    // Other websites must not be able to talk to this server.
    if (!HOSTS.includes(req.headers.host)) return send(res, 403, { error: "Not allowed" });
    if (req.headers.origin && !HOSTS.includes(req.headers.origin.replace(/^http:\/\//, ""))) return send(res, 403, { error: "Not allowed" });
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === "/api/ready" && req.method === "GET") return send(res, 200, { ready: true });
    if (url.pathname === "/api/run" && req.method === "POST") return await saveRun(req, res, url.searchParams.get("kind") || "");
    if (url.pathname === "/api/score" && req.method === "POST") return await keepScore(req, res);
    if (req.method !== "GET") return send(res, 405, { error: "Not allowed" });

    const name = url.pathname === "/" ? "index.html" : url.pathname.slice(1), type = TYPES[path.extname(name)];
    if (!type || !/^(lib\/(wasm\/)?)?[a-z_]+\.[a-z]+$/.test(name)) return send(res, 404, { error: "Not found" });
    const body = await fs.readFile(path.join(PUBLIC, name));
    res.writeHead(200, {
      "Content-Type": type, "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'",
    });
    res.end(body);
  } catch (err) {
    if (err.code === "ENOENT") return send(res, 404, { error: "Not found" });
    console.error(err);
    if (!res.headersSent) send(res, 500, { error: "Something went wrong" });
  }
});

server.listen(PORT, "127.0.0.1", () => console.log(`Eyes Only: http://localhost:${PORT}`));
