// Serves the show on this laptop only, and keeps runs you choose to save. Run: node server.mjs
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
  if (!/^(watch|card|number|lady)$/.test(kind)) return send(res, 400, { error: "Unknown kind of run" });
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

const server = http.createServer(async (req, res) => {
  try {
    // Other websites must not be able to talk to this server.
    if (!HOSTS.includes(req.headers.host)) return send(res, 403, { error: "Not allowed" });
    if (req.headers.origin && !HOSTS.includes(req.headers.origin.replace(/^http:\/\//, ""))) return send(res, 403, { error: "Not allowed" });
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === "/api/ready" && req.method === "GET") return send(res, 200, { ready: true });
    if (url.pathname === "/api/run" && req.method === "POST") return await saveRun(req, res, url.searchParams.get("kind") || "");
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

server.listen(PORT, "127.0.0.1", () => console.log(`The Mind Reader: http://localhost:${PORT}`));
