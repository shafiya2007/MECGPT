// Real Local PDF RAG Engine for CampusGPT — SHA College
// - Multi-page PDF text extraction via pdfjs-dist (preserves page numbers & paragraph structure)
// - Smart sentence/paragraph chunking (500-800 tokens, 100-150 token overlap)
// - Local multilingual embeddings via @xenova/transformers (English & Tamil, 384-dim)
// - Persistent JSON vector store on disk (data/pdf_rag_store.json)
// - Cosine similarity Top-K retrieval (K = 5), deduplication, threshold, document filtering

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { runPdfOcr } from "./pdfOcr.mjs";

export const EMBEDDING_MODEL = "Xenova/paraphrase-multilingual-MiniLM-L12-v2";
const TARGET_CHUNK_TOKENS = 600;
const MIN_CHUNK_TOKENS = 500;
const MAX_CHUNK_TOKENS = 800;
const OVERLAP_TOKENS = 120;
const DEFAULT_STORE_PATH = path.resolve(process.cwd(), "data", "pdf_rag_store.json");

let embedderPromise = null;

/** Lazy-loads the local multilingual embedding model (singleton across requests). */
export async function getEmbedder() {
  if (!embedderPromise) {
    embedderPromise = (async () => {
      // @xenova/transformers eagerly imports `sharp` for image pipelines even when only running
      // text embeddings. Stub it safely in Node.js so text-only RAG works without native libvips.
      const { createRequire } = await import("node:module");
      const req = createRequire(import.meta.url);
      const Module = req("node:module");
      const originalLoad = Module._load;
      const sharpStub = new Proxy(
        function () {
          return {};
        },
        {
          get(_target, prop) {
            if (prop === "versions") return {};
            if (prop === "__esModule") return false;
            if (prop === "format") {
              return () => ({
                heif: { output: {} },
                jpeg: { output: {} },
                tiff: { output: {} },
                jp2k: { output: {} },
              });
            }
            if (prop === "libvipsVersion") return () => ({ semver: "0.0.0" });
            return () => ({});
          },
        },
      );
      Module._load = function patchedLoad(request, parent, isMain) {
        if (
          request === "sharp" ||
          (typeof request === "string" && request.includes("sharp-win32")) ||
          (request === "./sharp" && parent?.filename?.includes("sharp"))
        ) {
          return sharpStub;
        }
        return originalLoad.call(this, request, parent, isMain);
      };
      try {
        const { pipeline, env } = await import("@xenova/transformers");
        env.allowLocalModels = true;
        env.cacheDir = path.resolve(process.cwd(), "data", ".transformers_cache");
        return await pipeline("feature-extraction", EMBEDDING_MODEL, {
          quantized: true,
        });
      } finally {
        Module._load = originalLoad;
      }
    })();
  }
  return embedderPromise;
}

/** Generates normalized 384-dim embeddings in batches using the local multilingual model. */
export async function embedTexts(texts, batchSize = 8) {
  if (!texts.length) return [];
  const extractor = await getEmbedder();
  const vectors = [];
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    for (const item of batch) {
      const output = await extractor(item, { pooling: "mean", normalize: true });
      vectors.push(Array.from(output.data));
    }
  }
  return vectors;
}

export function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function estimateTokens(text) {
  if (!text) return 0;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const byChars = Math.ceil(text.length / 4);
  return Math.max(words, byChars);
}

/** Cleans PDF text while preserving paragraph breaks and list lines. */
export function cleanPageText(raw) {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Extracts text per page from a PDF Buffer using pdfjs-dist.
 * Detects scanned/image-only PDFs where OCR is required.
 */
export async function extractPdfPages(buffer) {
  if (!buffer || buffer.length < 5) {
    throw new Error("The uploaded file is empty.");
  }
  const header = buffer.subarray(0, 5).toString("ascii");
  if (!header.startsWith("%PDF-")) {
    throw new Error("Invalid file format. Please upload a valid PDF document.");
  }

  // Use legacy build in Node.js for reliable server-side PDF extraction without DOMMatrix errors
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    isEvalSupported: false,
    verbosity: 0,
  });

  let pdf;
  try {
    pdf = await loadingTask.promise;
  } catch {
    throw new Error("Could not parse this PDF. It may be corrupted or password-protected.");
  }

  const pages = [];
  let totalChars = 0;

  for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
    const page = await pdf.getPage(pageNo);
    const content = await page.getTextContent();

    // Reconstruct lines using Y-position so headings, paragraphs, and lists stay separated
    let lastY = null;
    let lines = [];
    let currentLine = "";

    for (const item of content.items) {
      if (!("str" in item)) continue;
      const str = item.str;
      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        // Blank line on bigger vertical gap -> paragraph boundary
        if (Math.abs(y - lastY) > 16) lines.push("");
        currentLine = str;
      } else {
        currentLine += currentLine && str && !currentLine.endsWith(" ") && !str.startsWith(" ")
          ? " " + str
          : str;
      }
      if (y !== null) lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    const text = cleanPageText(lines.join("\n"));
    totalChars += text.length;
    pages.push({ pageNumber: pageNo, text });
  }

  const needsOcr = pdf.numPages > 0 && totalChars < 30;
  return {
    pageCount: pdf.numPages,
    pages,
    totalChars,
    needsOcr,
  };
}

/** Splits text into sentences without breaking common abbreviations needlessly. */
function splitIntoSentences(text) {
  return text
    .split(/(?<=[.!?।])\s+(?=[A-Z0-9\u0B80-\u0BFF"'(])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Splits extracted PDF pages into meaningful chunks:
 * - Target: 500–800 tokens (default 600)
 * - Overlap: 100–150 tokens (default 120)
 * - Preserves paragraph/sentence boundaries, exact page numbers, and unique chunk IDs
 */
export function chunkPdfPages({ documentId, filename, pages }) {
  const chunks = [];
  let chunkIndex = 0;

  // Build paragraph units carrying their exact pageNumber
  const units = [];
  for (const page of pages) {
    if (!page.text || !page.text.trim()) continue;
    const paragraphs = page.text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    for (const para of paragraphs) {
      if (estimateTokens(para) > MAX_CHUNK_TOKENS) {
        for (const sent of splitIntoSentences(para)) {
          units.push({ pageNumber: page.pageNumber, text: sent });
        }
      } else {
        units.push({ pageNumber: page.pageNumber, text: para });
      }
    }
  }

  if (units.length === 0) return [];

  let bufferUnits = [];
  let bufferTokens = 0;

  const flushChunk = () => {
    if (bufferUnits.length === 0) return;
    const text = bufferUnits.map((u) => u.text).join("\n\n").trim();
    const pageNumbers = [...new Set(bufferUnits.map((u) => u.pageNumber))].sort((a, b) => a - b);
    const primaryPage = pageNumbers[0];
    chunks.push({
      chunkId: `${documentId}-chunk-${String(chunkIndex).padStart(4, "0")}`,
      documentId,
      filename,
      chunkIndex,
      pageNumber: primaryPage,
      pageNumbers,
      text,
      tokenCount: estimateTokens(text),
    });
    chunkIndex += 1;

    // Carry trailing overlap (~120 tokens) into next chunk
    const overlapUnits = [];
    let ovTokens = 0;
    for (let i = bufferUnits.length - 1; i >= 0; i--) {
      const t = estimateTokens(bufferUnits[i].text);
      if (ovTokens + t > OVERLAP_TOKENS && overlapUnits.length > 0) break;
      overlapUnits.unshift(bufferUnits[i]);
      ovTokens += t;
      if (ovTokens >= OVERLAP_TOKENS) break;
    }
    bufferUnits = overlapUnits;
    bufferTokens = ovTokens;
  };

  for (const unit of units) {
    const uTokens = estimateTokens(unit.text);
    if (bufferTokens + uTokens > TARGET_CHUNK_TOKENS && bufferTokens >= MIN_CHUNK_TOKENS) {
      flushChunk();
    } else if (bufferTokens + uTokens > MAX_CHUNK_TOKENS && bufferUnits.length > 0) {
      flushChunk();
    }
    bufferUnits.push(unit);
    bufferTokens += uTokens;
  }

  // Flush final chunk (avoid duplicate if identical to previous overlap-only tail)
  if (bufferUnits.length > 0) {
    const finalText = bufferUnits.map((u) => u.text).join("\n\n").trim();
    const prev = chunks[chunks.length - 1];
    if (!prev || prev.text !== finalText) {
      const pageNumbers = [...new Set(bufferUnits.map((u) => u.pageNumber))].sort((a, b) => a - b);
      chunks.push({
        chunkId: `${documentId}-chunk-${String(chunkIndex).padStart(4, "0")}`,
        documentId,
        filename,
        chunkIndex,
        pageNumber: pageNumbers[0],
        pageNumbers,
        text: finalText,
        tokenCount: estimateTokens(finalText),
      });
    }
  }

  return chunks;
}

/** Persistent JSON Vector Store Manager */
export class PdfRagStore {
  constructor(storePath = DEFAULT_STORE_PATH) {
    this.storePath = storePath;
    this.data = { documents: [], chunks: [] };
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.storePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.storePath, "utf8"));
        if (Array.isArray(parsed.documents) && Array.isArray(parsed.chunks)) {
          this.data = parsed;
        }
      }
    } catch {
      this.data = { documents: [], chunks: [] };
    }
  }

  save() {
    const dir = path.dirname(this.storePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.storePath, JSON.stringify(this.data), "utf8");
  }

  listDocuments(userId) {
    return this.data.documents
      .filter((d) => !userId || d.userId === userId)
      .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  }

  getDocument(id) {
    return this.data.documents.find((d) => d.id === id) ?? null;
  }

  async ingestPdf({ buffer, filename, userId = "default", sessionId = null, forceReprocess = false }) {
    const cleanName = path.basename(filename || "uploaded.pdf").replace(/[^\w.\- ()]/g, "_");
    const contentHash = crypto.createHash("sha256").update(buffer).digest("hex");

    // Avoid regenerating embeddings for unchanged documents
    const existing = this.data.documents.find(
      (d) => d.userId === userId && (d.contentHash === contentHash || d.filename === cleanName),
    );
    if (existing && existing.contentHash === contentHash && !forceReprocess) {
      return { document: existing, reused: true };
    }

    const extracted = await extractPdfPages(buffer);
    if (extracted.pageCount === 0) {
      throw new Error("This PDF contains no pages.");
    }

    const docId = existing?.id || `pdf-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    let pagesToChunk = extracted.pages;
    let ocrUsed = false;
    let ocrPages = 0;

    if (extracted.needsOcr || extracted.pages.some((p) => (p.text || "").trim().length < 30)) {
      try {
        const ocrRes = await runPdfOcr(buffer, extracted.pages, { langs: "eng+tam", scale: 2.0 });
        if (ocrRes.totalChars >= 10) {
          pagesToChunk = ocrRes.pages;
          ocrUsed = ocrRes.ocrPages > 0;
          ocrPages = ocrRes.ocrPages;
        }
      } catch {
        // Fall through to needs_ocr record below if OCR fails completely
      }
    }

    const totalExtractedChars = pagesToChunk.reduce((s, p) => s + (p.text?.length || 0), 0);
    if (totalExtractedChars < 10) {
      const docRecord = {
        id: docId,
        userId,
        sessionId,
        filename: cleanName,
        contentHash,
        pageCount: extracted.pageCount,
        chunkCount: 0,
        needsOcr: true,
        status: "needs_ocr",
        embeddingModel: EMBEDDING_MODEL,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        metadata: {
          sizeBytes: buffer.length,
          totalChars: totalExtractedChars,
        },
      };
      this.removeDocument(docId);
      this.data.documents.push(docRecord);
      this.save();
      return { document: docRecord, reused: false };
    }

    const rawChunks = chunkPdfPages({
      documentId: docId,
      filename: cleanName,
      pages: pagesToChunk,
    });

    if (rawChunks.length === 0) {
      throw new Error("No extractable text found in this PDF.");
    }

    const embeddings = await embedTexts(rawChunks.map((c) => c.text), 8);
    const enrichedChunks = rawChunks.map((c, idx) => ({
      ...c,
      userId,
      embedding: embeddings[idx],
      metadata: {
        filename: cleanName,
        pageNumber: c.pageNumber,
        pageNumbers: c.pageNumbers,
        tokenCount: c.tokenCount,
        embeddingModel: EMBEDDING_MODEL,
      },
      createdAt: now,
    }));

    // Replace old chunks cleanly when reprocessing an updated document
    this.removeDocument(docId);

    const docRecord = {
      id: docId,
      userId,
      sessionId,
      filename: cleanName,
      contentHash,
      pageCount: extracted.pageCount,
      chunkCount: enrichedChunks.length,
      needsOcr: false,
      status: "ready",
      embeddingModel: EMBEDDING_MODEL,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      metadata: {
        sizeBytes: buffer.length,
        totalChars: totalExtractedChars,
        ocrUsed,
        ocrPages,
        avgTokensPerChunk: Math.round(
          enrichedChunks.reduce((s, c) => s + c.tokenCount, 0) / enrichedChunks.length,
        ),
      },
    };

    this.data.documents.push(docRecord);
    this.data.chunks.push(...enrichedChunks);
    this.save();

    return { document: docRecord, reused: false };
  }

  removeDocument(docId) {
    this.data.documents = this.data.documents.filter((d) => d.id !== docId);
    this.data.chunks = this.data.chunks.filter((c) => c.documentId !== docId);
    this.save();
  }

  async search({ question, userId, documentIds = [], topK = 5, threshold = 0.25 }) {
    const cleanQ = (question || "").trim();
    if (!cleanQ) return { chunks: [], notFound: true };

    // Filter strictly to the requesting user and selected document IDs BEFORE similarity ranking
    const idSet = Array.isArray(documentIds) && documentIds.length > 0 ? new Set(documentIds) : null;
    const candidates = this.data.chunks.filter((c) => {
      if (userId && c.userId !== userId) return false;
      if (idSet && !idSet.has(c.documentId)) return false;
      return true;
    });

    if (candidates.length === 0) return { chunks: [], notFound: true };

    const [queryEmbedding] = await embedTexts([cleanQ], 1);
    const qWords = cleanQ
      .toLowerCase()
      .split(/[^a-z0-9\u0B80-\u0BFF]+/)
      .filter((w) => w.length >= 3);

    const scored = candidates.map((c) => {
      const semantic = cosineSimilarity(queryEmbedding, c.embedding);
      const tLower = c.text.toLowerCase();
      const kwHits = qWords.reduce((acc, w) => acc + (tLower.includes(w) ? 1 : 0), 0);
      const kwBoost = qWords.length > 0 ? Math.min(0.12, (kwHits / qWords.length) * 0.12) : 0;
      return {
        chunkId: c.chunkId,
        documentId: c.documentId,
        filename: c.filename,
        pageNumber: c.pageNumber,
        pageNumbers: c.pageNumbers || [c.pageNumber],
        text: c.text,
        tokenCount: c.tokenCount,
        semanticScore: Math.round(semantic * 1000) / 1000,
        score: Math.round((semantic + kwBoost) * 1000) / 1000,
      };
    });

    // Deduplicate near-identical texts, apply threshold, take Top-K (default 5)
    const seenTexts = new Set();
    const results = scored
      .filter((item) => item.semanticScore >= threshold || item.score >= threshold + 0.08)
      .sort((a, b) => b.score - a.score)
      .filter((item) => {
        const sig = item.text.slice(0, 120);
        if (seenTexts.has(sig)) return false;
        seenTexts.add(sig);
        return true;
      })
      .slice(0, topK);

    return {
      chunks: results,
      notFound: results.length === 0,
      totalCandidates: candidates.length,
    };
  }
}

export const defaultPdfRagStore = new PdfRagStore();
