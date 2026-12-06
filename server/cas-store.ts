import { createReadStream } from "node:fs";
import { copyFile, link, mkdir, readdir, rename, stat, unlink } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { errorCode } from "./values.ts";

const SHA256_RE = /^[0-9a-f]{64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CasCommitResult = {
  sha256: string;
  deduplicated: boolean;
  blobPath: string;
  usedHardLink: boolean;
};

export type CasScrubReport = {
  scannedBlobs: number;
  verifiedBlobs: number;
  corruptedBlobs: string[];
  totalPhysicalBytes: number;
  gcReclaimedBlobs: number;
  gcReclaimedBytes: number;
  gcReclaimedPreviews: number;
  durationMs: number;
  checkedAt: string;
};

export type CasStorageStats = {
  logicalFiles: number;
  logicalBytes: number;
  physicalUniqueFiles: number;
  physicalBytes: number;
  savedBytes: number;
  savedPercent: number;
  deduplicationRatio: number;
  previewFiles: number;
  previewLogicalBytes: number;
  previewPhysicalBytes: number;
  casPoolBlobs: number;
  casPoolBytes: number;
  casPreviewBlobs: number;
  casPreviewBytes: number;
  sessionDedupUploadHits: number;
  sessionDedupUploadBytes: number;
  sessionPreviewCacheHits: number;
};

const runtimeTelemetry = {
  dedupUploadHits: 0,
  dedupUploadBytes: 0,
  previewCacheHits: 0,
  lastScrub: null as CasScrubReport | null,
};

export function getCasRuntimeTelemetry() {
  return { ...runtimeTelemetry };
}

export function resetCasRuntimeTelemetry() {
  runtimeTelemetry.dedupUploadHits = 0;
  runtimeTelemetry.dedupUploadBytes = 0;
  runtimeTelemetry.previewCacheHits = 0;
  runtimeTelemetry.lastScrub = null;
}

export function casRoot(filesRoot: string) {
  return path.join(filesRoot, ".cas");
}

export function casBlobPath(filesRoot: string, sha256: string) {
  return path.join(casRoot(filesRoot), "blobs", sha256.slice(0, 2), sha256.slice(2, 4), sha256);
}

export function casPreviewPath(filesRoot: string, sha256: string) {
  return path.join(casRoot(filesRoot), "previews", sha256.slice(0, 2), sha256.slice(2, 4), sha256 + ".preview.pdf");
}

export async function hashFileSha256(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  return hash.digest("hex");
}

async function linkOrCopy(source: string, destination: string): Promise<boolean> {
  try {
    await link(source, destination);
    return true;
  } catch (error) {
    if (errorCode(error) === "EXDEV" || errorCode(error) === "EPERM" || errorCode(error) === "EMLINK") {
      await copyFile(source, destination);
      return false;
    }
    throw error;
  }
}

/**
 * Commits an uploaded temporary file into the two-level sharded Content-Addressed Store (CAS)
 * and links it atomically into the tenant's logical document path.
 * Never reveals deduplication state to the caller's HTTP response (zero side-channel).
 */
export async function commitFileToCas(
  filesRoot: string,
  stagedTempPath: string,
  targetUserPath: string,
  sha256: string,
  byteSize = 0,
): Promise<CasCommitResult> {
  const blobPath = casBlobPath(filesRoot, sha256);
  await mkdir(path.dirname(blobPath), { recursive: true, mode: 0o700 });

  let deduplicated = false;
  let usedHardLink = true;
  try {
    await link(stagedTempPath, blobPath);
  } catch (error) {
    const code = errorCode(error);
    if (code === "EEXIST") {
      deduplicated = true;
    } else if (code === "EXDEV" || code === "EPERM" || code === "EMLINK") {
      const stagedBlob = blobPath + "." + randomUUID();
      try {
        await copyFile(stagedTempPath, stagedBlob);
        await link(stagedBlob, blobPath).catch(err => {
          if (errorCode(err) === "EEXIST") deduplicated = true;
          else throw err;
        });
      } finally {
        await unlink(stagedBlob).catch(() => {});
      }
      usedHardLink = false;
    } else {
      throw error;
    }
  }

  try {
    usedHardLink = await linkOrCopy(blobPath, targetUserPath);
  } catch (error) {
    if (errorCode(error) !== "EEXIST") throw error;
    const existingHash = await hashFileSha256(targetUserPath);
    if (existingHash !== sha256) throw error;
  }

  if (deduplicated) {
    runtimeTelemetry.dedupUploadHits += 1;
    runtimeTelemetry.dedupUploadBytes += byteSize;
  }
  return { sha256, deduplicated, blobPath, usedHardLink };
}

/**
 * Checks whether a LibreOffice PDF preview already exists in CAS for this content digest.
 * If found, publishes it into target via atomic staged hard-link/rename, bypassing conversion.
 */
export async function tryPublishCasPreview(
  filesRoot: string,
  originalPath: string,
  targetPreviewPath: string,
  publish: (work: () => Promise<void>) => Promise<void>,
): Promise<{ hit: boolean; sha256?: string }> {
  let sha256: string;
  try {
    sha256 = await hashFileSha256(originalPath);
  } catch {
    return { hit: false };
  }
  const cached = casPreviewPath(filesRoot, sha256);
  const exists = await stat(cached).then(info => info.isFile() && info.size > 5, () => false);
  if (!exists) return { hit: false, sha256 };

  const staged = targetPreviewPath + "." + randomUUID();
  try {
    await publish(async () => {
      await linkOrCopy(cached, staged);
      await rename(staged, targetPreviewPath);
    });
    runtimeTelemetry.previewCacheHits += 1;
    return { hit: true, sha256 };
  } finally {
    await unlink(staged).catch(() => {});
  }
}

/**
 * Stores a freshly rendered PDF preview into CAS so subsequent identical Office uploads
 * reuse the rendered pages with zero conversion latency.
 */
export async function storeCasPreview(filesRoot: string, sha256: string, renderedPdfPath: string): Promise<void> {
  if (!SHA256_RE.test(sha256)) return;
  const cached = casPreviewPath(filesRoot, sha256);
  await mkdir(path.dirname(cached), { recursive: true, mode: 0o700 });
  const staged = cached + "." + randomUUID();
  try {
    await copyFile(renderedPdfPath, staged);
    await link(staged, cached).catch(error => {
      if (errorCode(error) !== "EEXIST") throw error;
    });
  } finally {
    await unlink(staged).catch(() => {});
  }
}

async function walkShardFiles(baseDir: string): Promise<string[]> {
  const results: string[] = [];
  const level1 = await readdir(baseDir, { withFileTypes: true }).catch(() => []);
  for (const d1 of level1) {
    if (!d1.isDirectory()) continue;
    const p1 = path.join(baseDir, d1.name);
    const level2 = await readdir(p1, { withFileTypes: true }).catch(() => []);
    for (const d2 of level2) {
      if (!d2.isDirectory()) continue;
      const p2 = path.join(p1, d2.name);
      const entries = await readdir(p2, { withFileTypes: true }).catch(() => []);
      for (const file of entries) {
        if (file.isFile()) results.push(path.join(p2, file.name));
      }
    }
  }
  return results;
}

/**
 * Reference-count garbage collection using filesystem hard-link counts (nlink === 1).
 * A grace window protects freshly created blobs during concurrent in-flight uploads.
 */
export async function gcCasStore(filesRoot: string, graceMs = 60_000) {
  const cutoff = Date.now() - Math.max(0, graceMs);
  let reclaimedBlobs = 0;
  let reclaimedBytes = 0;
  let reclaimedPreviews = 0;

  const blobs = await walkShardFiles(path.join(casRoot(filesRoot), "blobs"));
  for (const file of blobs) {
    const name = path.basename(file);
    if (!SHA256_RE.test(name)) continue;
    const info = await stat(file).catch(() => null);
    if (!info || !info.isFile()) continue;
    if (info.nlink <= 1 && info.mtimeMs <= cutoff) {
      await unlink(file).catch(() => {});
      reclaimedBlobs += 1;
      reclaimedBytes += info.size;
    }
  }

  const previews = await walkShardFiles(path.join(casRoot(filesRoot), "previews"));
  for (const file of previews) {
    if (!file.endsWith(".preview.pdf")) continue;
    const info = await stat(file).catch(() => null);
    if (!info || !info.isFile()) continue;
    if (info.nlink <= 1 && info.mtimeMs <= cutoff) {
      await unlink(file).catch(() => {});
      reclaimedPreviews += 1;
      reclaimedBytes += info.size;
    }
  }

  return { reclaimedBlobs, reclaimedPreviews, reclaimedBytes };
}

/**
 * Full on-disk integrity scrubbing: streams every CAS blob through SHA-256 and verifies
 * that stored bytes match the content address (detects bit-rot / silent corruption),
 * followed by reference-count garbage collection.
 */
export async function scrubCasStore(filesRoot: string, { gcGraceMs = 60_000 } = {}): Promise<CasScrubReport> {
  const started = performance.now();
  const blobs = await walkShardFiles(path.join(casRoot(filesRoot), "blobs"));
  let scannedBlobs = 0;
  let verifiedBlobs = 0;
  let totalPhysicalBytes = 0;
  const corruptedBlobs: string[] = [];

  for (const file of blobs) {
    const expected = path.basename(file);
    if (!SHA256_RE.test(expected)) continue;
    const info = await stat(file).catch(() => null);
    if (!info || !info.isFile()) continue;
    scannedBlobs += 1;
    totalPhysicalBytes += info.size;
    try {
      const actual = await hashFileSha256(file);
      if (actual === expected) verifiedBlobs += 1;
      else corruptedBlobs.push(expected);
    } catch {
      corruptedBlobs.push(expected);
    }
  }

  const gc = await gcCasStore(filesRoot, gcGraceMs);
  const report: CasScrubReport = {
    scannedBlobs,
    verifiedBlobs,
    corruptedBlobs,
    totalPhysicalBytes,
    gcReclaimedBlobs: gc.reclaimedBlobs,
    gcReclaimedBytes: gc.reclaimedBytes,
    gcReclaimedPreviews: gc.reclaimedPreviews,
    durationMs: Number((performance.now() - started).toFixed(2)),
    checkedAt: new Date().toISOString(),
  };
  runtimeTelemetry.lastScrub = report;
  return report;
}

/**
 * Computes deduplication & capacity statistics for a single tenant or across all tenants.
 * Uses 64-bit filesystem inode identity (dev:ino) so hard-linked duplicates are counted once physically.
 */
export async function inspectCasStorage(filesRoot: string, userId?: string): Promise<CasStorageStats> {
  let logicalFiles = 0;
  let logicalBytes = 0;
  let previewFiles = 0;
  let previewLogicalBytes = 0;
  const uniqueOriginalInodes = new Map<string, number>();
  const uniquePreviewInodes = new Map<string, number>();

  const userDirs: string[] = [];
  if (userId) {
    userDirs.push(path.join(filesRoot, userId));
  } else {
    const entries = await readdir(filesRoot, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (entry.isDirectory() && UUID_RE.test(entry.name)) {
        userDirs.push(path.join(filesRoot, entry.name));
      }
    }
  }

  for (const dir of userDirs) {
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const fullPath = path.join(dir, entry.name);
      const info = await stat(fullPath, { bigint: true }).catch(() => null);
      if (!info) continue;
      const size = Number(info.size);
      const inodeKey = `${info.dev}:${info.ino}`;
      if (entry.name.startsWith(".") && entry.name.endsWith(".preview.pdf")) {
        previewFiles += 1;
        previewLogicalBytes += size;
        if (!uniquePreviewInodes.has(inodeKey)) uniquePreviewInodes.set(inodeKey, size);
      } else if (!entry.name.startsWith(".")) {
        logicalFiles += 1;
        logicalBytes += size;
        if (!uniqueOriginalInodes.has(inodeKey)) uniqueOriginalInodes.set(inodeKey, size);
      }
    }
  }

  let physicalBytes = 0;
  for (const bytes of uniqueOriginalInodes.values()) physicalBytes += bytes;
  let previewPhysicalBytes = 0;
  for (const bytes of uniquePreviewInodes.values()) previewPhysicalBytes += bytes;

  let casPoolBlobs = 0;
  let casPoolBytes = 0;
  for (const file of await walkShardFiles(path.join(casRoot(filesRoot), "blobs"))) {
    if (!SHA256_RE.test(path.basename(file))) continue;
    const info = await stat(file).catch(() => null);
    if (info?.isFile()) {
      casPoolBlobs += 1;
      casPoolBytes += info.size;
    }
  }

  let casPreviewBlobs = 0;
  let casPreviewBytes = 0;
  for (const file of await walkShardFiles(path.join(casRoot(filesRoot), "previews"))) {
    if (!file.endsWith(".preview.pdf")) continue;
    const info = await stat(file).catch(() => null);
    if (info?.isFile()) {
      casPreviewBlobs += 1;
      casPreviewBytes += info.size;
    }
  }

  const savedBytes = Math.max(0, logicalBytes - physicalBytes);
  const savedPercent = logicalBytes > 0 ? Number(((savedBytes / logicalBytes) * 100).toFixed(2)) : 0;
  const deduplicationRatio = physicalBytes > 0 ? Number((logicalBytes / physicalBytes).toFixed(3)) : 1;

  return {
    logicalFiles,
    logicalBytes,
    physicalUniqueFiles: uniqueOriginalInodes.size,
    physicalBytes,
    savedBytes,
    savedPercent,
    deduplicationRatio,
    previewFiles,
    previewLogicalBytes,
    previewPhysicalBytes,
    casPoolBlobs,
    casPoolBytes,
    casPreviewBlobs,
    casPreviewBytes,
    sessionDedupUploadHits: runtimeTelemetry.dedupUploadHits,
    sessionDedupUploadBytes: runtimeTelemetry.dedupUploadBytes,
    sessionPreviewCacheHits: runtimeTelemetry.previewCacheHits,
  };
}
