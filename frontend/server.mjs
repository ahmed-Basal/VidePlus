import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "out");
const OUT_DIR_PREFIX = OUT_DIR.endsWith(path.sep) ? OUT_DIR : `${OUT_DIR}${path.sep}`;
const PORT = Number(process.env.PORT || process.env.WEBSITES_PORT || 8080);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

const COMPRESSIBLE = new Set([".html", ".js", ".mjs", ".css", ".json", ".svg", ".txt"]);

function resolveFile(urlPathname) {
  let pathname;
  try {
    pathname = decodeURIComponent(urlPathname);
  } catch {
    return null;
  }

  // Rewrite dynamic SPA routes to their exported static shells
  if (/^\/watch\/\d+\/?$/.test(pathname)) {
    return path.join(OUT_DIR, "watch", "index.html");
  }
  if (/^\/studio\/edit\/\d+\/?$/.test(pathname)) {
    return path.join(OUT_DIR, "studio", "edit", "index.html");
  }
  if (/^\/channel\/[^/]+\/?$/.test(pathname) || /^\/@[^/]+\/?$/.test(pathname)) {
    return path.join(OUT_DIR, "channel", "index.html");
  }
  if (/^\/workspace\/\d+\/?$/.test(pathname)) {
    return path.join(OUT_DIR, "workspace", "index.html");
  }
  if (/^\/invite\/[^/]+\/?$/.test(pathname)) {
    return path.join(OUT_DIR, "invite", "index.html");
  }
  if (/^\/certificate\/[^/]+\/?$/.test(pathname)) {
    return path.join(OUT_DIR, "certificate", "index.html");
  }

  const normalized = path.posix.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, "");
  const cleanRel = normalized.replace(/^\/+/, "");
  const fullPath = path.resolve(OUT_DIR, cleanRel);

  // Prevent directory traversal outside OUT_DIR (including sibling prefix dirs like out-backup)
  if (fullPath !== OUT_DIR && !fullPath.startsWith(OUT_DIR_PREFIX)) return null;

  if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
    return fullPath;
  }

  const dirIndex = path.join(fullPath, "index.html");
  if (fs.existsSync(dirIndex) && fs.statSync(dirIndex).isFile()) {
    return dirIndex;
  }

  const htmlFile = `${fullPath}.html`;
  if (fs.existsSync(htmlFile) && fs.statSync(htmlFile).isFile()) {
    return htmlFile;
  }

  return null;
}

const server = http.createServer((req, res) => {
  const method = req.method || "GET";
  if (method !== "GET" && method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain" });
    res.end("Method Not Allowed");
    return;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain" });
    res.end("Bad Request");
    return;
  }
  if (parsedUrl.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "Healthy", app: "VidPulse.Web", hosting: "Azure App Service Free" }));
    return;
  }

  let filePath = resolveFile(parsedUrl.pathname);
  let statusCode = 200;

  if (!filePath) {
    const notFound = path.join(OUT_DIR, "404.html");
    const fallback = path.join(OUT_DIR, "index.html");
    if (fs.existsSync(notFound)) {
      filePath = notFound;
      statusCode = 404;
    } else if (fs.existsSync(fallback)) {
      filePath = fallback;
      statusCode = 200;
    } else {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not Found");
      return;
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  const isImmutable = parsedUrl.pathname.startsWith("/_next/static/");
  const headers = {
    "Content-Type": contentType,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Cache-Control": isImmutable ? "public, max-age=31536000, immutable" : "no-cache",
  };

  if (method === "HEAD") {
    res.writeHead(statusCode, headers);
    res.end();
    return;
  }

  const acceptEncoding = String(req.headers["accept-encoding"] || "");
  const shouldGzip = COMPRESSIBLE.has(ext) && acceptEncoding.includes("gzip");

  const readStream = fs.createReadStream(filePath);
  readStream.on("error", () => {
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "text/plain" });
    }
    res.end("Internal Server Error");
  });

  if (shouldGzip) {
    headers["Content-Encoding"] = "gzip";
    headers["Vary"] = "Accept-Encoding";
    res.writeHead(statusCode, headers);
    const gzip = zlib.createGzip();
    gzip.on("error", () => {
      if (!res.writableEnded) res.end();
    });
    readStream.pipe(gzip).pipe(res);
  } else {
    res.writeHead(statusCode, headers);
    readStream.pipe(res);
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`VidPulse.Web static server listening on port ${PORT}`);
});
