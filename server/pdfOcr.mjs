// Automatic PDF OCR Pipeline for CampusGPT (English + Tamil)
// Renders image-only/scanned PDF pages at high DPI using @napi-rs/canvas + pdfjs-dist,
// then runs local WASM OCR via tesseract.js ('eng+tam').
// Caches traineddata locally in data/.tessdata so language files download only once.

import fs from "node:fs";
import path from "node:path";

const TESSDATA_DIR = path.resolve(process.cwd(), "data", ".tessdata");
const DEFAULT_OCR_LANGS = "eng+tam";
const MIN_TEXT_CHARS_PER_PAGE = 30;
const MAX_OCR_PAGES = 40; // Safety cap so huge scanned books don't hang dev server

/** Ensures @napi-rs/canvas Image/Canvas globals exist for pdfjs-dist Node rendering. */
async function createNodeCanvasFactory() {
  const { createCanvas } = await import("@napi-rs/canvas");
  return {
    create(width, height) {
      const canvas = createCanvas(Math.max(1, Math.floor(width)), Math.max(1, Math.floor(height)));
      return { canvas, context: canvas.getContext("2d") };
    },
    reset(canvasAndContext, width, height) {
      canvasAndContext.canvas.width = Math.max(1, Math.floor(width));
      canvasAndContext.canvas.height = Math.max(1, Math.floor(height));
    },
    destroy(canvasAndContext) {
      canvasAndContext.canvas.width = 0;
      canvasAndContext.canvas.height = 0;
      canvasAndContext.canvas = null;
      canvasAndContext.context = null;
    },
  };
}

/** Cleans OCR output while preserving paragraph breaks. */
function cleanOcrText(raw) {
  return String(raw || "")
    .replace(/\r\n/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Runs OCR on specific (or all sparse) pages of a PDF Buffer.
 * Preserves existing selectable text on text-rich pages (supports mixed PDFs).
 *
 * @param {Buffer|Uint8Array} buffer - PDF file buffer
 * @param {Array<{pageNumber: number, text: string}>} existingPages - pages from normal pdfjs text extraction
 * @param {{ langs?: string, scale?: number, onProgress?: (info: { page: number, total: number, status: string }) => void }} [opts]
 */
export async function runPdfOcr(buffer, existingPages = [], opts = {}) {
  const langs = opts.langs || DEFAULT_OCR_LANGS;
  const scale = opts.scale || 2.0; // 2x scale (~144–200 DPI) gives crisp Tamil & English OCR
  const onProgress = typeof opts.onProgress === "function" ? opts.onProgress : () => {};

  if (!fs.existsSync(TESSDATA_DIR)) {
    fs.mkdirSync(TESSDATA_DIR, { recursive: true });
  }

  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const { createWorker } = await import("tesseract.js");
  const canvasFactory = await createNodeCanvasFactory();

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    canvasFactory,
    useSystemFonts: true,
    isEvalSupported: false,
    verbosity: 0,
  });

  const pdf = await loadingTask.promise;
  const totalPages = Math.min(pdf.numPages, MAX_OCR_PAGES);

  // Determine which pages actually need OCR (sparse/missing selectable text)
  const existingMap = new Map(existingPages.map((p) => [p.pageNumber, p.text || ""]));
  const pagesToOcr = [];
  for (let pageNo = 1; pageNo <= totalPages; pageNo++) {
    const existingText = (existingMap.get(pageNo) || "").trim();
    if (existingText.length < MIN_TEXT_CHARS_PER_PAGE) {
      pagesToOcr.push(pageNo);
    }
  }

  if (pagesToOcr.length === 0) {
    return {
      pages: existingPages,
      pageCount: pdf.numPages,
      ocrPages: 0,
      totalChars: existingPages.reduce((s, p) => s + (p.text?.length || 0), 0),
    };
  }

  let worker;
  try {
    onProgress({ page: 0, total: pagesToOcr.length, status: `Initializing OCR (${langs})...` });
    worker = await createWorker(langs, 1, {
      cachePath: TESSDATA_DIR,
      logger: () => {},
    });
  } catch (err) {
    // Fallback to English-only if Tamil traineddata download fails offline
    if (langs !== "eng") {
      onProgress({ page: 0, total: pagesToOcr.length, status: "Retrying OCR with English..." });
      worker = await createWorker("eng", 1, {
        cachePath: TESSDATA_DIR,
        logger: () => {},
      });
    } else {
      throw new Error(`OCR initialization failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const finalPages = [];
  let ocrCount = 0;

  try {
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
      const existingText = (existingMap.get(pageNo) || "").trim();
      if (!pagesToOcr.includes(pageNo)) {
        finalPages.push({ pageNumber: pageNo, text: existingText });
        continue;
      }

      ocrCount += 1;
      onProgress({
        page: ocrCount,
        total: pagesToOcr.length,
        status: `OCR Processing page ${pageNo} of ${pdf.numPages}...`,
      });

      const page = await pdf.getPage(pageNo);
      const viewport = page.getViewport({ scale });
      const canvasAndContext = canvasFactory.create(viewport.width, viewport.height);

      // Paint crisp white background so transparent PDFs don't render black behind dark text
      canvasAndContext.context.fillStyle = "#ffffff";
      canvasAndContext.context.fillRect(0, 0, canvasAndContext.canvas.width, canvasAndContext.canvas.height);

      await page.render({
        canvasContext: canvasAndContext.context,
        viewport,
        canvasFactory,
      }).promise;

      const pngBuffer = canvasAndContext.canvas.toBuffer("image/png");
      canvasFactory.destroy(canvasAndContext);

      const { data } = await worker.recognize(pngBuffer);
      const ocrText = cleanOcrText(data?.text || "");
      const combined = [existingText, ocrText].filter(Boolean).join("\n\n").trim();
      finalPages.push({ pageNumber: pageNo, text: combined });
    }
  } finally {
    if (worker) {
      await worker.terminate();
    }
  }

  const totalChars = finalPages.reduce((s, p) => s + (p.text?.length || 0), 0);
  return {
    pages: finalPages,
    pageCount: pdf.numPages,
    ocrPages: ocrCount,
    totalChars,
  };
}
