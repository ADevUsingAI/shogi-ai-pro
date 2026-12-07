import { existsSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { resolve, relative } from "node:path";

const root = process.cwd();
const dist = resolve(root, "dist");
const manifestPath = resolve(dist, ".vite", "manifest.json");
const serviceWorkerPath = resolve(dist, "sw.js");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

const entries = Object.entries(manifest).filter(([, item]) => item.isEntry);
if (!entries.some(([, item]) => item.src === "index.html")) {
  throw new Error("Vite manifest is missing the main app entry.");
}
if (!entries.some(([, item]) => item.src === "gpu-check.html")) {
  throw new Error("Vite manifest is missing the GPU diagnostic entry.");
}

const files = new Set();
const visited = new Set();

function collectEntry(key) {
  if (visited.has(key)) return;
  visited.add(key);

  const item = manifest[key];
  if (!item) throw new Error("Missing Vite manifest entry: " + key);
  if (item.file) files.add(item.file);
  for (const css of item.css || []) files.add(css);
  for (const imported of item.imports || []) collectEntry(imported);
}

for (const [key, item] of entries) {
  if (item.src === "index.html" || item.src === "gpu-check.html") collectEntry(key);
}

const filesList = [...files].sort();
for (const file of filesList) {
  if (!file || file.startsWith("/") || file.split("/").includes("..")) {
    throw new Error("Unsafe build asset path: " + file);
  }
  const absolute = resolve(dist, file);
  const pathFromDist = relative(dist, absolute);
  if (pathFromDist.startsWith("..") || !existsSync(absolute)) {
    throw new Error("Build asset is missing or outside dist: " + file);
  }
}

const precachePaths = filesList.map(file => "./" + file);
let serviceWorker = readFileSync(serviceWorkerPath, "utf8");
const marker = "const BUILD_ASSETS = [];";
if (!serviceWorker.includes(marker)) {
  throw new Error("Service Worker build asset marker was not found.");
}
serviceWorker = serviceWorker.replace(
  marker,
  "const BUILD_ASSETS = " + JSON.stringify(precachePaths) + ";"
);
writeFileSync(serviceWorkerPath, serviceWorker);
rmSync(resolve(dist, ".vite"), { recursive: true, force: true });

console.log("PWA precache assets:", precachePaths.join(", "));
