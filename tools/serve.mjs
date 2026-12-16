import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
const prefix = process.env.PAGES === "1" ? "/One-Shot" : "";
const mime = {
  ".js": "application/javascript",
  ".css": "text/css",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".html": "text/html",
  ".glb": "model/gltf-binary",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};
createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === prefix) {
    res.writeHead(301, { Location: prefix + "/" });
    return res.end();
  }
  try {
    if (!url.pathname.startsWith(prefix + "/")) throw Error();
    const file = resolve(
      "out",
      decodeURIComponent(url.pathname.slice(prefix.length + 1)) || "index.html",
    );
    if (!file.startsWith(resolve("out") + "/")) throw Error();
    const data = await readFile(file);
    res.setHeader(
      "Content-Type",
      mime[extname(file)] || "application/octet-stream",
    );
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(Number(process.env.PORT || 3000), "0.0.0.0");
