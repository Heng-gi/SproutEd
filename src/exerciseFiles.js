import JSZip from "jszip";
import {getDocument} from "pdfjs-dist";
import {PdfAssets} from "./PdfReader";
import {createWorker} from "tesseract.js";
import workerAsset from "tesseract.js/dist/worker.min.js?url&no-inline";
import coreAsset from "tesseract.js-core/tesseract-core-lstm.wasm.js?url&no-inline";
import chineseModel from "@tesseract.js-data/chi_sim/4.0.0_best_int/chi_sim.traineddata.gz?url&no-inline";
import englishModel from "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url&no-inline";
import {documentType, isImageDocument, isSpreadsheetDocument, isTextDocument} from "./studyContext";

class ExerciseFileError extends Error {}

async function startRecognition(signal) {
  async function readScript(url) {
    const response = await fetch(url, {signal});
    if (!response.ok) throw new Error("OCR script could not be loaded.");
    return response.text();
  }
  const [coreSource, workerSource] = await Promise.all([readScript(coreAsset), readScript(workerAsset)]);
  signal.throwIfAborted();
  // Resolve the package's language requests to bundled weights, including in the offline preview.
  const langPath = "https://ailearner.invalid/ocr";
  const models = {
    [langPath + "/chi_sim.traineddata.gz"]: new URL(chineseModel, document.baseURI).href,
    [langPath + "/eng.traineddata.gz"]: new URL(englishModel, document.baseURI).href,
  };
  const bootstrap = "const modelURLs = " + JSON.stringify(models) + ";\n"
    + "const originalFetch = self.fetch.bind(self);\n"
    + "self.fetch = (url, options) => originalFetch(modelURLs[url] || url, options);\n";
  const url = URL.createObjectURL(new Blob([bootstrap, coreSource, "\n", workerSource], {type: "text/javascript"}));
  return createWorker("chi_sim+eng", undefined, {
    langPath, workerPath: url, workerBlobURL: false, cacheMethod: "none", errorHandler: () => {},
  }).finally(() => URL.revokeObjectURL(url));
}

function pdfText(items) {
  let text = "";
  let previousY;
  for (const item of items) {
    if (typeof item.str !== "string") continue;
    const y = item.transform[5];
    if (previousY !== undefined && Math.abs(y - previousY) > 2 && !text.endsWith("\n")) text += "\n";
    text += item.str;
    if (item.hasEOL) text += "\n";
    previousY = y;
  }
  return text.trim();
}

async function readPdf(file, recognize, signal, progress) {
  const data = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  const task = getDocument({data, useWorkerFetch: false, BinaryDataFactory: PdfAssets, useSystemFonts: true});
  const stop = () => {task.destroy().catch(() => {});};
  signal.addEventListener("abort", stop, {once: true});
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      signal.throwIfAborted();
      progress("Reading page {current} of {total}…", {current:pageNumber, total:pdf.numPages});
      const page = await pdf.getPage(pageNumber);
      const text = pdfText((await page.getTextContent()).items);
      if (text) {
        pages.push(text);
      } else {
        const base = page.getViewport({scale:1});
        const view = page.getViewport({scale: Math.min(2.5, 2400 / Math.max(base.width, base.height))});
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(view.width);
        canvas.height = Math.ceil(view.height);
        await page.render({canvas, viewport:view}).promise;
        pages.push(await recognize(canvas));
        canvas.width = canvas.height = 0;
      }
      page.cleanup();
    }
    return pages;
  } finally {
    signal.removeEventListener("abort", stop);
    await task.destroy().catch(() => {});
  }
}

const drawingNS = "http://schemas.openxmlformats.org/drawingml/2006/main";
const officeRelationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const wordNS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

async function readOffice(file, type, recognize, signal, progress) {
  const archive = await JSZip.loadAsync(await file.arrayBuffer());
  const entries = type === "docx"
    ? [archive.file("word/document.xml")].filter(Boolean)
    : archive.file(/^ppt\/slides\/slide\d+\.xml$/).sort((a,b) => a.name.localeCompare(b.name, undefined, {numeric:true}));
  const namespace = type === "docx" ? wordNS : drawingNS;
  const pages = [];
  for (const [index, entry] of entries.entries()) {
    signal.throwIfAborted();
    if (type === "pptx") progress("Reading slide {current} of {total}…", {current:index + 1, total:entries.length});
    const xml = new DOMParser().parseFromString(await entry.async("string"), "application/xml");
    const paragraphs = Array.from(xml.getElementsByTagNameNS(namespace, "p"));
    const text = paragraphs.map(p => Array.from(p.getElementsByTagNameNS(namespace, "t"), run => run.textContent).join("")).join("\n").trim();
    if (text || type === "docx") {
      pages.push(text);
      continue;
    }

    const relationships = archive.file(entry.name.replace(/([^/]+)$/, "_rels/$1.rels"));
    if (!relationships) {
      pages.push("");
      continue;
    }
    const links = new DOMParser().parseFromString(await relationships.async("string"), "application/xml");
    const references = new Set(Array.from(xml.getElementsByTagNameNS(drawingNS, "blip"), image => image.getAttributeNS(officeRelationships, "embed")));
    const fragments = [];
    for (const link of links.getElementsByTagName("Relationship")) {
      const target = link.getAttribute("Target");
      if (!references.has(link.getAttribute("Id")) || !target || link.getAttribute("TargetMode") === "External") continue;
      const location = new URL(target, "https://slides.invalid/" + entry.name);
      const media = location.origin === "https://slides.invalid" && archive.file(location.pathname.slice(1));
      if (media && isImageDocument(documentType(media.name))) {
        signal.throwIfAborted();
        fragments.push(await recognize(await media.async("blob")));
      }
    }
    pages.push(fragments.join("\n\n"));
  }
  return pages;
}

const sheetNS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

async function readXlsx(file, signal) {
  const archive = await JSZip.loadAsync(await file.arrayBuffer());
  signal.throwIfAborted();
  const sharedStrings = [];
  const sharedEntry = archive.file("xl/sharedStrings.xml");
  if (sharedEntry) {
    const xml = new DOMParser().parseFromString(await sharedEntry.async("string"), "application/xml");
    for (const si of Array.from(xml.getElementsByTagNameNS(sheetNS, "si"))) {
      sharedStrings.push(Array.from(si.getElementsByTagNameNS(sheetNS, "t"), t => t.textContent).join(""));
    }
  }
  const sheets = archive.file(/^xl\/worksheets\/sheet\d+\.xml$/)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric:true}));
  const pages = [];
  for (const entry of sheets) {
    signal.throwIfAborted();
    const xml = new DOMParser().parseFromString(await entry.async("string"), "application/xml");
    const lines = [];
    for (const row of Array.from(xml.getElementsByTagNameNS(sheetNS, "row"))) {
      const cells = Array.from(row.getElementsByTagNameNS(sheetNS, "c")).map(cell => {
        const t = cell.getAttribute("t");
        if (t === "inlineStr") {
          return Array.from(cell.getElementsByTagNameNS(sheetNS, "t"), node => node.textContent).join("");
        }
        const v = cell.getElementsByTagNameNS(sheetNS, "v")[0]?.textContent || "";
        return t === "s" ? (sharedStrings[Number(v)] ?? v) : v;
      }).filter(Boolean);
      if (cells.length) lines.push(cells.join("\t"));
    }
    pages.push(lines.join("\n"));
  }
  return pages;
}

export async function createImagePreviewUrl(blob, maxEdge = 1024) {
  try {
    const bmp = await createImageBitmap(blob);
    const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bmp.width * scale));
    canvas.height = Math.max(1, Math.round(bmp.height * scale));
    canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    let url = canvas.toDataURL("image/jpeg", 0.84);
    if (url.length > 260000) url = canvas.toDataURL("image/jpeg", 0.65);
    canvas.width = canvas.height = 0;
    return url;
  } catch {
    return null;
  }
}

async function readDocumentPages(file, signal, progress) {
  const type = file.name.split(".").pop().toLowerCase();
  let worker;
  let stopRecognition;
  async function recognize(image) {
    signal.throwIfAborted();
    progress("Recognizing text in the image…");
    if (!worker) {
      let timeout;
      try {
        const starting = startRecognition(signal);
        const failed = new Promise((_, reject) => {
          timeout = setTimeout(() => reject(new ExerciseFileError("Image recognition took too long. Try a smaller image or paste the text.")), 45000);
        });
        worker = await Promise.race([starting, failed]).catch(error => {
          starting.then(instance => instance.terminate(), () => {});
          throw error;
        });
      } finally {
        clearTimeout(timeout);
      }
    }
    signal.throwIfAborted();
    // Decode in the browser first to normalize all accepted image formats.
    const imageData = image instanceof Blob ? await createImageBitmap(image) : image;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 2800 / Math.max(imageData.width, imageData.height));
    canvas.width = Math.max(1, Math.round(imageData.width * scale));
    canvas.height = Math.max(1, Math.round(imageData.height * scale));
    canvas.getContext("2d").drawImage(imageData, 0, 0, canvas.width, canvas.height);
    imageData.close?.();
    try {
      return await Promise.race([
        worker.recognize(canvas).then(({data}) => data.text),
        new Promise((_, reject) => {
          stopRecognition = () => reject(signal.reason);
          signal.addEventListener("abort", stopRecognition, {once:true});
          if (signal.aborted) stopRecognition();
        }),
      ]);
    } finally {
      signal.removeEventListener("abort", stopRecognition);
      canvas.width = canvas.height = 0;
    }
  }

  try {
    let pages;
    if (isTextDocument(type)) pages = [await file.text()];
    else if (type === "pdf") pages = await readPdf(file, recognize, signal, progress);
    else if (type === "pptx" || type === "docx") pages = await readOffice(file, type, recognize, signal, progress);
    else if (isSpreadsheetDocument(type)) pages = await readXlsx(file, signal);
    else if (isImageDocument(type)) pages = [await recognize(file)];
    else throw new ExerciseFileError("Choose a supported document file.");
    signal.throwIfAborted();
    return pages.map(text => text.trim());
  } catch (error) {
    if (signal.aborted || error instanceof ExerciseFileError) throw error;
    throw new ExerciseFileError("This file could not be read. Try another file or paste the questions.", {cause:error});
  } finally {
    await worker?.terminate();
  }
}

export async function readLearningDocument(file, signal, progress = () => {}) {
  const text = (await readDocumentPages(file, signal, progress)).join("\n\n").trim();
  if (!text) throw new ExerciseFileError("No readable text was found. Try a clearer image or paste the questions.");
  return text;
}

export const readExercisePages = readDocumentPages;
