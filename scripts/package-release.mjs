import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";

const root = path.resolve(import.meta.dirname, "..");
const pkg = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8"));
const version = process.env.RELEASE_VERSION?.replace(/^v/, "") || pkg.version || "1.0.0";
const releaseDir = path.join(root, "release");

const portableRoots = [
  "README.md",
  "README.zh-CN.md",
  "LICENSE",
  "package.json",
  "package-lock.json",
  ".npmrc",
  ".env.example",
  ".dockerignore",
  "Dockerfile",
  "compose.yaml",
  "compose.dev.yaml",
  "index.html",
  "preview.html",
  "tsconfig.server.json",
  "vite.config.mjs",
  ".openai",
  "brand-assets",
  "db",
  "dist/client",
  "docs",
  "scripts/make-standalone.mjs",
  "scripts/prepare-sites-build.mjs",
  "server",
  "src",
  "worker",
];

const ignoredNames = new Set([".DS_Store", "Thumbs.db", "competition"]);

async function addEntry(zip, relPath, zipPrefix) {
  const fullPath = path.join(root, relPath);
  let stat;
  try {
    stat = await fs.stat(fullPath);
  } catch {
    return;
  }
  const base = path.basename(relPath);
  if (ignoredNames.has(base)) return;

  if (stat.isDirectory()) {
    const entries = await fs.readdir(fullPath);
    for (const entry of entries) {
      if (ignoredNames.has(entry)) continue;
      await addEntry(zip, path.join(relPath, entry), zipPrefix);
    }
    return;
  }

  const content = await fs.readFile(fullPath);
  const archivePath = path.posix.join(zipPrefix, relPath.replace(/\\/g, "/"));
  zip.file(archivePath, content);
}

async function writeZip(zip, outName) {
  const buf = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 9 },
  });
  const outPath = path.join(releaseDir, outName);
  await fs.writeFile(outPath, buf);
  const sha = crypto.createHash("sha256").update(buf).digest("hex");
  return { outName, outPath, size: buf.length, sha };
}

await fs.mkdir(releaseDir, { recursive: true });

// 1. Portable Full-Stack + Docker + Offline Preview Archive
const portablePrefix = `SproutEd-v${version}`;
const portableZip = new JSZip();
for (const rel of portableRoots) {
  await addEntry(portableZip, rel, portablePrefix);
}
portableZip.file(
  `${portablePrefix}/start-docker.sh`,
  `#!/usr/bin/env bash
set -euo pipefail
if [ ! -f .env ]; then
  cp .env.example .env
  echo "[SproutEd] Created .env from .env.example — edit POSTGRES_PASSWORD if needed."
fi
docker compose up -d --build --wait
echo "[SproutEd] Running at http://127.0.0.1:\${AILEARNER_PORT:-8175}/"
`,
  { unixPermissions: "755" }
);
portableZip.file(
  `${portablePrefix}/start-docker.bat`,
  `@echo off\r\nif not exist .env (\r\n  copy .env.example .env >nul\r\n  echo [SproutEd] Created .env from .env.example - edit POSTGRES_PASSWORD if needed.\r\n)\r\ndocker compose up -d --build --wait\r\necho [SproutEd] Open http://127.0.0.1:8175/ in your browser.\r\npause\r\n`
);

const portableResult = await writeZip(portableZip, `SproutEd-v${version}-portable.zip`);

// 2. Standalone Zero-Install Offline Demo Archive
const demoPrefix = `SproutEd-v${version}-offline-demo`;
const demoZip = new JSZip();
for (const rel of ["preview.html", "README.md", "README.zh-CN.md", "LICENSE"]) {
  await addEntry(demoZip, rel, demoPrefix);
}
const demoResult = await writeZip(demoZip, `SproutEd-v${version}-offline-demo.zip`);

// 3. Checksums file
const checksums = `${portableResult.sha}  ${portableResult.outName}\n${demoResult.sha}  ${demoResult.outName}\n`;
await fs.writeFile(path.join(releaseDir, "SHA256SUMS.txt"), checksums, "utf8");

console.log(`Packaged release archives in ${releaseDir}:`);
for (const item of [portableResult, demoResult]) {
  console.log(`  - ${item.outName} (${(item.size / 1024 / 1024).toFixed(2)} MB) sha256:${item.sha.slice(0, 12)}...`);
}
