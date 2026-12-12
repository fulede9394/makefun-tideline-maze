// Tiny static server for playing TIDELINE locally: `node serve.ts`
// then open http://localhost:8080 (add ?seed=7 for another city).

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const gameRoot = join(dirname(fileURLToPath(import.meta.url)), "game");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".json": "application/json",
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const rel = normalize(url.pathname === "/" ? "index.html" : url.pathname.slice(1));
  if (rel.startsWith("..")) {
    res.writeHead(403).end("no");
    return;
  }
  try {
    const body = await readFile(join(gameRoot, rel));
    res.writeHead(200, { "content-type": TYPES[extname(rel)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
});

server.listen(8080, () => {
  console.log("TIDELINE at http://localhost:8080");
});
