// Tiny static server for the TokenizeArt42 minting website (no dependencies).
//
//   node website/server.js        (or: cd deployment && npm run website)
//   then open http://localhost:4242
//
// It serves:
//   /                          -> website/ (index.html, app.js, style.css)
//   /vendor/ethers.umd.min.js  -> the ethers.js browser bundle from node_modules
//   /data/deployments/<f>.json -> deployment/deployments/<f>.json (contract addresses)
//   /data/ipfs-cids.json       -> mint/ipfs-cids.json (metadata URI used to mint)
//
// The page reads the deployment records produced by scripts/deploy.js, so it
// always targets the contracts that were actually deployed, without any
// hard-coded address. MetaMask needs the page to be served over http(s)
// (not opened as a file://), which is why this server exists.
//
// Security: it only listens on 127.0.0.1 and only serves the whitelisted files
// above (no directory listing, no path traversal, nothing from .env).

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT) || 4242;
const HOST = "127.0.0.1";

const REPO_ROOT = path.join(__dirname, "..");
const WEBSITE_DIR = __dirname;
const DEPLOYMENTS_DIR = path.join(REPO_ROOT, "deployment", "deployments");
const ETHERS_BUNDLE = path.join(REPO_ROOT, "node_modules", "ethers", "dist", "ethers.umd.min.js");
const IPFS_CIDS = path.join(REPO_ROOT, "mint", "ipfs-cids.json");

const WEBSITE_FILES = new Set(["index.html", "app.js", "style.css", "favicon.svg"]);

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

/** Maps a URL path to a file on disk, or null if it is not allowed. */
function resolveRequestPath(urlPath) {
  if (urlPath === "/") return path.join(WEBSITE_DIR, "index.html");
  if (urlPath === "/vendor/ethers.umd.min.js") return ETHERS_BUNDLE;
  if (urlPath === "/data/ipfs-cids.json") return IPFS_CIDS;

  const deploymentMatch = urlPath.match(/^\/data\/deployments\/([A-Za-z0-9.]+\.json)$/);
  if (deploymentMatch && !deploymentMatch[1].includes("..")) {
    return path.join(DEPLOYMENTS_DIR, deploymentMatch[1]);
  }

  const fileName = urlPath.slice(1);
  if (WEBSITE_FILES.has(fileName)) return path.join(WEBSITE_DIR, fileName);
  return null;
}

const server = http.createServer((request, response) => {
  const urlPath = decodeURIComponent(new URL(request.url, `http://${HOST}`).pathname);
  const filePath = request.method === "GET" ? resolveRequestPath(urlPath) : null;

  if (!filePath || !fs.existsSync(filePath)) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
    return;
  }

  response.writeHead(200, {
    "Content-Type": CONTENT_TYPES[path.extname(filePath)] || "application/octet-stream",
    "Cache-Control": "no-store", // always serve the latest deployment records
  });
  fs.createReadStream(filePath).pipe(response);
});

server.listen(PORT, HOST, () => {
  console.log(`TokenizeArt42 website running at http://localhost:${PORT}`);
  console.log("Press Ctrl+C to stop.");
});
