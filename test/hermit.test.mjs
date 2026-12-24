// Checks that the eye tracker can only reach this website. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";

test("nothing is sent to another website", async () => {
  const sent = [];
  globalThis.self = Object.assign(globalThis, {
    location: new URL("https://example.test/eyes-only/worker.js"),
    fetch: async (url) => { sent.push(String(url?.url ?? url)); return new Response("ok"); },
    XMLHttpRequest: class { open(how, url) { sent.push(String(url)); } },
  });
  await import("../public/hermit.js");
  for (const url of ["https://odml.pa.googleapis.com/v1/log", new URL("https://example.com/"), new Request("https://example.com/", { method: "POST" }), "//example.com/a"]) {
    assert.equal((await fetch(url)).status, 204);
    assert.throws(() => new XMLHttpRequest().open("POST", url.url ?? url));
  }
  assert.deepEqual(sent, []);
  await fetch("./lib/face_landmarker.task");
  await fetch(new URL("https://example.test/eyes-only/a.wasm"));
  new XMLHttpRequest().open("GET", "lib/a.js");
  assert.equal(sent.length, 3);
});
