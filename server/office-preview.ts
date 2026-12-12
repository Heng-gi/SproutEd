import type { PreviewOptions, PreviewResponse } from "./api-contracts.ts";

type PublishPreview = (work: () => Promise<void>) => Promise<void>;
type PreviewJob = {target: string; started: boolean; run: () => Promise<string>};
type PreviewResult = {file?: string; status?: PreviewResponse["status"]};

import {execFile} from "node:child_process";
import {randomUUID} from "node:crypto";
import {access, copyFile, mkdir, mkdtemp, open, rename, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {ApiError, errorCode} from "./values.ts";
import {storeCasPreview, tryPublishCasPreview} from "./cas-store.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const formats = new Set(["DOC", "DOCX", "PPT", "PPTX"]);
export const officePreviewPath = (original: string) => path.join(path.dirname(original), "." + path.basename(original) + ".preview.pdf");
const active = new Map<string, PreviewJob>();
const waiting: PreviewJob[] = [];
const failures = new Map<string, {error: unknown; until: number}>();
let running = 0;

export const usesOfficePreview = (type: unknown): type is string => typeof type === "string" && formats.has(type);

async function converterPath() {
  if (process.env.AILEARNER_SOFFICE) return process.env.AILEARNER_SOFFICE;
  const program = process.platform === "win32" ? "soffice.com" : "soffice";
  const candidates = [path.join(root, ".local", "libreoffice", "program", program)];
  if (process.platform === "win32") candidates.push(path.join(process.env.ProgramFiles || "C:/Program Files", "LibreOffice", "program", program));
  if (process.platform === "darwin") candidates.push("/Applications/LibreOffice.app/Contents/MacOS/soffice");
  for (const file of candidates) if (await access(file).then(() => true, () => false)) return file;
  return program;
}

function runConverter(executable: string, args: string[], cwd: string) {
  return new Promise<string>((resolve, reject) => {
    let timedOut = false;
    const child = execFile(executable, args, {maxBuffer:128 * 1024, windowsHide:true, cwd, timeout:185000}, (error, stdout, stderr) => {
      clearTimeout(timer);
      if (timedOut) return reject(new ApiError(504, "Office preview generation timed out. You can retry or download the original."));
      if (error?.code === "ENOENT") return reject(new ApiError(503, "LibreOffice is required on the server to open Office files."));
      if (error) return reject(new ApiError(503, "The server could not run LibreOffice. Check the Office converter installation."));
      resolve(stdout + "\n" + stderr);
    });
    const timer = setTimeout(() => {
      timedOut = true;
      if (process.platform === "win32" && child.pid) {
        // The Windows launcher has a separate soffice.bin child that must be stopped too.
        execFile("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {windowsHide:true, timeout:4000}, () => child.kill());
      } else child.kill("SIGKILL");
    }, 180000);
  });
}

async function convert(original: string, type: string, target: string, publish: PublishPreview) {
  const filesRoot = path.dirname(path.dirname(original));
  const cached = await tryPublishCasPreview(filesRoot, original, target, publish);
  if (cached.hit) return target;
  const scratch = await mkdtemp(path.join(tmpdir(), "ail-office-"));
  const profile = path.join(scratch, "profile");
  const input = path.join(scratch, "document." + type.toLowerCase());
  const output = path.join(scratch, "document.pdf");
  const staged = target + "." + randomUUID();
  try {
    try { await copyFile(original, input); }
    catch (error) {
      if (errorCode(error) === "ENOENT") throw new ApiError(404, "The original document file is missing.");
      throw error;
    }
    await mkdir(path.join(profile, "user"), {recursive:true});
    await writeFile(path.join(profile, "user", "registrymodifications.xcu"),
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<oor:items xmlns:oor="http://openoffice.org/registry">' +
      '<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item>' +
      '</oor:items>');
    const filter = type.startsWith("PPT") ? "impress_pdf_Export" : "writer_pdf_Export";
    const outputMessage = process.env.SPROUTED_EMBEDDED === "1" && !process.env.AILEARNER_SOFFICE
      ? await runConverter(process.execPath, [path.join(root, "scripts/windows/office.mjs"), input, output], scratch)
      : await runConverter(await converterPath(), [
      "-env:UserInstallation=" + pathToFileURL(profile).href,
      "--headless", "--norestore", "--convert-to", "pdf:" + filter, "--outdir", scratch, input,
    ], scratch);
    const file = await open(output, "r").catch(() => null);
    if (!file) {
      if (/password|encrypted/i.test(outputMessage)) throw new ApiError(422, "This Office document is password-protected. Upload an unlocked copy.");
      throw new ApiError(422, "LibreOffice could not read this Office document. Download the original to check it.");
    }
    try {
      const bytes = Buffer.alloc(5);
      const size = (await file.stat()).size;
      await file.read(bytes, 0, bytes.length, 0);
      if (!bytes.equals(Buffer.from("%PDF-"))) throw new ApiError(422, "LibreOffice did not produce a valid PDF preview.");
      if (size > 96 * 1024 * 1024) throw new ApiError(413, "The generated preview exceeds 96 MB. Download the original to read it.");
    } finally { await file.close(); }
    if (cached.sha256) await storeCasPreview(filesRoot, cached.sha256, output).catch(() => {});
    await publish(async () => {
      await copyFile(output, staged);
      await rename(staged, target);
    });
    return target;
  } finally {
    await Promise.allSettled([rm(staged, {force:true}), rm(scratch, {recursive:true, force:true})]);
  }
}

function runNext() {
  if (running >= 2 || !waiting.length) return;
  const job = waiting.shift()!;
  running++;
  job.started = true;
  void job.run().catch(error => {
    if (failures.size >= 64) failures.delete(failures.keys().next().value!);
    failures.set(job.target, {error, until:Date.now() + 5 * 60 * 1000});
  }).finally(() => {
    active.delete(job.target);
    running--;
    runNext();
  });
}

export async function officePreview(original: string, type: string, publish: PublishPreview,
  {retry = false, warm = false}: PreviewOptions = {}): Promise<PreviewResult> {
  if (!formats.has(type)) throw new ApiError(415, "This format does not use an Office preview.");
  const target = officePreviewPath(original);
  if (await access(target).then(() => true, () => false)) return {file:target};
  let job = active.get(target);
  if (!job) {
    const failure = failures.get(target);
    if (!retry && failure && failure.until > Date.now()) throw failure.error;
    if (waiting.length >= 16) {
      if (warm) return {};
      throw new ApiError(503, "The document reader is busy. Try again in a moment.");
    }
    failures.delete(target);
    job = {target, started:false, run:() => convert(original, type, target, publish)};
    active.set(target, job);
    if (warm) waiting.push(job);
    else waiting.unshift(job);
    runNext();
  } else if (!warm && !job.started && waiting[0] !== job) {
    waiting.splice(waiting.indexOf(job), 1);
    waiting.unshift(job);
  }
  return {status:job.started ? "converting" : "queued"};
}
