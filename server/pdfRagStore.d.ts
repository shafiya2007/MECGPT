export interface PdfChunkResult {
  chunkId: string;
  documentId: string;
  filename: string;
  pageNumber: number;
  pageNumbers: number[];
  text: string;
  tokenCount: number;
  semanticScore: number;
  score: number;
}

export interface PdfDocumentRecord {
  id: string;
  userId: string;
  sessionId: string | null;
  filename: string;
  contentHash: string;
  pageCount: number;
  chunkCount: number;
  needsOcr: boolean;
  status: "processing" | "ready" | "needs_ocr" | "failed";
  embeddingModel: string;
  createdAt: string;
  updatedAt: string;
  metadata: Record<string, unknown>;
}

export const EMBEDDING_MODEL: string;
export class PdfRagStore {
  constructor(storePath?: string);
  listDocuments(userId?: string): PdfDocumentRecord[];
  getDocument(id: string): PdfDocumentRecord | null;
  ingestPdf(opts: {
    buffer: Buffer;
    filename: string;
    userId?: string;
    sessionId?: string | null;
    forceReprocess?: boolean;
  }): Promise<{ document: PdfDocumentRecord; reused: boolean }>;
  removeDocument(docId: string): void;
  search(opts: {
    question: string;
    userId?: string;
    documentIds?: string[];
    topK?: number;
    threshold?: number;
  }): Promise<{ chunks: PdfChunkResult[]; notFound: boolean; totalCandidates?: number }>;
}

export const defaultPdfRagStore: PdfRagStore;
