import { create } from "zustand";
import {
  DEFAULT_APP_SETTINGS,
  DEMO_USERS,
  demoData,
  GUEST_USER,
  maskIdentifier,
} from "@/lib/demoDb";
import { answerCampusQuestion, buildAuthorizedContext, isCollegeQuery } from "@/lib/chatEngine";
import type {
  AnnouncementRecord,
  AppSettings,
  AttendanceRecord,
  AuditLogEntry,
  AuthUser,
  ChatMessage,
  ChatSession,
  DataRequestEntry,
  EventRecord,
  FeeLedgerRecord,
  FeePaymentRecord,
  InternalMarkRecord,
  KnowledgeDoc,
  Language,
  LeaveRecord,
  NotificationRecord,
  ThemeMode,
  UploadedPdfDoc,
  UserRole,
} from "@/types/domain";

interface AppState {
  user: AuthUser | null;
  theme: ThemeMode;
  language: Language;
  privacyAccepted: boolean;

  // Chat state
  sessions: ChatSession[];
  activeSessionId: string | null;
  messages: ChatMessage[];
  isThinking: boolean;

  // Mutable demo database state (starts from uploaded csv/* & knowledge_base/*)
  attendance: AttendanceRecord[];
  marks: InternalMarkRecord[];
  feeLedger: FeeLedgerRecord[];
  feePayments: FeePaymentRecord[];
  leaves: LeaveRecord[];
  announcements: AnnouncementRecord[];
  events: EventRecord[];
  notifications: NotificationRecord[];
  knowledgeBase: KnowledgeDoc[];
  auditLogs: AuditLogEntry[];
  dataRequests: DataRequestEntry[];
  settings: AppSettings;

  // Notification preferences (fees & exams are non-mutable per FR-NTF-04)
  notifPrefs: Record<string, boolean>;

  // Auth actions
  loginAsDemo: (role: UserRole) => void;
  loginWithEmail: (email: string) => { ok: boolean; error?: string };
  logout: () => void;
  acceptPrivacy: () => void;

  // Theme & Language
  setTheme: (theme: ThemeMode) => void;
  setLanguage: (lang: Language) => void;

  // Uploaded PDF RAG state
  uploadedPdfs: UploadedPdfDoc[];
  selectedPdfIds: string[];
  pdfBusy: boolean;
  pdfStatus: string | null;
  pdfError: string | null;

  // Chat actions
  createSession: (title?: string) => string;
  selectSession: (id: string) => void;
  renameSession: (id: string, title: string) => void;
  deleteSession: (id: string) => void;
  sendMessage: (text: string, voiceInput?: boolean) => Promise<void>;
  rateMessage: (id: string, rating: "helpful" | "not_helpful") => void;

  // PDF RAG actions
  loadUploadedPdfs: () => Promise<void>;
  uploadPdf: (file: File) => Promise<{ ok: boolean; error?: string }>;
  togglePdfSelection: (id: string) => void;
  deletePdf: (id: string) => Promise<void>;

  // Faculty / Student / HOD / Admin mutations (logged in auditLogs)
  markAttendance: (regNo: string, subjectCode: string, present: boolean) => void;
  updateInternalMark: (regNo: string, subjectCode: string, testName: string, score: number) => void;
  applyLeave: (payload: {
    leaveType: string;
    fromDate: string;
    toDate: string;
    days: number;
    reason: string;
  }) => { ok: boolean; error?: string };
  updateLeaveStatus: (leaveId: string, status: "Approved" | "Rejected") => void;
  postAnnouncement: (title: string, audience: string) => void;
  recordOfflinePayment: (regNo: string, amountInr: number, mode: string) => void;
  addEvent: (event: Omit<EventRecord, "event_id" | "is_demo">) => void;
  addKnowledgeDoc: (title: string, visibility: KnowledgeDoc["visibility"], content: string) => void;
  updateSettings: (partial: Partial<AppSettings>) => void;
  markNotificationRead: (id: string) => void;
  toggleNotifPref: (category: string) => void;
  submitDataRequest: (type: DataRequestEntry["request_type"], description: string) => void;
}

const initialTheme = (): ThemeMode => {
  if (typeof window === "undefined" || typeof window.localStorage?.getItem !== "function") return "dark";
  const saved = window.localStorage.getItem("campusgpt-theme");
  return saved === "light" || saved === "dark" || saved === "system" ? saved : "dark";
};

const initialLang = (): Language => {
  if (typeof window === "undefined" || typeof window.localStorage?.getItem !== "function") return "en";
  return window.localStorage.getItem("campusgpt-lang") === "ta" ? "ta" : "en";
};

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  const prefersDark =
    typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const isDark = theme === "dark" || (theme === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", isDark);
}

const makeId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

export const useAppStore = create<AppState>((set, get) => ({
  user: null,
  theme: initialTheme(),
  language: initialLang(),
  privacyAccepted: false,

  sessions: [],
  activeSessionId: null,
  messages: [],
  isThinking: false,

  uploadedPdfs: [],
  selectedPdfIds: [],
  pdfBusy: false,
  pdfStatus: null,
  pdfError: null,

  attendance: demoData.attendance_records.map((r) => ({ ...r })),
  marks: demoData.internal_marks.map((r) => ({ ...r })),
  feeLedger: demoData.fee_ledger.map((r) => ({ ...r })),
  feePayments: demoData.fee_payments.map((r) => ({ ...r })),
  leaves: demoData.leave_records.map((r) => ({ ...r })),
  announcements: demoData.announcements.map((r) => ({ ...r })),
  events: demoData.events.map((r) => ({ ...r })),
  notifications: demoData.notifications.map((r) => ({ ...r, read: false })),
  knowledgeBase: demoData.knowledge_base.map((d) => ({
    ...d,
    visibility: "public",
    status: "ready",
    version: 1,
  })),
  auditLogs: [
    {
      id: "AUD-INIT-1",
      actor_id: "ADMIN",
      actor_name: "Office Admin",
      action: "AUTH_EVENT",
      table_name: "app_settings",
      record_key: "attendance_threshold_pct",
      summary: "Loaded demo policy baseline (BR-01 to BR-10, is_demo=true)",
      created_at: "2026-12-24T09:00:00Z",
    },
  ],
  dataRequests: [],
  settings: { ...DEFAULT_APP_SETTINGS },

  notifPrefs: {
    attendance: true,
    fees: true,
    exams: true,
    assignments: true,
    notes: true,
    events: true,
  },

  loginAsDemo: (role) => {
    const selected =
      role === "guest" ? GUEST_USER : DEMO_USERS.find((u) => u.role === role) ?? DEMO_USERS[3];
    const sid = makeId("sess");
    set({
      user: selected,
      privacyAccepted: role === "guest" ? true : get().privacyAccepted,
      sessions:
        role === "guest"
          ? []
          : [
              {
                id: sid,
                user_id: selected.id,
                title: "CampusGPT Chat",
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              },
            ],
      activeSessionId: role === "guest" ? null : sid,
      messages: [],
    });
  },

  loginWithEmail: (email) => {
    const normalized = email.trim().toLowerCase();
    const match = DEMO_USERS.find((u) => u.email.toLowerCase() === normalized);
    if (!match) {
      return {
        ok: false,
        error:
          "Use one of the 4 demo logins (admin@dit.example.edu, hod.cse@dit.example.edu, karthik.raman@dit.example.edu, arun.kumar@student.dit.example.edu).",
      };
    }
    get().loginAsDemo(match.role);
    return { ok: true };
  },

  logout: () => set({ user: null, activeSessionId: null, messages: [], sessions: [] }),

  acceptPrivacy: () => set({ privacyAccepted: true }),

  setTheme: (theme) => {
    if (typeof window !== "undefined" && typeof window.localStorage?.setItem === "function") {
      window.localStorage.setItem("campusgpt-theme", theme);
    }
    applyThemeToDocument(theme);
    set({ theme });
  },

  setLanguage: (language) => {
    if (typeof window !== "undefined" && typeof window.localStorage?.setItem === "function") {
      window.localStorage.setItem("campusgpt-lang", language);
    }
    document.documentElement.lang = language;
    set({ language });
  },

  createSession: (title = "New conversation") => {
    const user = get().user;
    const id = makeId("sess");
    const now = new Date().toISOString();
    if (user && user.role !== "guest") {
      set((s) => ({
        sessions: [{ id, user_id: user.id, title, created_at: now, updated_at: now }, ...s.sessions],
        activeSessionId: id,
      }));
    } else {
      set({ activeSessionId: id });
    }
    return id;
  },

  selectSession: (id) => set({ activeSessionId: id }),

  renameSession: (id, title) =>
    set((s) => ({
      sessions: s.sessions.map((sess) => (sess.id === id ? { ...sess, title } : sess)),
    })),

  deleteSession: (id) =>
    set((s) => {
      const remaining = s.sessions.filter((sess) => sess.id !== id);
      return {
        sessions: remaining,
        messages: s.messages.filter((m) => m.session_id !== id),
        activeSessionId: s.activeSessionId === id ? (remaining[0]?.id ?? null) : s.activeSessionId,
      };
    }),

  sendMessage: async (text, voiceInput = false) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const state = get();
    const user = state.user ?? GUEST_USER;
    const sessionId = state.activeSessionId ?? state.createSession(trimmed.slice(0, 32));
    const userMsg: ChatMessage = {
      id: makeId("msg"),
      session_id: sessionId,
      role: "user",
      content: trimmed,
      language: state.language,
      voice_input: voiceInput,
      created_at: new Date().toISOString(),
    };

    set((s) => ({
      messages: [...s.messages, userMsg],
      isThinking: true,
      sessions: s.sessions.map((sess) =>
        sess.id === sessionId
          ? {
              ...sess,
              title: sess.title === "CampusGPT Chat" || sess.title === "New conversation" ? trimmed.slice(0, 32) : sess.title,
              updated_at: new Date().toISOString(),
            }
          : sess,
      ),
    }));

    // Simulated brief streaming latency (under NFR-PERF-01 2s budget)
    await new Promise((r) => setTimeout(r, 320));

    // 1. Run guardrails & intent classification first
    const latest = get();
    const res = answerCampusQuestion(trimmed, latest.language, user, {
      attendance: latest.attendance,
      marks: latest.marks,
      feeLedger: latest.feeLedger,
      knowledgeBase: latest.knowledgeBase,
    });

    let finalAnswer = res.answer;
    let finalIntent = res.intent;
    let finalSources = res.sources;
    let finalNotFound = res.not_found;
    let aiProvider: "groq" | "demo" = "demo";
    let aiModel: string | undefined;
    let aiKeySlot: number | undefined;
    let aiCached: boolean | undefined;
    let aiTokens: number | undefined;
    let aiError: string | undefined;
    let agentTrace: ChatMessage["agent_trace"];

    const history = latest.messages
      .filter((m) => m.session_id === sessionId && m.id !== userMsg.id)
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    const isPersonalOrCollege = isCollegeQuery(trimmed) || res.intent === "structured";
    const hasSelectedPdf = latest.selectedPdfIds.length > 0;
    const isPdfQuery =
      hasSelectedPdf &&
      res.intent !== "refused" &&
      res.intent !== "casual" &&
      !res.requires_login &&
      !isPersonalOrCollege;

    if (typeof fetch === "function" && res.intent !== "refused" && !res.requires_login) {
      // PATH A: Friendly Casual / Greeting / General Conversation -> Groq AI directly (NO college DB retrieval!)
      if (res.intent === "casual" || (!isPdfQuery && !isPersonalOrCollege && res.not_found)) {
        finalIntent = "casual";
        finalNotFound = false;
        finalSources = [];
        try {
          const apiRes = await fetch("/api/ai/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              message: trimmed,
              language: res.language,
              mode: "casual",
              role: user.role,
              userId: user.linked_id,
              history,
            }),
          });
          if (apiRes.ok) {
            const json = (await apiRes.json()) as {
              answer?: string;
              model?: string;
              keySlot?: number;
              tokensUsed?: number;
              agentTrace?: ChatMessage["agent_trace"];
            };
            if (json.answer?.trim()) {
              finalAnswer = json.answer.trim();
              aiProvider = "groq";
              aiModel = json.model;
              aiKeySlot = json.keySlot;
              aiTokens = json.tokensUsed;
              agentTrace = json.agentTrace;
            }
          } else {
            const errJson = (await apiRes.json().catch(() => ({}))) as { error?: string };
            aiError = errJson.error ?? `AI backend returned HTTP ${apiRes.status}`;
            finalAnswer =
              res.language === "ta"
                ? "AI சேவையை இப்போது இணைக்க முடியவில்லை. Settings-இல் உங்கள் GroqCloud API key-ஐ சரிபார்க்கவும்."
                : "Connect your GroqCloud API key in **Settings** to chat live with CampusGPT AI.";
          }
        } catch {
          finalAnswer =
            res.language === "ta"
              ? "AI backend இப்போது அணுக முடியவில்லை. மீண்டும் முயற்சிக்கவும்."
              : "Could not reach the live AI backend right now. Please try again in a moment.";
        }
      }
      // PATH B: Uploaded PDF RAG (real local embeddings + Top-K=5 vector retrieval + exact page citations!)
      else if (isPdfQuery) {
        finalIntent = "pdf_rag";
        try {
          const pdfRes = await fetch("/api/pdf/query", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              question: trimmed,
              userId: user.linked_id,
              documentIds: latest.selectedPdfIds,
              topK: 5,
              threshold: 0.22,
            }),
          });
          const pdfData = (await pdfRes.json()) as {
            chunks?: Array<{
              chunkId: string;
              documentId: string;
              filename: string;
              pageNumber: number;
              pageNumbers?: number[];
              text: string;
              score: number;
            }>;
            notFound?: boolean;
            error?: string;
          };

          const chunks = pdfData.chunks ?? [];
          if (!pdfRes.ok || pdfData.notFound || chunks.length === 0) {
            finalAnswer = "I couldn't find sufficient information about this topic in the uploaded PDF.";
            finalNotFound = true;
            finalSources = [];
          } else {
            const contextText = chunks
              .map((c, i) => {
                const pages = (c.pageNumbers?.length ? c.pageNumbers : [c.pageNumber]).join(", ");
                return `[PDF Chunk ${i + 1} | File: ${c.filename} | Page(s): ${pages} | Similarity: ${c.score}]\n${c.text}`;
              })
              .join("\n\n");

            finalSources = chunks.map((c) => {
              const pages = (c.pageNumbers?.length ? c.pageNumbers : [c.pageNumber]).join(", ");
              return {
                type: "document" as const,
                title: `${c.filename} — Page ${pages}`,
                id: c.chunkId,
                updated_at: new Date().toISOString().slice(0, 10),
                snippet: c.text.slice(0, 500),
              };
            });
            finalNotFound = false;

            const apiRes = await fetch("/api/ai/chat", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                message: trimmed,
                language: res.language,
                mode: "pdf_rag",
                role: user.role,
                userId: user.linked_id,
                context: contextText,
                history: history.slice(-6),
              }),
            });

            if (apiRes.ok) {
              const json = (await apiRes.json()) as {
                answer?: string;
                model?: string;
                keySlot?: number;
                cached?: boolean;
                tokensUsed?: number;
                agentTrace?: ChatMessage["agent_trace"];
              };
              if (json.answer?.trim()) {
                finalAnswer = json.answer.trim();
                aiProvider = "groq";
                aiModel = json.model;
                aiKeySlot = json.keySlot;
                aiCached = json.cached;
                aiTokens = json.tokensUsed;
                agentTrace = json.agentTrace;
                if (/couldn't find sufficient information/i.test(finalAnswer)) {
                  finalNotFound = true;
                  finalSources = [];
                }
              }
            } else {
              const errJson = (await apiRes.json().catch(() => ({}))) as { error?: string };
              aiError = errJson.error ?? `AI backend returned HTTP ${apiRes.status}`;
              finalAnswer = chunks
                .slice(0, 2)
                .map((c) => `> **${c.filename} (Page ${c.pageNumber})**\n> ${c.text.slice(0, 360)}...`)
                .join("\n\n");
            }
          }
        } catch {
          finalAnswer = "I couldn't search the uploaded PDF right now. Please ensure the backend server is running.";
          finalNotFound = true;
          finalSources = [];
        }
      }
      // PATH C: College Database & Knowledge Base RAG
      else {
        const isComplexOrRag =
          /(summari|explain|compare|why|how|quiz|draft|plan|detail|list|tell me|write|difference|12-mark|3-mark|சுருக்க|விளக்க|ஒப்பிட|எப்படி)/i.test(
            trimmed,
          );
        const shouldCallAi = res.intent !== "structured" || isComplexOrRag;

        if (shouldCallAi) {
          try {
            const authCtx = buildAuthorizedContext(trimmed, user, {
              attendance: latest.attendance,
              marks: latest.marks,
              feeLedger: latest.feeLedger,
              knowledgeBase: latest.knowledgeBase,
            });

            // Retrieve APPROVED & AI-indexed uploads from the Faculty & HOD Knowledge Portal
            let portalBlocks: string[] = [];
            let portalSources: typeof finalSources = [];
            try {
              const kpRes = await fetch("/api/knowledge/query", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ question: trimmed, topK: 4, threshold: 0.24 }),
              });
              if (kpRes.ok) {
                const kpData = (await kpRes.json()) as {
                  chunks?: Array<{
                    chunkId: string;
                    title: string;
                    category: string;
                    deptCode: string;
                    filename: string;
                    pageNumber: number;
                    version: number;
                    updatedAt: string;
                    text: string;
                  }>;
                };
                const kpChunks = kpData.chunks ?? [];
                portalBlocks = kpChunks.map(
                  (c) =>
                    `[PORTAL: ${c.title} | ${c.category} | ${c.deptCode} | v${c.version} | Updated ${String(c.updatedAt).slice(0, 10)}]\n${c.text}`,
                );
                portalSources = kpChunks.map((c) => ({
                  type: "document" as const,
                  title: `${c.title} (${c.category}, v${c.version})`,
                  id: c.chunkId,
                  updated_at: String(c.updatedAt).slice(0, 10),
                  snippet: c.text.slice(0, 480),
                }));
              }
            } catch {
              // continue with existing knowledge base
            }

            const contextText = [
              res.not_found ? "" : `PRE-MATCHED RECORD:\n${res.answer.slice(0, 600)}`,
              ...portalBlocks,
              authCtx.contextText,
            ]
              .filter(Boolean)
              .join("\n\n")
              .slice(0, 6_000);

            const apiRes = await fetch("/api/ai/chat", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                message: trimmed,
                language: res.language,
                mode: "college",
                role: user.role,
                userId: user.linked_id,
                context: contextText,
                history: history.slice(-4),
              }),
            });
            if (apiRes.ok) {
              const json = (await apiRes.json()) as {
                answer?: string;
                model?: string;
                keySlot?: number;
                cached?: boolean;
                tokensUsed?: number;
                agentTrace?: ChatMessage["agent_trace"];
              };
              if (json.answer?.trim()) {
                finalAnswer = json.answer.trim();
                aiProvider = "groq";
                aiModel = json.model;
                aiKeySlot = json.keySlot;
                aiCached = json.cached;
                aiTokens = json.tokensUsed;
                agentTrace = json.agentTrace;
                if (portalSources.length > 0) {
                  finalSources = [...portalSources, ...finalSources];
                  finalNotFound = false;
                } else if (finalSources.length === 0 && !/not available|not found|கல்லூரிப் பதிவுகளில் இல்லை/i.test(finalAnswer)) {
                  finalSources = authCtx.sources;
                  finalNotFound = false;
                }
              }
            } else if (apiRes.status !== 503) {
              const errJson = (await apiRes.json().catch(() => ({}))) as { error?: string };
              aiError = errJson.error ?? `AI backend returned HTTP ${apiRes.status}`;
            }
          } catch {
            // Fallback gracefully to verified local grounded response
          }
        }
      }
    }

    const botMsg: ChatMessage = {
      id: makeId("msg"),
      session_id: sessionId,
      role: "assistant",
      content: finalAnswer,
      language: res.language,
      intent: finalIntent,
      sources: finalSources,
      requires_login: res.requires_login,
      not_found: finalNotFound,
      contact_suggestion: res.contact_suggestion,
      suggested_followups: res.suggested_followups,
      ai_provider: aiProvider,
      ai_model: aiModel,
      ai_key_slot: aiKeySlot,
      ai_cached: aiCached,
      ai_tokens: aiTokens,
      ai_error: aiError,
      agent_trace: agentTrace,
      created_at: new Date().toISOString(),
    };

    set((s) => ({
      messages: [...s.messages, botMsg],
      isThinking: false,
    }));
  },

  rateMessage: (id, rating) =>
    set((s) => ({
      messages: s.messages.map((m) => (m.id === id ? { ...m, rating } : m)),
    })),

  loadUploadedPdfs: async () => {
    const user = get().user ?? GUEST_USER;
    try {
      const res = await fetch(`/api/pdf/list?userId=${encodeURIComponent(user.linked_id)}`);
      if (!res.ok) return;
      const data = (await res.json()) as { documents?: UploadedPdfDoc[] };
      set({ uploadedPdfs: data.documents ?? [] });
    } catch {
      // backend offline
    }
  },

  uploadPdf: async (file) => {
    const user = get().user ?? GUEST_USER;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      const error = "Unsupported file type. Please select a .pdf document.";
      set({ pdfError: error });
      return { ok: false, error };
    }
    if (file.size === 0) {
      const error = "The selected PDF file is empty.";
      set({ pdfError: error });
      return { ok: false, error };
    }
    if (file.size > 25 * 1024 * 1024) {
      const error = "PDF exceeds the 25 MB size limit.";
      set({ pdfError: error });
      return { ok: false, error };
    }

    set({ pdfBusy: true, pdfError: null, pdfStatus: `Extracting & embedding "${file.name}"...` });
    try {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      let binary = "";
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
      }
      const base64 = btoa(binary);

      const res = await fetch("/api/pdf/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          base64,
          userId: user.linked_id,
          sessionId: get().activeSessionId,
        }),
      });
      const data = (await res.json()) as {
        document?: UploadedPdfDoc;
        reused?: boolean;
        error?: string;
      };
      if (!res.ok || !data.document) {
        const error = data.error ?? "Failed to process PDF.";
        set({ pdfBusy: false, pdfStatus: null, pdfError: error });
        return { ok: false, error };
      }

      const doc = data.document;
      set((s) => {
        const exists = s.uploadedPdfs.some((d) => d.id === doc.id);
        const nextDocs = exists
          ? s.uploadedPdfs.map((d) => (d.id === doc.id ? doc : d))
          : [doc, ...s.uploadedPdfs];
        const nextSelected = s.selectedPdfIds.includes(doc.id)
          ? s.selectedPdfIds
          : [...s.selectedPdfIds, doc.id];
        return {
          uploadedPdfs: nextDocs,
          selectedPdfIds: doc.status === "ready" ? nextSelected : s.selectedPdfIds,
          pdfBusy: false,
          pdfError: doc.needsOcr
            ? `"${doc.filename}" appears to be a scanned image PDF — OCR is required to extract text.`
            : null,
          pdfStatus: doc.needsOcr
            ? null
            : data.reused
              ? `Loaded "${doc.filename}" (unchanged — embeddings reused!).`
              : `Ready: "${doc.filename}" (${doc.pageCount} pages, ${doc.chunkCount} chunks indexed locally).`,
        };
      });
      return { ok: true };
    } catch {
      const error = "Network error while uploading PDF to local RAG backend.";
      set({ pdfBusy: false, pdfStatus: null, pdfError: error });
      return { ok: false, error };
    }
  },

  togglePdfSelection: (id) =>
    set((s) => ({
      selectedPdfIds: s.selectedPdfIds.includes(id)
        ? s.selectedPdfIds.filter((x) => x !== id)
        : [...s.selectedPdfIds, id],
    })),

  deletePdf: async (id) => {
    try {
      await fetch(`/api/pdf/${encodeURIComponent(id)}`, { method: "DELETE" });
      set((s) => ({
        uploadedPdfs: s.uploadedPdfs.filter((d) => d.id !== id),
        selectedPdfIds: s.selectedPdfIds.filter((x) => x !== id),
        pdfStatus: "PDF and its embeddings deleted.",
      }));
    } catch {
      set({ pdfError: "Failed to delete PDF." });
    }
  },

  markAttendance: (regNo, subjectCode, present) => {
    const actor = get().user;
    if (!actor || !["faculty", "hod", "admin"].includes(actor.role)) return;
    set((s) => ({
      attendance: s.attendance.map((row) =>
        row.reg_no === regNo && row.subject_code === subjectCode
          ? {
              ...row,
              attended: String(Number(row.attended) + (present ? 1 : 0)),
              conducted: String(Number(row.conducted) + 1),
              as_of_date: new Date().toISOString().slice(0, 10),
            }
          : row,
      ),
      auditLogs: [
        {
          id: makeId("AUD"),
          actor_id: actor.linked_id,
          actor_name: actor.full_name,
          action: "UPDATE",
          table_name: "attendance_records",
          record_key: `${maskIdentifier(regNo)}:${subjectCode}`,
          summary: `Marked ${present ? "Present" : "Absent"} for ${subjectCode}`,
          created_at: new Date().toISOString(),
        },
        ...s.auditLogs,
      ],
    }));
  },

  updateInternalMark: (regNo, subjectCode, testName, score) => {
    const actor = get().user;
    if (!actor || !["faculty", "hod", "admin"].includes(actor.role)) return;
    const clamped = Math.max(0, Math.min(get().settings.internalMaxMarks, Math.round(score)));
    set((s) => ({
      marks: s.marks.map((row) =>
        row.reg_no === regNo && row.subject_code === subjectCode && row.test_name === testName
          ? { ...row, score: String(clamped) }
          : row,
      ),
      auditLogs: [
        {
          id: makeId("AUD"),
          actor_id: actor.linked_id,
          actor_name: actor.full_name,
          action: "UPDATE",
          table_name: "internal_marks",
          record_key: `${maskIdentifier(regNo)}:${subjectCode}`,
          summary: `Updated ${testName} score to ${clamped}/${s.settings.internalMaxMarks}`,
          created_at: new Date().toISOString(),
        },
        ...s.auditLogs,
      ],
    }));
  },

  applyLeave: ({ leaveType, fromDate, toDate, days, reason }) => {
    const user = get().user;
    if (!user || user.role !== "student") return { ok: false, error: "Only students can apply for leave." };
    const overlap = get().leaves.find(
      (l) =>
        l.reg_no === user.linked_id &&
        l.status !== "Rejected" &&
        !(toDate < l.from_date || fromDate > l.to_date),
    );
    if (overlap) {
      return { ok: false, error: `Overlaps with existing leave request ${overlap.leave_id} (${overlap.from_date} to ${overlap.to_date}).` };
    }
    const newLeave: LeaveRecord = {
      leave_id: `LV-${Math.floor(100 + Math.random() * 900)}`,
      reg_no: user.linked_id,
      leave_type: leaveType,
      from_date: fromDate,
      to_date: toDate,
      days: String(days),
      status: "Pending",
      approved_by_faculty_id: leaveType === "Event" ? "FAC001" : "FAC002",
      reason,
      is_demo: "true",
    };
    set((s) => ({
      leaves: [newLeave, ...s.leaves],
    }));
    return { ok: true };
  },

  updateLeaveStatus: (leaveId, status) => {
    const actor = get().user;
    if (!actor || !["faculty", "hod", "admin"].includes(actor.role)) return;
    set((s) => ({
      leaves: s.leaves.map((l) =>
        l.leave_id === leaveId ? { ...l, status, approved_by_faculty_id: actor.linked_id } : l,
      ),
      auditLogs: [
        {
          id: makeId("AUD"),
          actor_id: actor.linked_id,
          actor_name: actor.full_name,
          action: "UPDATE",
          table_name: "leave_records",
          record_key: leaveId,
          summary: `Leave marked ${status}`,
          created_at: new Date().toISOString(),
        },
        ...s.auditLogs,
      ],
    }));
  },

  postAnnouncement: (title, audience) => {
    const actor = get().user;
    if (!actor || !["faculty", "hod", "admin"].includes(actor.role)) return;
    const item: AnnouncementRecord = {
      announcement_id: `ANN-${Math.floor(100 + Math.random() * 900)}`,
      posted_on: new Date().toISOString().slice(0, 10),
      title,
      audience,
      posted_by: actor.full_name,
      is_demo: "true",
    };
    set((s) => ({ announcements: [item, ...s.announcements] }));
  },

  recordOfflinePayment: (regNo, amountInr, mode) => {
    const actor = get().user;
    if (!actor || actor.role !== "admin") return;
    const receiptNo = `RCPT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    set((s) => ({
      feePayments: [
        {
          receipt_no: receiptNo,
          reg_no: regNo,
          paid_on: new Date().toISOString().slice(0, 10),
          amount_inr: String(amountInr),
          mode,
          is_demo: "true",
        },
        ...s.feePayments,
      ],
      feeLedger: s.feeLedger.map((f) => {
        if (f.reg_no !== regNo) return f;
        const paid = Number(f.paid_inr) + amountInr;
        const balance = Math.max(0, Number(f.total_due_inr) - paid);
        const status = balance === 0 ? "Paid" : "Partial";
        return { ...f, paid_inr: String(paid), balance_inr: String(balance), status };
      }),
      auditLogs: [
        {
          id: makeId("AUD"),
          actor_id: actor.linked_id,
          actor_name: actor.full_name,
          action: "INSERT",
          table_name: "fee_payments",
          record_key: receiptNo,
          summary: `Recorded offline payment (${mode}) for ${maskIdentifier(regNo)}`,
          created_at: new Date().toISOString(),
        },
        ...s.auditLogs,
      ],
    }));
  },

  addEvent: (event) => {
    const actor = get().user;
    if (!actor || actor.role !== "admin") return;
    const newEvt: EventRecord = {
      ...event,
      event_id: `EVT-${Math.floor(100 + Math.random() * 900)}`,
      is_demo: "true",
    };
    set((s) => ({ events: [newEvt, ...s.events] }));
  },

  addKnowledgeDoc: (title, visibility, content) => {
    const actor = get().user;
    if (!actor || !["admin", "hod", "faculty"].includes(actor.role)) return;
    const doc: KnowledgeDoc = {
      id: `doc-${Date.now()}`,
      file: `${title.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.md`,
      source_path: `knowledge_base/uploaded_${Date.now()}.md`,
      title,
      updated_at: new Date().toISOString(),
      content,
      visibility: visibility ?? "public",
      status: content.trim().length > 10 ? "ready" : "needs_ocr",
      version: 1,
    };
    set((s) => ({
      knowledgeBase: [doc, ...s.knowledgeBase],
      auditLogs: [
        {
          id: makeId("AUD"),
          actor_id: actor.linked_id,
          actor_name: actor.full_name,
          action: "INSERT",
          table_name: "documents",
          record_key: doc.id,
          summary: `Uploaded "${title}" (visibility=${doc.visibility}, status=${doc.status})`,
          created_at: new Date().toISOString(),
        },
        ...s.auditLogs,
      ],
    }));
  },

  updateSettings: (partial) =>
    set((s) => ({ settings: { ...s.settings, ...partial } })),

  markNotificationRead: (id) =>
    set((s) => ({
      notifications: s.notifications.map((n) => (n.notification_id === id ? { ...n, read: true } : n)),
    })),

  toggleNotifPref: (category) => {
    // FR-NTF-04: Fees & Exams notifications cannot be muted
    if (category === "fees" || category === "exams") return;
    set((s) => ({
      notifPrefs: { ...s.notifPrefs, [category]: !s.notifPrefs[category] },
    }));
  },

  submitDataRequest: (request_type, description) => {
    const user = get().user;
    if (!user) return;
    const req: DataRequestEntry = {
      id: makeId("DRQ"),
      user_id: user.linked_id,
      request_type,
      description,
      status: "open",
      created_at: new Date().toISOString(),
    };
    set((s) => ({ dataRequests: [req, ...s.dataRequests] }));
  },
}));
