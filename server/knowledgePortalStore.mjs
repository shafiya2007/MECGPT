// Real Backend Store for Faculty & HOD Knowledge Management Portal
// Reuses existing local PDF extraction, chunking, and multilingual embedding pipeline from pdfRagStore.mjs.
// Strictly enforces approval workflow: ONLY status="approved" && aiIndexed=true chunks are searchable by students.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import {
  EMBEDDING_MODEL,
  cleanPageText,
  chunkPdfPages,
  cosineSimilarity,
  embedTexts,
  extractPdfPages,
} from "./pdfRagStore.mjs";
import { runPdfOcr } from "./pdfOcr.mjs";

export const KNOWLEDGE_CATEGORIES = [
  "Academic Information",
  "Subject Notes",
  "Syllabus",
  "Question Papers",
  "Examination Updates",
  "College Events",
  "Sports & Tournaments",
  "Workshops & Seminars",
  "Placement Information",
  "Department Information",
  "Announcements",
  "General Campus Information",
];

export const ALLOWED_EXTENSIONS = [
  ".pdf",
  ".doc",
  ".docx",
  ".ppt",
  ".pptx",
  ".xls",
  ".xlsx",
  ".csv",
  ".txt",
];

const DEFAULT_STORE_PATH = path.resolve(process.cwd(), "data", "knowledge_portal_store.json");
const DEFAULT_UPLOAD_DIR = path.resolve(process.cwd(), "data", "knowledge_uploads");

/** Extracts readable UTF-8/XML text from OOXML zip buffers (DOCX/PPTX/XLSX) without heavy dependencies. */
function extractTextFromZipBuffer(buffer) {
  const texts = [];
  let offset = 0;
  // Scan local file headers (PK\x03\x04)
  while (offset + 30 < buffer.length) {
    if (
      buffer[offset] === 0x50 &&
      buffer[offset + 1] === 0x4b &&
      buffer[offset + 2] === 0x03 &&
      buffer[offset + 3] === 0x04
    ) {
      const method = buffer.readUInt16LE(offset + 8);
      const compSize = buffer.readUInt32LE(offset + 18);
      const nameLen = buffer.readUInt16LE(offset + 26);
      const extraLen = buffer.readUInt16LE(offset + 28);
      const nameStart = offset + 30;
      const fileName = buffer.subarray(nameStart, nameStart + nameLen).toString("utf8");
      const dataStart = nameStart + nameLen + extraLen;
      const dataEnd = dataStart + compSize;

      if (dataEnd > buffer.length || compSize === 0) {
        offset = nameStart + nameLen + extraLen;
        continue;
      }

      const isTextXml =
        /(word\/document\.xml|ppt\/slides\/slide\d+\.xml|xl\/sharedStrings\.xml|xl\/worksheets\/sheet\d+\.xml)$/i.test(
          fileName,
        );

      if (isTextXml) {
        try {
          const raw = buffer.subarray(dataStart, dataEnd);
          const xml = (method === 8 ? zlib.inflateRawSync(raw) : raw).toString("utf8");
          const stripped = xml
            .replace(/<\/(w:p|a:p|row|si)>/g, "\n")
            .replace(/<[^>]+>/g, " ")
            .replace(/&amp;/g, "&")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&quot;/g, '"');
          const cleaned = cleanPageText(stripped);
          if (cleaned) texts.push(cleaned);
        } catch {
          // ignore malformed entry
        }
      }
      offset = dataEnd;
    } else {
      offset += 1;
    }
  }
  return texts.join("\n\n").trim();
}

/** Extracts text pages from supported document formats. */
export async function extractDocumentText(buffer, filename) {
  const ext = path.extname(filename || "").toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    throw new Error(`Unsupported file format (${ext || "unknown"}). Allowed: ${ALLOWED_EXTENSIONS.join(", ")}`);
  }

  if (ext === ".pdf") {
    const res = await extractPdfPages(buffer);
    const hasSparsePages = res.pages.some((p) => (p.text || "").trim().length < 30);
    return {
      pages: res.pages,
      pageCount: res.pageCount,
      needsOcr: res.needsOcr || hasSparsePages,
      totalChars: res.totalChars,
    };
  }

  if (ext === ".txt" || ext === ".csv") {
    const text = cleanPageText(buffer.toString("utf8"));
    return {
      pages: [{ pageNumber: 1, text }],
      pageCount: 1,
      needsOcr: text.length < 5,
    };
  }

  if (ext === ".docx" || ext === ".pptx" || ext === ".xlsx") {
    const text = extractTextFromZipBuffer(buffer);
    return {
      pages: [{ pageNumber: 1, text }],
      pageCount: 1,
      needsOcr: text.length < 10,
    };
  }

  // Legacy binary .doc / .ppt / .xls — best-effort printable ASCII/UTF-8 scan
  const ascii = buffer
    .toString("latin1")
    .replace(/[^\x20-\x7E\n\r\t]/g, " ")
    .replace(/[ ]{2,}/g, " ");
  const text = cleanPageText(ascii).slice(0, 50_000);
  return {
    pages: [{ pageNumber: 1, text }],
    pageCount: 1,
    needsOcr: text.length < 20,
  };
}

export class KnowledgePortalStore {
  constructor(storePath = DEFAULT_STORE_PATH, uploadDir = DEFAULT_UPLOAD_DIR) {
    this.storePath = storePath;
    this.uploadDir = uploadDir;
    this.data = { items: [], chunks: [], audit: [] };
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.storePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.storePath, "utf8"));
        if (Array.isArray(parsed.items) && Array.isArray(parsed.chunks)) {
          this.data = {
            items: parsed.items,
            chunks: parsed.chunks,
            audit: Array.isArray(parsed.audit) ? parsed.audit : [],
          };
        }
      }
    } catch {
      this.data = { items: [], chunks: [], audit: [] };
    }
  }

  save() {
    const dir = path.dirname(this.storePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.storePath, JSON.stringify(this.data), "utf8");
  }

  addAudit({ actorId, actorName, actorRole, action, itemId, title, detail }) {
    this.data.audit.unshift({
      id: `kaud-${crypto.randomUUID().slice(0, 8)}`,
      actorId,
      actorName,
      actorRole,
      action,
      itemId,
      title,
      detail,
      createdAt: new Date().toISOString(),
    });
    if (this.data.audit.length > 500) this.data.audit = this.data.audit.slice(0, 500);
  }

  listItems({ role = "admin", userId, deptCode, category, status, search } = {}) {
    const q = (search || "").trim().toLowerCase();
    return this.data.items
      .filter((item) => {
        if (role === "student" && !(item.status === "approved" && item.aiIndexed)) return false;
        if (role === "faculty" && userId && item.uploadedBy !== userId && !(item.status === "approved" && item.aiIndexed)) {
          return false;
        }
        if (role === "hod" && deptCode && item.deptCode !== deptCode) return false;
        if (deptCode && role !== "hod" && item.deptCode !== deptCode) return false;
        if (category && item.category !== category) return false;
        if (status && item.status !== status) return false;
        if (q) {
          const hay = `${item.title} ${item.category} ${item.filename || ""} ${item.subjectCode || ""} ${item.uploaderName} ${item.deptCode}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  }

  listAudit({ role = "admin", deptCode } = {}) {
    if (role === "admin") return this.data.audit;
    if (role === "hod" && deptCode) {
      const deptIds = new Set(this.data.items.filter((i) => i.deptCode === deptCode).map((i) => i.id));
      return this.data.audit.filter((a) => deptIds.has(a.itemId));
    }
    return [];
  }

  getItem(id) {
    return this.data.items.find((i) => i.id === id) ?? null;
  }

  removeChunksForItem(itemId) {
    this.data.chunks = this.data.chunks.filter((c) => c.itemId !== itemId);
  }

  /** Saves original file securely to data/knowledge_uploads/ */
  storeFile(itemId, filename, buffer) {
    if (!fs.existsSync(this.uploadDir)) fs.mkdirSync(this.uploadDir, { recursive: true });
    const safeName = path.basename(filename).replace(/[^\w.\- ()]/g, "_");
    const dest = path.join(this.uploadDir, `${itemId}_${safeName}`);
    fs.writeFileSync(dest, buffer);
    return { safeName, storagePath: dest };
  }

  /** Indexes an approved item into real vector chunks (replaces old chunks atomically). */
  async indexItem(item) {
    const idx = this.data.items.findIndex((x) => x.id === item.id);
    if (idx === -1) throw new Error("Knowledge item not found.");

    this.data.items[idx].status = "processing";
    this.data.items[idx].processingStage = "Extracting";
    this.data.items[idx].ocrUsed = false;
    this.data.items[idx].ocrPages = 0;
    this.data.items[idx].failureReason = null;
    this.data.items[idx].aiIndexed = false;
    this.save();

    try {
      let pages = [{ pageNumber: 1, text: cleanPageText(item.rawText || "") }];
      if (item.sourceType === "file" && item.storagePath && fs.existsSync(item.storagePath)) {
        const buffer = fs.readFileSync(item.storagePath);
        const ext = path.extname(item.filename || "").toLowerCase();
        const extracted = await extractDocumentText(buffer, item.filename || "doc.txt");

        pages = extracted.pages;
        this.data.items[idx].pageCount = extracted.pageCount;

        // Automatically trigger English + Tamil OCR for scanned PDFs or mixed PDFs with image-only pages
        if (ext === ".pdf" && extracted.needsOcr) {
          this.data.items[idx].processingStage = "OCR Processing";
          this.save();

          const ocrRes = await runPdfOcr(buffer, extracted.pages, {
            langs: "eng+tam",
            scale: 2.0,
          });
          pages = ocrRes.pages;
          this.data.items[idx].pageCount = ocrRes.pageCount;
          this.data.items[idx].ocrUsed = ocrRes.ocrPages > 0;
          this.data.items[idx].ocrPages = ocrRes.ocrPages;

          if (ocrRes.totalChars < 10) {
            throw new Error(
              "OCR could not detect readable text in this PDF. Ensure the scan is legible or upload a higher-resolution copy.",
            );
          }
        } else if (extracted.needsOcr) {
          throw new Error("No extractable text found in this document.");
        }
      }

      this.data.items[idx].processingStage = "Chunking";
      this.save();

      const rawChunks = chunkPdfPages({
        documentId: item.id,
        filename: item.filename || `${item.title}.txt`,
        pages,
      });

      if (rawChunks.length === 0) {
        throw new Error("Document contains no searchable text to index.");
      }

      this.data.items[idx].processingStage = "Embedding";
      this.save();

      const embeddings = await embedTexts(
        rawChunks.map((c) => `${item.title} (${item.category})\n\n${c.text}`),
        8,
      );

      // Remove outdated chunks before inserting fresh version
      this.removeChunksForItem(item.id);

      const enriched = rawChunks.map((c, i) => ({
        chunkId: `${item.id}-v${item.version}-c${i}`,
        itemId: item.id,
        title: item.title,
        category: item.category,
        deptCode: item.deptCode,
        subjectCode: item.subjectCode || "",
        filename: item.filename || item.title,
        pageNumber: c.pageNumber,
        pageNumbers: c.pageNumbers || [c.pageNumber],
        text: c.text,
        version: item.version,
        updatedAt: new Date().toISOString(),
        embedding: embeddings[i],
      }));

      this.data.chunks.push(...enriched);
      this.data.items[idx].status = "approved";
      this.data.items[idx].processingStage = "AI Synced";
      this.data.items[idx].aiIndexed = true;
      this.data.items[idx].chunkCount = enriched.length;
      this.data.items[idx].failureReason = null;
      this.data.items[idx].embeddingModel = EMBEDDING_MODEL;
      this.data.items[idx].updatedAt = new Date().toISOString();
      this.save();
      return this.data.items[idx];
    } catch (err) {
      this.removeChunksForItem(item.id);
      this.data.items[idx].status = "failed";
      this.data.items[idx].processingStage = "Failed";
      this.data.items[idx].aiIndexed = false;
      this.data.items[idx].chunkCount = 0;
      this.data.items[idx].failureReason = err instanceof Error ? err.message : "Indexing failed.";
      this.data.items[idx].updatedAt = new Date().toISOString();
      this.save();
      return this.data.items[idx];
    }
  }

  /** Creates a new knowledge item (file or manual). Faculty -> pending; HOD/Admin -> approved + indexed! */
  async createItem({
    title,
    category,
    deptCode = "CSE",
    subjectCode = "",
    academicYear = "2026-2027",
    semester = "",
    sourceType = "manual",
    filename = "",
    mimeType = "text/plain",
    buffer = null,
    rawText = "",
    uploadedBy = "FAC002",
    uploaderName = "Faculty",
    uploaderRole = "faculty",
  }) {
    if (!title || !title.trim()) throw new Error("Document title is required.");
    const safeCategory = KNOWLEDGE_CATEGORIES.includes(category)
      ? category
      : "General Campus Information";

    let contentHash = "";
    if (sourceType === "file" && buffer) {
      const ext = path.extname(filename).toLowerCase();
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        throw new Error(`Unsupported file type (${ext}). Allowed: ${ALLOWED_EXTENSIONS.join(", ")}`);
      }
      if (buffer.length === 0) throw new Error("Uploaded file is empty.");
      if (buffer.length > 25 * 1024 * 1024) throw new Error("File exceeds 25 MB limit.");
      contentHash = crypto.createHash("sha256").update(buffer).digest("hex");
    } else {
      if (!rawText || !rawText.trim()) throw new Error("Manual knowledge content cannot be empty.");
      contentHash = crypto.createHash("sha256").update(rawText).digest("hex");
    }

    // Prevent duplicate identical uploads in same department
    const dup = this.data.items.find(
      (i) => i.deptCode === deptCode && i.contentHash === contentHash && i.status !== "rejected",
    );
    if (dup) {
      return { item: dup, duplicate: true };
    }

    const id = `kb-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    let safeName = filename;
    let storagePath = null;
    if (sourceType === "file" && buffer) {
      const stored = this.storeFile(id, filename, buffer);
      safeName = stored.safeName;
      storagePath = stored.storagePath;
    }

    const autoApprove = uploaderRole === "hod" || uploaderRole === "admin";
    const item = {
      id,
      title: title.trim(),
      category: safeCategory,
      deptCode: deptCode.trim() || "CSE",
      subjectCode: subjectCode.trim(),
      academicYear: academicYear.trim(),
      semester: semester ? String(semester) : "",
      sourceType,
      filename: sourceType === "file" ? safeName : `${title.trim().slice(0, 40)}.txt`,
      storagePath,
      mimeType,
      contentHash,
      rawText: sourceType === "manual" ? rawText : "",
      pageCount: 1,
      status: autoApprove ? "approved" : "pending",
      aiIndexed: false,
      failureReason: null,
      chunkCount: 0,
      version: 1,
      versionHistory: [
        { version: 1, note: "Initial submission", actor: uploaderName, at: now },
      ],
      uploadedBy,
      uploaderName,
      uploaderRole,
      reviewerId: autoApprove ? uploadedBy : null,
      reviewNote: autoApprove ? "Auto-approved on HOD/Admin publish" : null,
      reviewedAt: autoApprove ? now : null,
      createdAt: now,
      updatedAt: now,
    };

    this.data.items.push(item);
    this.addAudit({
      actorId: uploadedBy,
      actorName: uploaderName,
      actorRole: uploaderRole,
      action: autoApprove ? "PUBLISH" : "SUBMIT",
      itemId: id,
      title: item.title,
      detail: `${sourceType} upload in ${item.category} (${item.deptCode})`,
    });
    this.save();

    if (autoApprove) {
      const indexed = await this.indexItem(item);
      return { item: indexed, duplicate: false };
    }
    return { item, duplicate: false };
  }

  /** Edits or replaces an existing item, increments version, removes stale chunks, and re-indexes if approved. */
  async updateItem(id, updates, actor) {
    const idx = this.data.items.findIndex((i) => i.id === id);
    if (idx === -1) throw new Error("Knowledge item not found.");
    const item = this.data.items[idx];

    const isOwner = item.uploadedBy === actor.userId;
    const isDeptHod = actor.role === "hod" && item.deptCode === actor.deptCode;
    const isAdmin = actor.role === "admin";
    if (!isOwner && !isDeptHod && !isAdmin) {
      throw new Error("Permission denied to edit this document.");
    }

    const now = new Date().toISOString();
    let contentChanged = false;

    if (updates.title?.trim()) item.title = updates.title.trim();
    if (updates.category && KNOWLEDGE_CATEGORIES.includes(updates.category)) {
      item.category = updates.category;
    }
    if (updates.subjectCode !== undefined) item.subjectCode = String(updates.subjectCode).trim();
    if (updates.academicYear !== undefined) item.academicYear = String(updates.academicYear).trim();
    if (updates.semester !== undefined) item.semester = String(updates.semester);

    if (updates.buffer && updates.filename) {
      const stored = this.storeFile(id, updates.filename, updates.buffer);
      item.sourceType = "file";
      item.filename = stored.safeName;
      item.storagePath = stored.storagePath;
      item.mimeType = updates.mimeType || item.mimeType;
      item.contentHash = crypto.createHash("sha256").update(updates.buffer).digest("hex");
      contentChanged = true;
    } else if (typeof updates.rawText === "string" && updates.rawText.trim()) {
      item.sourceType = "manual";
      item.rawText = updates.rawText;
      item.contentHash = crypto.createHash("sha256").update(updates.rawText).digest("hex");
      contentChanged = true;
    }

    if (contentChanged) {
      item.version += 1;
      item.versionHistory = [
        { version: item.version, note: "Replaced content", actor: actor.name, at: now },
        ...(item.versionHistory || []),
      ];
      // Always remove old chunks immediately so outdated info is NEVER served!
      this.removeChunksForItem(id);
      item.aiIndexed = false;
      item.chunkCount = 0;

      if (actor.role === "faculty") {
        item.status = "pending";
        item.reviewNote = "Re-submitted updated version for HOD approval";
      }
    }

    item.updatedAt = now;
    this.addAudit({
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.role,
      action: contentChanged ? "REPLACE" : "EDIT",
      itemId: id,
      title: item.title,
      detail: `Updated to v${item.version}`,
    });
    this.save();

    if (contentChanged && item.status === "approved") {
      return this.indexItem(item);
    }
    return item;
  }

  /** HOD / Admin approves or rejects a faculty submission. Approval triggers real AI indexing! */
  async reviewItem(id, decision, note, actor) {
    const idx = this.data.items.findIndex((i) => i.id === id);
    if (idx === -1) throw new Error("Knowledge item not found.");
    const item = this.data.items[idx];

    const isDeptHod = actor.role === "hod" && item.deptCode === actor.deptCode;
    const isAdmin = actor.role === "admin";
    if (!isDeptHod && !isAdmin) {
      throw new Error("Only the department HOD or Admin can approve/reject submissions.");
    }

    const now = new Date().toISOString();
    item.reviewerId = actor.userId;
    item.reviewNote = (note || "").trim() || (decision === "approve" ? "Approved" : "Rejected");
    item.reviewedAt = now;
    item.updatedAt = now;

    if (decision === "reject") {
      item.status = "rejected";
      item.aiIndexed = false;
      item.chunkCount = 0;
      this.removeChunksForItem(id);
      this.addAudit({
        actorId: actor.userId,
        actorName: actor.name,
        actorRole: actor.role,
        action: "REJECT",
        itemId: id,
        title: item.title,
        detail: item.reviewNote,
      });
      this.save();
      return item;
    }

    item.status = "approved";
    this.addAudit({
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.role,
      action: "APPROVE",
      itemId: id,
      title: item.title,
      detail: item.reviewNote,
    });
    this.save();
    return this.indexItem(item);
  }

  /** Retries indexing for a failed approved document. */
  async retryIndex(id, actor) {
    const item = this.getItem(id);
    if (!item) throw new Error("Knowledge item not found.");
    if (actor.role !== "admin" && !(actor.role === "hod" && item.deptCode === actor.deptCode)) {
      throw new Error("Permission denied.");
    }
    item.status = "approved";
    this.addAudit({
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.role,
      action: "RETRY_INDEX",
      itemId: id,
      title: item.title,
      detail: "Retried AI embedding pipeline",
    });
    return this.indexItem(item);
  }

  /** Deletes item metadata, stored file, AND all associated AI vector chunks. */
  deleteItem(id, actor) {
    const item = this.getItem(id);
    if (!item) throw new Error("Knowledge item not found.");
    const isOwner = item.uploadedBy === actor.userId;
    const isDeptHod = actor.role === "hod" && item.deptCode === actor.deptCode;
    const isAdmin = actor.role === "admin";
    if (!isOwner && !isDeptHod && !isAdmin) {
      throw new Error("Permission denied to delete this document.");
    }

    if (item.storagePath && fs.existsSync(item.storagePath)) {
      try {
        fs.unlinkSync(item.storagePath);
      } catch {
        // ignore unlink error
      }
    }
    this.removeChunksForItem(id);
    this.data.items = this.data.items.filter((i) => i.id !== id);
    this.addAudit({
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.role,
      action: "DELETE",
      itemId: id,
      title: item.title,
      detail: "Removed document and all AI vector chunks",
    });
    this.save();
    return { deleted: true, id };
  }

  /** Searches ONLY approved & AI-indexed campus knowledge chunks (never pending/rejected/failed). */
  async searchApproved({ question, topK = 5, threshold = 0.24, deptCode = "" }) {
    const q = (question || "").trim();
    if (!q) return { chunks: [], notFound: true };

    const approvedIds = new Set(
      this.data.items
        .filter(
          (i) =>
            i.status === "approved" &&
            i.aiIndexed === true &&
            (!deptCode || i.deptCode === deptCode),
        )
        .map((i) => i.id),
    );
    const candidates = this.data.chunks.filter((c) => approvedIds.has(c.itemId));
    if (candidates.length === 0) return { chunks: [], notFound: true };

    const [queryEmbedding] = await embedTexts([q], 1);
    const qWords = q
      .toLowerCase()
      .split(/[^a-z0-9\u0B80-\u0BFF]+/)
      .filter((w) => w.length >= 3);

    const scored = candidates.map((c) => {
      const semantic = cosineSimilarity(queryEmbedding, c.embedding);
      const tLow = `${c.title} ${c.category} ${c.text}`.toLowerCase();
      const kwHits = qWords.reduce((acc, w) => acc + (tLow.includes(w) ? 1 : 0), 0);
      const kwBoost = qWords.length > 0 ? Math.min(0.18, (kwHits / qWords.length) * 0.18) : 0;
      return {
        chunkId: c.chunkId,
        itemId: c.itemId,
        title: c.title,
        category: c.category,
        deptCode: c.deptCode,
        filename: c.filename,
        pageNumber: c.pageNumber,
        pageNumbers: c.pageNumbers || [c.pageNumber],
        version: c.version,
        updatedAt: c.updatedAt,
        text: c.text,
        semanticScore: Math.round(semantic * 1000) / 1000,
        score: Math.round((semantic + kwBoost) * 1000) / 1000,
      };
    });

    const results = scored
      .filter((r) => r.semanticScore >= threshold || r.score >= threshold + 0.1)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    return { chunks: results, notFound: results.length === 0 };
  }
}

export const defaultKnowledgePortalStore = new KnowledgePortalStore();
