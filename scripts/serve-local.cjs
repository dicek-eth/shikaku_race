#!/usr/bin/env node

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const ROOT = fs.realpathSync(path.resolve(__dirname, ".."));
const FILES = new Set(["index.html", "styles.css", "game.js", "race-options.js", "prefecture-shapes.js"]);
const VENDOR_FILES = new Set(["ffmpeg-core.js", "ffmpeg-core.wasm", "worker.js"]);
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".wasm": "application/wasm" };

function allowedPath(url) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(url, "http://127.0.0.1").pathname);
  } catch {
    return null;
  }
  if (pathname === "/") return "index.html";
  const name = pathname.slice(1);
  if (FILES.has(name)) return name;
  if (/^assets\/flags\/[a-z]{2}\.svg$/.test(name)) return name;
  if (name.startsWith("vendor/ffmpeg/") && VENDOR_FILES.has(name.slice("vendor/ffmpeg/".length))) return name;
  return null;
}

function createServer() {
  return http.createServer(async (request, response) => {
    if (!["GET", "HEAD"].includes(request.method)) {
      response.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    const file = allowedPath(request.url);
    if (!file) {
      response.writeHead(404).end("Not found");
      return;
    }
    try {
      const resolved = await fs.promises.realpath(path.join(ROOT, file));
      if (!resolved.startsWith(ROOT + path.sep)) throw new Error("Outside project");
      const stat = await fs.promises.stat(resolved);
      if (!stat.isFile()) throw new Error("Not a file");
      response.writeHead(200, { "Content-Type": MIME[path.extname(file)] ?? "application/octet-stream",
        "Content-Length": stat.size, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      if (request.method === "HEAD") response.end();
      else fs.createReadStream(resolved).on("error", () => response.destroy()).pipe(response);
    } catch {
      if (!response.headersSent) response.writeHead(404).end("Not found");
      else response.destroy();
    }
  });
}

function parsePort(args) {
  if (args.length === 0) return 4173;
  if (args.length !== 2 || args[0] !== "--port" || !/^\d+$/.test(args[1])) throw new Error("Usage: node scripts/serve-local.cjs [--port 4173]");
  const port = Number(args[1]);
  if (port < 0 || port > 65535) throw new Error("Port must be between 0 and 65535.");
  return port;
}

if (require.main === module) {
  try {
    const server = createServer();
    server.on("error", (error) => { console.error(error.message); process.exitCode = 1; });
    server.listen(parsePort(process.argv.slice(2)), "127.0.0.1", () => {
      console.log(`Shikaku Race: http://127.0.0.1:${server.address().port}/`);
      console.log("Press Ctrl+C to stop.");
    });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { createServer, allowedPath, parsePort };
