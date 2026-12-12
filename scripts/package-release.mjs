import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";

const root = path.resolve(import.meta.dirname, "..");
const pkg = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8"));
const version = process.env.RELEASE_VERSION?.replace(/^v/, "") || pkg.version || "1.0.0";
const releaseDir = path.join(root, "release");

const releaseRoots = [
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
  "start-docker.bat",
  "start-docker.sh",
  "index.html",
  "tsconfig.server.json",
  "vite.config.mjs",
  ".openai",
  "brand-assets",
  "db",
  "dist/client",
  "docs",
  "scripts/package-release.mjs",
  "scripts/prepare-sites-build.mjs",
  "server",
  "src",
  "tests",
  "worker",
];

const ignoredNames = new Set([".DS_Store", "Thumbs.db", "competition"]);

async function addEntry(zip, relPath, zipPrefix) {
  const fullPath = path.join(root, relPath);
  const stat = await fs.stat(fullPath);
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
  zip.file(archivePath, content, { unixPermissions: relPath === "start-docker.sh" ? 0o755 : 0o644 });
}

await fs.mkdir(releaseDir, { recursive: true });

// Keep the asset name stable for /releases/latest/download/SproutEd.zip.
const name = "SproutEd.zip";
const prefix = `SproutEd-v${version}`;
const zip = new JSZip();
for (const rel of releaseRoots) {
  await addEntry(zip, rel, prefix);
}
const buf = await zip.generateAsync({
  type: "nodebuffer",
  platform: "UNIX",
  compression: "DEFLATE",
  compressionOptions: { level: 9 },
});
const sha = crypto.createHash("sha256").update(buf).digest("hex");
await fs.writeFile(path.join(releaseDir, name), buf);
await fs.writeFile(path.join(releaseDir, "SHA256SUMS.txt"), `${sha}  ${name}\n`, "utf8");
console.log(`Packaged ${prefix} in ${name} (${(buf.length / 1024 / 1024).toFixed(2)} MiB) sha256:${sha}`);
