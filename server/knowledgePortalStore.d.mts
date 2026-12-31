export interface KnowledgePortalItem {
  id: string;
  title: string;
  category: string;
  deptCode: string;
  subjectCode: string;
  academicYear: string;
  semester: string;
  sourceType: "file" | "manual";
  filename: string;
  mimeType: string;
  pageCount: number;
  status: "pending" | "approved" | "rejected" | "processing" | "failed";
  aiIndexed: boolean;
  failureReason: string | null;
  chunkCount: number;
  version: number;
  versionHistory: Array<{ version: number; note: string; actor: string; at: string }>;
  uploadedBy: string;
  uploaderName: string;
  uploaderRole: string;
  reviewerId: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const KNOWLEDGE_CATEGORIES: string[];
export const ALLOWED_EXTENSIONS: string[];

export class KnowledgePortalStore {
  constructor(storePath?: string, uploadDir?: string);
  listItems(filters?: Record<string, string | undefined>): KnowledgePortalItem[];
  listAudit(filters?: { role?: string; deptCode?: string }): Array<Record<string, unknown>>;
  getItem(id: string): KnowledgePortalItem | null;
  createItem(opts: Record<string, unknown>): Promise<{ item: KnowledgePortalItem; duplicate: boolean }>;
  updateItem(id: string, updates: Record<string, unknown>, actor: Record<string, unknown>): Promise<KnowledgePortalItem>;
  reviewItem(id: string, decision: "approve" | "reject", note: string, actor: Record<string, unknown>): Promise<KnowledgePortalItem>;
  retryIndex(id: string, actor: Record<string, unknown>): Promise<KnowledgePortalItem>;
  deleteItem(id: string, actor: Record<string, unknown>): { deleted: boolean; id: string };
  searchApproved(opts: { question: string; topK?: number; threshold?: number; deptCode?: string }): Promise<{ chunks: Array<Record<string, unknown>>; notFound: boolean }>;
}

export const defaultKnowledgePortalStore: KnowledgePortalStore;
