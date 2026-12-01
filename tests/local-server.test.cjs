const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");
const { createServer, allowedPath, parsePort } = require("../scripts/serve-local.cjs");

test("only public game files are allowed", () => {
  assert.equal(allowedPath("/"), "index.html");
  assert.equal(allowedPath("/assets/flags/jp.svg"), "assets/flags/jp.svg");
  assert.equal(allowedPath("/vendor/ffmpeg/ffmpeg-core.wasm"), "vendor/ffmpeg/ffmpeg-core.wasm");
  for (const input of ["/.git/config", "/automation/manifest.json", "/assets/flags/../.env", "/%2e%2e/.env", "/%00"]) {
    assert.equal(allowedPath(input), null);
  }
  assert.equal(parsePort([]), 4173);
  assert.equal(parsePort(["--port", "0"]), 0);
  assert.throws(() => parsePort(["--port", "65536"]), /Port/);
  assert.throws(() => parsePort(["--host", "0.0.0.0"]), /Usage/);
});

test("server binds locally and serves modules and flag assets", async (t) => {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const html = await fetch(base + "/");
  assert.equal(html.status, 200);
  assert.match(await html.text(), /Shikaku Race/);
  const script = await fetch(base + "/game.js");
  assert.match(script.headers.get("content-type"), /javascript/);
  assert.equal((await fetch(base + "/assets/flags/jp.svg")).status, 200);
  assert.equal((await fetch(base + "/.git/config")).status, 404);
  assert.equal((await fetch(base + "/game.js", { method: "POST" })).status, 405);
});
