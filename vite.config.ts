import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { defaultPdfRagStore } from "./server/pdfRagStore.mjs";
import { runMarsCouncil } from "./server/marsAgents.mjs";
import { defaultKnowledgePortalStore } from "./server/knowledgePortalStore.mjs";
import { defaultPlacementStore } from "./server/placementStore.mjs";
import {
  analyzeResume,
  assistCoding,
  evaluateInterviewAnswer,
  executeCodeInSandbox,
  generateAptitudeSet,
  generatePlacementRecommendations,
  scoreAptitudeAnswers,
  startMockInterview,
} from "./server/placementService.mjs";

const CONFIG_FILE = path.resolve(__dirname, ".groq.local.json");
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_TRANSCRIBE_ENDPOINT = "https://api.groq.com/openai/v1/audio/transcriptions";
const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";
const DEFAULT_TEMP = 0.3;
const DEFAULT_MAX_TOKENS = 600;
const DEFAULT_RPM = 15;
const DEFAULT_DAILY_REQUESTS = 150;
const DEFAULT_DAILY_TOKENS = 120_000;
const CACHE_TTL_MS = 30 * 60 * 1000;

interface GroqProviderEntry {
  apiKey: string;
  backupApiKey?: string;
  model: string;
}

interface LimitsConfig {
  requestsPerMinute: number;
  dailyRequestCap: number;
  dailyTokenCap: number;
}

interface StoredAiConfig {
  primary: "groq";
  temperature: number;
  limits: LimitsConfig;
  groq?: GroqProviderEntry;
}

interface UsageState {
  dayKey: string;
  requestsToday: number;
  cacheHitsToday: number;
  blockedToday: number;
  promptTokensToday: number;
  completionTokensToday: number;
  totalTokensToday: number;
  lastKeySlot: number;
  lastModel: string;
}

interface CacheEntry {
  answer: string;
  model: string;
  expiresAt: number;
}

const responseCache = new Map<string, CacheEntry>();
const rateWindowByUser = new Map<string, number[]>();

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

const usageState: UsageState = {
  dayKey: todayKey(),
  requestsToday: 0,
  cacheHitsToday: 0,
  blockedToday: 0,
  promptTokensToday: 0,
  completionTokensToday: 0,
  totalTokensToday: 0,
  lastKeySlot: 0,
  lastModel: "",
};

function rolloverUsageIfNeeded() {
  const k = todayKey();
  if (usageState.dayKey !== k) {
    usageState.dayKey = k;
    usageState.requestsToday = 0;
    usageState.cacheHitsToday = 0;
    usageState.blockedToday = 0;
    usageState.promptTokensToday = 0;
    usageState.completionTokensToday = 0;
    usageState.totalTokensToday = 0;
  }
}

function loadConfig(): StoredAiConfig {
  let fileCfg: Partial<StoredAiConfig> & { apiKey?: string; model?: string } = {};
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      fileCfg = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8")) as typeof fileCfg;
    }
  } catch {
    // ignore corrupt local file
  }

  const groqKey = process.env.GROQ_API_KEY || fileCfg.groq?.apiKey || fileCfg.apiKey || "";
  const groqBackup = process.env.GROQ_API_KEY_BACKUP || fileCfg.groq?.backupApiKey || "";
  const groqModel =
    process.env.GROQ_MODEL || fileCfg.groq?.model || fileCfg.model || DEFAULT_GROQ_MODEL;

  const limits: LimitsConfig = {
    requestsPerMinute: Math.max(1, Number(fileCfg.limits?.requestsPerMinute) || DEFAULT_RPM),
    dailyRequestCap: Math.max(1, Number(fileCfg.limits?.dailyRequestCap) || DEFAULT_DAILY_REQUESTS),
    dailyTokenCap: Math.max(1000, Number(fileCfg.limits?.dailyTokenCap) || DEFAULT_DAILY_TOKENS),
  };

  return {
    primary: "groq",
    temperature:
      typeof fileCfg.temperature === "number" && fileCfg.temperature >= 0 && fileCfg.temperature <= 1
        ? fileCfg.temperature
        : DEFAULT_TEMP,
    limits,
    groq:
      groqKey || groqBackup
        ? {
            apiKey: groqKey.trim(),
            backupApiKey: groqBackup.trim() || undefined,
            model: groqModel,
          }
        : undefined,
  };
}

function saveConfig(cfg: StoredAiConfig) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), { encoding: "utf8", mode: 0o600 });
}

function maskKey(key?: string): string {
  if (!key) return "";
  if (key.length <= 8) return "****";
  return `${key.slice(0, 6)}...${key.slice(-4)}`;
}

function getGroqKeys(entry?: GroqProviderEntry): Array<{ slot: 1 | 2; key: string }> {
  const keys: Array<{ slot: 1 | 2; key: string }> = [];
  if (entry?.apiKey?.trim()) keys.push({ slot: 1, key: entry.apiKey.trim() });
  if (entry?.backupApiKey?.trim()) keys.push({ slot: 2, key: entry.backupApiKey.trim() });
  return keys;
}

function serializeStatus(cfg: StoredAiConfig) {
  rolloverUsageIfNeeded();
  const groqConfigured = Boolean(cfg.groq?.apiKey || cfg.groq?.backupApiKey);
  return {
    configured: groqConfigured,
    primary: "groq" as const,
    temperature: cfg.temperature,
    limits: cfg.limits,
    usage: { ...usageState, cacheEntries: responseCache.size },
    groq: {
      configured: groqConfigured,
      model: cfg.groq?.model ?? DEFAULT_GROQ_MODEL,
      maskedKey: maskKey(cfg.groq?.apiKey),
      maskedBackupKey: maskKey(cfg.groq?.backupApiKey),
    },
  };
}

function readJsonBody(req: IncomingMessage, maxBytes = 200_000): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      try {
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(payload));
}

function checkRateLimit(userKey: string, rpm: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const windowStart = now - 60_000;
  const stamps = (rateWindowByUser.get(userKey) ?? []).filter((ts) => ts > windowStart);
  if (stamps.length >= rpm) {
    const retryAfterSec = Math.max(1, Math.ceil((stamps[0] + 60_000 - now) / 1000));
    rateWindowByUser.set(userKey, stamps);
    return { allowed: false, retryAfterSec };
  }
  stamps.push(now);
  rateWindowByUser.set(userKey, stamps);
  return { allowed: true, retryAfterSec: 0 };
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

async function callGroq(
  apiKey: string,
  model: string,
  temperature: number,
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  maxTokens: number,
): Promise<
  | {
      ok: true;
      answer: string;
      model: string;
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    }
  | { ok: false; status: number; error: string }
> {
  const payload = JSON.stringify({
    model,
    temperature,
    max_tokens: maxTokens,
    messages,
  });

  let lastNetErr: unknown = null;
  let r: { status: number; body: string } | null = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const resp = await fetch(GROQ_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: payload,
      });
      r = { status: resp.status, body: await resp.text() };
      break;
    } catch (err) {
      lastNetErr = err;
      if (attempt === 1) {
        await new Promise((res) => setTimeout(res, 350));
      }
    }
  }

  if (!r) {
    const e = lastNetErr as { message?: string; cause?: { code?: string } } | null;
    const detail = e?.cause?.code ? `${e.message} (${e.cause.code})` : e?.message ?? "network error";
    return { ok: false, status: 502, error: `GroqCloud connection failed: ${detail}` };
  }

  if (r.status < 200 || r.status >= 300) {
    return {
      ok: false,
      status: r.status,
      error: `GroqCloud returned ${r.status}: ${r.body.slice(0, 180)}`,
    };
  }

  const json = JSON.parse(r.body) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  };
  const answer = json.choices?.[0]?.message?.content?.trim() ?? "";
  const promptTokens =
    json.usage?.prompt_tokens ?? estimateTokens(messages.map((m) => m.content).join(" "));
  const completionTokens = json.usage?.completion_tokens ?? estimateTokens(answer);
  const totalTokens = json.usage?.total_tokens ?? promptTokens + completionTokens;

  return { ok: true, answer, model, promptTokens, completionTokens, totalTokens };
}

function groqAndPdfRagPlugin(): Plugin {
  return {
    name: "campusgpt-groq-pdf-rag-backend",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? "";
        const [url, queryStr = ""] = rawUrl.split("?");

        if (
          !url.startsWith("/api/ai/") &&
          !url.startsWith("/api/pdf/") &&
          !url.startsWith("/api/knowledge/") &&
          !url.startsWith("/api/placement/")
        ) {
          next();
          return;
        }

        const params = new URLSearchParams(queryStr);

        try {
          // ====================== PLACEMENT MODULE ENDPOINTS ======================
          if (url.startsWith("/api/placement/")) {
            const actor = {
              id: String(req.headers["x-user-id"] || params.get("userId") || ""),
              role: String(req.headers["x-user-role"] || params.get("role") || "guest").toLowerCase(),
              deptCode: String(req.headers["x-user-dept"] || params.get("deptCode") || ""),
            };
            const runPlacementLlm = async (
              msgs: Array<{ role: "system" | "user" | "assistant"; content: string }>,
              temp: number,
              maxTok: number,
            ) => {
              rolloverUsageIfNeeded();
              const cfg = loadConfig();
              if (!cfg.groq) return { ok: false, error: "No GroqCloud API key configured." };
              const keys = getGroqKeys(cfg.groq);
              if (keys.length === 0) return { ok: false, error: "No GroqCloud API key configured." };
              if (usageState.requestsToday >= cfg.limits.dailyRequestCap) {
                usageState.blockedToday += 1;
                return { ok: false, error: `Daily AI request limit reached (${cfg.limits.dailyRequestCap}/day).` };
              }
              const rate = checkRateLimit(actor.id || "placement", cfg.limits.requestsPerMinute);
              if (!rate.allowed) {
                usageState.blockedToday += 1;
                return { ok: false, error: `Rate limit reached. Retry in ${rate.retryAfterSec}s.` };
              }
              let lastErr = "GroqCloud unavailable";
              for (const k of keys) {
                const resItem = await callGroq(k.key, cfg.groq.model, temp, msgs, maxTok);
                if (resItem.ok && resItem.answer) {
                  usageState.requestsToday += 1;
                  usageState.promptTokensToday += resItem.promptTokens ?? 0;
                  usageState.completionTokensToday += resItem.completionTokens ?? 0;
                  usageState.totalTokensToday += resItem.totalTokens ?? 0;
                  usageState.lastKeySlot = k.slot;
                  usageState.lastModel = resItem.model ?? cfg.groq.model;
                  return { ok: true, text: resItem.answer, model: resItem.model, keySlot: k.slot };
                }
                if (!resItem.ok) lastErr = `Groq Key #${k.slot}: ${resItem.error}`;
              }
              return { ok: false, error: lastErr };
            };

            if (url === "/api/placement/companies" && req.method === "GET") {
              sendJson(res, 200, { companies: defaultPlacementStore.listCompanies(actor) });
              return;
            }
            if (url === "/api/placement/companies" && req.method === "POST") {
              const body = await readJsonBody(req);
              const company = defaultPlacementStore.addCompany(actor, body);
              sendJson(res, 201, { company });
              return;
            }
            const compMatch = url.match(/^\/api\/placement\/companies\/([^/]+)$/);
            if (compMatch && req.method === "PUT") {
              const body = await readJsonBody(req);
              const company = defaultPlacementStore.updateCompany(actor, compMatch[1], body);
              sendJson(res, 200, { company });
              return;
            }
            if (compMatch && req.method === "DELETE") {
              sendJson(res, 200, defaultPlacementStore.deleteCompany(actor, compMatch[1]));
              return;
            }

            if (url === "/api/placement/questions" && req.method === "GET") {
              const questions = defaultPlacementStore.listQuestions(actor, {
                category: params.get("category") || undefined,
                topic: params.get("topic") || undefined,
                difficulty: params.get("difficulty") || undefined,
                status: params.get("status") || undefined,
              });
              sendJson(res, 200, { questions });
              return;
            }
            if (url === "/api/placement/questions/generate" && req.method === "POST") {
              const body = await readJsonBody(req) as { topic?: string; difficulty?: string; count?: number };
              const result = await generateAptitudeSet({
                store: defaultPlacementStore,
                actor,
                topic: body.topic,
                difficulty: body.difficulty,
                count: body.count,
                callLlm: runPlacementLlm,
              });
              // Strip answer keys before test submission
              const safeQuestions = (Array.isArray(result.questions) ? result.questions : []).map((q) => {
                const row = q as Record<string, unknown>;
                return {
                  id: row.id,
                  category: row.category,
                  topic: row.topic,
                  difficulty: row.difficulty,
                  questionText: row.questionText,
                  options: row.options,
                  status: row.status,
                  source: row.source,
                };
              });
              sendJson(res, 200, {
                questions: safeQuestions,
                reusedFromBank: result.reusedFromBank,
                generatedNew: result.generatedNew,
              });
              return;
            }
            if (url === "/api/placement/aptitude/submit" && req.method === "POST") {
              const body = await readJsonBody(req);
              const submitted = defaultPlacementStore.submitAptitudeAttempt(actor, body, scoreAptitudeAnswers);
              sendJson(res, 200, submitted);
              return;
            }
            if (url === "/api/placement/performance" && req.method === "GET") {
              sendJson(res, 200, defaultPlacementStore.getPerformanceSummary(actor));
              return;
            }
            const qMatch = url.match(/^\/api\/placement\/questions\/([^/]+)$/);
            if (qMatch && req.method === "PATCH") {
              const body = await readJsonBody(req);
              sendJson(res, 200, { question: defaultPlacementStore.updateQuestion(actor, qMatch[1], body) });
              return;
            }
            if (qMatch && req.method === "DELETE") {
              sendJson(res, 200, defaultPlacementStore.deleteQuestion(actor, qMatch[1]));
              return;
            }

            if (url === "/api/placement/coding/assist" && req.method === "POST") {
              const body = await readJsonBody(req) as {
                problem?: string;
                code?: string;
                language?: string;
                mode?: string;
              };
              const result = await assistCoding({ ...body, callLlm: runPlacementLlm });
              sendJson(res, 200, result);
              return;
            }
            if (url === "/api/placement/coding/execute" && req.method === "POST") {
              const body = await readJsonBody(req) as {
                code?: string;
                language?: string;
                stdin?: string;
              };
              const result = await executeCodeInSandbox(body);
              sendJson(res, 200, result);
              return;
            }

            if (url === "/api/placement/interview/start" && req.method === "POST") {
              const body = await readJsonBody(req) as { roleTitle?: string; difficulty?: string };
              const result = await startMockInterview({ ...body, callLlm: runPlacementLlm });
              sendJson(res, 200, result);
              return;
            }
            if (url === "/api/placement/interview/evaluate" && req.method === "POST") {
              const body = await readJsonBody(req) as {
                question?: string;
                answer?: string;
                roleTitle?: string;
              };
              const result = await evaluateInterviewAnswer({ ...body, callLlm: runPlacementLlm });
              sendJson(res, 200, result);
              return;
            }

            if (url === "/api/placement/resumes" && req.method === "GET") {
              sendJson(res, 200, { resumes: defaultPlacementStore.listResumes(actor) });
              return;
            }
            if (url === "/api/placement/resumes/analyze" && req.method === "POST") {
              const body = await readJsonBody(req) as {
                filename?: string;
                resumeText?: string;
                targetRole?: string;
              };
              const analysis = await analyzeResume({
                resumeText: body.resumeText,
                targetRole: body.targetRole,
                callLlm: runPlacementLlm,
              });
              const resume = defaultPlacementStore.saveResume(actor, {
                filename: body.filename || "resume.txt",
                extractedText: body.resumeText || "",
                analysis,
              });
              sendJson(res, 200, { resume, analysis });
              return;
            }
            const resMatch = url.match(/^\/api\/placement\/resumes\/([^/]+)$/);
            if (resMatch && req.method === "DELETE") {
              sendJson(res, 200, defaultPlacementStore.deleteResume(actor, resMatch[1]));
              return;
            }

            if (url === "/api/placement/recommendations" && req.method === "POST") {
              const body = await readJsonBody(req) as { academicContext?: Record<string, unknown> };
              const verifiedCompanies = defaultPlacementStore.listCompanies({ role: "student" });
              const attempts = defaultPlacementStore.listAttempts(actor);
              const recommendations = await generatePlacementRecommendations({
                academicContext: body.academicContext || {},
                verifiedCompanies,
                attempts,
                callLlm: runPlacementLlm,
              });
              sendJson(res, 200, {
                recommendations,
                verifiedCompanyCount: verifiedCompanies.length,
              });
              return;
            }

            if (url === "/api/placement/attempts" && req.method === "GET") {
              sendJson(res, 200, { attempts: defaultPlacementStore.listAttempts(actor) });
              return;
            }
            if (url === "/api/placement/attempts" && req.method === "POST") {
              const body = await readJsonBody(req);
              sendJson(res, 201, { attempt: defaultPlacementStore.recordAttempt(actor, body) });
              return;
            }

            if (url === "/api/placement/audit" && req.method === "GET") {
              sendJson(res, 200, { logs: defaultPlacementStore.listAuditLogs(actor) });
              return;
            }

            sendJson(res, 404, { error: "Placement endpoint not found" });
            return;
          }
          // ====================== KNOWLEDGE PORTAL ENDPOINTS ======================
          if (url === "/api/knowledge/list" && req.method === "GET") {
            const items = defaultKnowledgePortalStore.listItems({
              role: params.get("role") || "admin",
              userId: params.get("userId") || undefined,
              deptCode: params.get("deptCode") || undefined,
              category: params.get("category") || undefined,
              status: params.get("status") || undefined,
              search: params.get("search") || undefined,
            });
            sendJson(res, 200, { items });
            return;
          }

          if (url === "/api/knowledge/audit" && req.method === "GET") {
            const audit = defaultKnowledgePortalStore.listAudit({
              role: params.get("role") || "admin",
              deptCode: params.get("deptCode") || undefined,
            });
            sendJson(res, 200, { audit });
            return;
          }

          if (url === "/api/knowledge/upload" && req.method === "POST") {
            const body = await readJsonBody(req, 35_000_000);
            const role = typeof body.uploaderRole === "string" ? body.uploaderRole : "";
            if (!["faculty", "hod", "admin"].includes(role)) {
              sendJson(res, 403, { error: "Only Faculty, HOD, and Admin can upload campus knowledge." });
              return;
            }
            const sourceType = body.sourceType === "file" ? "file" : "manual";
            const base64 = typeof body.base64 === "string" ? body.base64 : "";
            const buffer = sourceType === "file" && base64 ? Buffer.from(base64, "base64") : null;

            const result = await defaultKnowledgePortalStore.createItem({
              title: typeof body.title === "string" ? body.title : "",
              category: typeof body.category === "string" ? body.category : "General Campus Information",
              deptCode: typeof body.deptCode === "string" ? body.deptCode : "CSE",
              subjectCode: typeof body.subjectCode === "string" ? body.subjectCode : "",
              academicYear: typeof body.academicYear === "string" ? body.academicYear : "2026-2027",
              semester: typeof body.semester === "string" || typeof body.semester === "number" ? String(body.semester) : "",
              sourceType,
              filename: typeof body.filename === "string" ? body.filename : "",
              mimeType: typeof body.mimeType === "string" ? body.mimeType : "text/plain",
              buffer,
              rawText: typeof body.rawText === "string" ? body.rawText : "",
              uploadedBy: typeof body.uploadedBy === "string" ? body.uploadedBy : "FAC002",
              uploaderName: typeof body.uploaderName === "string" ? body.uploaderName : "Faculty",
              uploaderRole: role,
            });
            sendJson(res, 200, result);
            return;
          }

          if (url === "/api/knowledge/query" && req.method === "POST") {
            const body = await readJsonBody(req);
            const question = typeof body.question === "string" ? body.question : "";
            const topK = Math.max(1, Math.min(10, Number(body.topK) || 5));
            const threshold = typeof body.threshold === "number" ? body.threshold : 0.24;
            const deptCode = typeof body.deptCode === "string" ? body.deptCode : "";
            const resSearch = await defaultKnowledgePortalStore.searchApproved({
              question,
              topK,
              threshold,
              deptCode,
            });
            sendJson(res, 200, resSearch);
            return;
          }

          if (url.startsWith("/api/knowledge/") && url.endsWith("/review") && req.method === "POST") {
            const id = decodeURIComponent(url.slice("/api/knowledge/".length, -"/review".length));
            const body = await readJsonBody(req);
            const decision = body.decision === "reject" ? "reject" : "approve";
            const item = await defaultKnowledgePortalStore.reviewItem(
              id,
              decision,
              typeof body.note === "string" ? body.note : "",
              {
                userId: typeof body.actorId === "string" ? body.actorId : "",
                name: typeof body.actorName === "string" ? body.actorName : "Reviewer",
                role: typeof body.actorRole === "string" ? body.actorRole : "",
                deptCode: typeof body.actorDept === "string" ? body.actorDept : "CSE",
              },
            );
            sendJson(res, 200, { item });
            return;
          }

          if (url.startsWith("/api/knowledge/") && url.endsWith("/retry") && req.method === "POST") {
            const id = decodeURIComponent(url.slice("/api/knowledge/".length, -"/retry".length));
            const body = await readJsonBody(req);
            const item = await defaultKnowledgePortalStore.retryIndex(id, {
              userId: typeof body.actorId === "string" ? body.actorId : "",
              name: typeof body.actorName === "string" ? body.actorName : "Admin",
              role: typeof body.actorRole === "string" ? body.actorRole : "",
              deptCode: typeof body.actorDept === "string" ? body.actorDept : "CSE",
            });
            sendJson(res, 200, { item });
            return;
          }

          if (url.startsWith("/api/knowledge/") && req.method === "PUT") {
            const id = decodeURIComponent(url.slice("/api/knowledge/".length));
            const body = await readJsonBody(req, 35_000_000);
            const base64 = typeof body.base64 === "string" ? body.base64 : "";
            const buffer = base64 ? Buffer.from(base64, "base64") : undefined;
            const item = await defaultKnowledgePortalStore.updateItem(
              id,
              {
                title: typeof body.title === "string" ? body.title : undefined,
                category: typeof body.category === "string" ? body.category : undefined,
                subjectCode: typeof body.subjectCode === "string" ? body.subjectCode : undefined,
                academicYear: typeof body.academicYear === "string" ? body.academicYear : undefined,
                semester: typeof body.semester === "string" ? body.semester : undefined,
                rawText: typeof body.rawText === "string" ? body.rawText : undefined,
                filename: typeof body.filename === "string" ? body.filename : undefined,
                mimeType: typeof body.mimeType === "string" ? body.mimeType : undefined,
                buffer,
              },
              {
                userId: typeof body.actorId === "string" ? body.actorId : "",
                name: typeof body.actorName === "string" ? body.actorName : "User",
                role: typeof body.actorRole === "string" ? body.actorRole : "",
                deptCode: typeof body.actorDept === "string" ? body.actorDept : "CSE",
              },
            );
            sendJson(res, 200, { item });
            return;
          }

          if (url.startsWith("/api/knowledge/") && req.method === "DELETE") {
            const id = decodeURIComponent(url.slice("/api/knowledge/".length));
            const result = defaultKnowledgePortalStore.deleteItem(id, {
              userId: params.get("actorId") || "",
              name: params.get("actorName") || "User",
              role: params.get("actorRole") || "",
              deptCode: params.get("actorDept") || "CSE",
            });
            sendJson(res, 200, result);
            return;
          }
          // ====================== PDF RAG ENDPOINTS ======================
          if (url === "/api/pdf/list" && req.method === "GET") {
            const userId = params.get("userId") || undefined;
            sendJson(res, 200, { documents: defaultPdfRagStore.listDocuments(userId) });
            return;
          }

          if (url === "/api/pdf/upload" && req.method === "POST") {
            const body = await readJsonBody(req, 35_000_000);
            const filename = typeof body.filename === "string" ? body.filename.trim() : "";
            const base64 = typeof body.base64 === "string" ? body.base64 : "";
            const userId = typeof body.userId === "string" && body.userId ? body.userId : "default";
            const sessionId = typeof body.sessionId === "string" ? body.sessionId : null;
            const forceReprocess = body.forceReprocess === true;

            if (!filename.toLowerCase().endsWith(".pdf")) {
              sendJson(res, 400, { error: "Unsupported file type. Please upload a .pdf file." });
              return;
            }
            if (!base64) {
              sendJson(res, 400, { error: "Uploaded PDF file is empty." });
              return;
            }

            const buffer = Buffer.from(base64, "base64");
            if (buffer.length > 25 * 1024 * 1024) {
              sendJson(res, 400, { error: "PDF exceeds the 25 MB upload limit." });
              return;
            }

            const result = await defaultPdfRagStore.ingestPdf({
              buffer,
              filename,
              userId,
              sessionId,
              forceReprocess,
            });
            sendJson(res, 200, result);
            return;
          }

          if (url === "/api/pdf/query" && req.method === "POST") {
            const body = await readJsonBody(req);
            const question = typeof body.question === "string" ? body.question.trim() : "";
            const userId = typeof body.userId === "string" && body.userId ? body.userId : undefined;
            const documentIds = Array.isArray(body.documentIds)
              ? body.documentIds.map(String).filter(Boolean)
              : [];
            const topK = Math.max(1, Math.min(10, Number(body.topK) || 5));
            const threshold =
              typeof body.threshold === "number" ? body.threshold : 0.24;

            if (!question) {
              sendJson(res, 400, { error: "Question is required." });
              return;
            }

            const searchRes = await defaultPdfRagStore.search({
              question,
              userId,
              documentIds,
              topK,
              threshold,
            });
            sendJson(res, 200, searchRes);
            return;
          }

          if (url.startsWith("/api/pdf/") && req.method === "DELETE") {
            const docId = decodeURIComponent(url.slice("/api/pdf/".length));
            if (!docId || docId === "list" || docId === "upload" || docId === "query") {
              sendJson(res, 400, { error: "Invalid document ID." });
              return;
            }
            defaultPdfRagStore.removeDocument(docId);
            sendJson(res, 200, { deleted: true, id: docId });
            return;
          }

          // ====================== GROQ AI ENDPOINTS ======================
          if (url === "/api/ai/config" && req.method === "GET") {
            sendJson(res, 200, serializeStatus(loadConfig()));
            return;
          }

          if (url === "/api/ai/usage" && req.method === "GET") {
            rolloverUsageIfNeeded();
            sendJson(res, 200, { usage: { ...usageState, cacheEntries: responseCache.size } });
            return;
          }

          if (url === "/api/ai/config" && req.method === "POST") {
            const body = await readJsonBody(req);
            const current = loadConfig();

            if (
              typeof body.temperature === "number" &&
              body.temperature >= 0 &&
              body.temperature <= 1
            ) {
              current.temperature = body.temperature;
            }
            if (body.limits && typeof body.limits === "object") {
              const lim = body.limits as Partial<LimitsConfig>;
              current.limits = {
                requestsPerMinute: Math.max(
                  1,
                  Math.min(120, Number(lim.requestsPerMinute) || current.limits.requestsPerMinute),
                ),
                dailyRequestCap: Math.max(
                  1,
                  Math.min(10000, Number(lim.dailyRequestCap) || current.limits.dailyRequestCap),
                ),
                dailyTokenCap: Math.max(
                  1000,
                  Math.min(5_000_000, Number(lim.dailyTokenCap) || current.limits.dailyTokenCap),
                ),
              };
            }

            if ("apiKey" in body || "backupApiKey" in body || "model" in body) {
              const existing = current.groq;
              const rawKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
              const rawBackup =
                typeof body.backupApiKey === "string" ? body.backupApiKey.trim() : "";
              const rawModel = typeof body.model === "string" ? body.model.trim() : "";

              const finalKey = rawKey || existing?.apiKey || "";
              const finalBackup = rawBackup || existing?.backupApiKey || "";
              const finalModel = rawModel || existing?.model || DEFAULT_GROQ_MODEL;

              if (!finalKey && !finalBackup) {
                sendJson(res, 400, {
                  error: "At least one GroqCloud API key is required (starts with gsk_).",
                });
                return;
              }
              current.groq = {
                apiKey: finalKey,
                backupApiKey: finalBackup || undefined,
                model: finalModel,
              };
            }

            saveConfig(current);
            sendJson(res, 200, serializeStatus(current));
            return;
          }

          if (url === "/api/ai/config" && req.method === "DELETE") {
            const body = await readJsonBody(req).catch(() => ({} as Record<string, unknown>));
            const current = loadConfig();
            const slot = body.slot === 2 ? 2 : body.slot === 1 ? 1 : 0;

            if (current.groq && slot === 2) {
              current.groq.backupApiKey = undefined;
              if (!current.groq.apiKey) delete current.groq;
            } else if (current.groq && slot === 1) {
              current.groq.apiKey = "";
              if (!current.groq.backupApiKey) delete current.groq;
            } else {
              delete current.groq;
            }

            if (!current.groq) {
              if (fs.existsSync(CONFIG_FILE)) fs.unlinkSync(CONFIG_FILE);
            } else {
              saveConfig(current);
            }
            sendJson(res, 200, serializeStatus(loadConfig()));
            return;
          }

          if (url === "/api/ai/test" && req.method === "POST") {
            const cfg = loadConfig();
            const keys = getGroqKeys(cfg.groq);
            if (!cfg.groq || keys.length === 0) {
              sendJson(res, 400, { ok: false, error: "No GroqCloud API key configured yet." });
              return;
            }
            let lastErr = "Connection test failed";
            for (const k of keys) {
              const result = await callGroq(
                k.key,
                cfg.groq.model,
                cfg.temperature,
                [{ role: "user", content: "Reply with OK" }],
                16,
              );
              if (result.ok) {
                sendJson(res, 200, {
                  ok: true,
                  provider: "groq",
                  slot: k.slot,
                  model: result.model,
                });
                return;
              }
              lastErr = `Groq Key #${k.slot}: ${result.error}`;
            }
            sendJson(res, 502, { ok: false, error: lastErr });
            return;
          }

          if (url === "/api/ai/transcribe" && req.method === "POST") {
            const cfg = loadConfig();
            const groqKeys = getGroqKeys(cfg.groq);
            if (groqKeys.length === 0) {
              sendJson(res, 503, {
                error:
                  "Voice-note server transcription requires a GroqCloud API key in Settings. Use Chrome/Edge for built-in browser dictation.",
              });
              return;
            }
            const body = await readJsonBody(req, 12_000_000);
            const audioBase64 = typeof body.audioBase64 === "string" ? body.audioBase64 : "";
            const mimeType =
              typeof body.mimeType === "string" && body.mimeType ? body.mimeType : "audio/webm";
            const language = body.language === "ta" ? "ta" : "en";

            if (!audioBase64) {
              sendJson(res, 400, { error: "Audio recording is empty." });
              return;
            }

            const buffer = Buffer.from(audioBase64, "base64");
            const ext = mimeType.includes("mp4")
              ? "mp4"
              : mimeType.includes("ogg")
                ? "ogg"
                : mimeType.includes("wav")
                  ? "wav"
                  : "webm";

            let lastErr = "Transcription failed";
            for (const k of groqKeys) {
              const form = new FormData();
              form.append("file", new Blob([buffer], { type: mimeType }), `voice-note.${ext}`);
              form.append("model", "whisper-large-v3-turbo");
              form.append("language", language);

              const tRes = await fetch(GROQ_TRANSCRIBE_ENDPOINT, {
                method: "POST",
                headers: { Authorization: `Bearer ${k.key}` },
                body: form,
              });
              if (tRes.ok) {
                const json = (await tRes.json()) as { text?: string };
                sendJson(res, 200, {
                  text: (json.text ?? "").trim(),
                  provider: "groq-whisper",
                  model: "whisper-large-v3-turbo",
                  slot: k.slot,
                });
                return;
              }
              lastErr = `Groq Whisper Key #${k.slot} returned ${tRes.status}`;
            }
            sendJson(res, 502, { error: lastErr });
            return;
          }

          if (url === "/api/ai/chat" && req.method === "POST") {
            rolloverUsageIfNeeded();
            const cfg = loadConfig();
            const body = await readJsonBody(req);
            const message = typeof body.message === "string" ? body.message.trim().slice(0, 2000) : "";
            const language = body.language === "ta" ? "ta" : "en";
            const mode =
              body.mode === "casual" || body.mode === "general" || body.mode === "pdf_rag"
                ? body.mode
                : "college";
            const userRole = typeof body.role === "string" ? body.role : "guest";
            const userKey = typeof body.userId === "string" && body.userId ? body.userId : "default";
            const contextText = typeof body.context === "string" ? body.context.slice(0, 8_000) : "";
            const history = Array.isArray(body.history) ? body.history.slice(-8) : [];

            if (!message) {
              sendJson(res, 400, { error: "Message is required." });
              return;
            }

            // Cache only college/pdf grounded responses — NEVER cache casual greetings/jokes so replies stay fresh!
            const shouldCache = mode === "college" || mode === "pdf_rag";
            const cacheKey = `${mode}|${userRole}|${language}|${message.toLowerCase().replace(/\s+/g, " ")}|${contextText.slice(0, 120)}`;
            if (shouldCache) {
              const cached = responseCache.get(cacheKey);
              if (cached && cached.expiresAt > Date.now()) {
                usageState.cacheHitsToday += 1;
                sendJson(res, 200, {
                  answer: cached.answer,
                  model: cached.model,
                  provider: "groq",
                  cached: true,
                  usage: { ...usageState },
                });
                return;
              }
            }

            if (usageState.requestsToday >= cfg.limits.dailyRequestCap) {
              usageState.blockedToday += 1;
              sendJson(res, 429, {
                error: `Daily AI request limit reached (${cfg.limits.dailyRequestCap}/day).`,
              });
              return;
            }
            if (usageState.totalTokensToday >= cfg.limits.dailyTokenCap) {
              usageState.blockedToday += 1;
              sendJson(res, 429, {
                error: `Daily token budget reached (${cfg.limits.dailyTokenCap.toLocaleString()} tokens).`,
              });
              return;
            }
            const rate = checkRateLimit(userKey, cfg.limits.requestsPerMinute);
            if (!rate.allowed) {
              usageState.blockedToday += 1;
              sendJson(res, 429, {
                error: `Rate limit reached (${cfg.limits.requestsPerMinute}/min). Retry in ${rate.retryAfterSec}s.`,
              });
              return;
            }

            const keys = getGroqKeys(cfg.groq);
            if (!cfg.groq || keys.length === 0) {
              sendJson(res, 503, { error: "No GroqCloud API key configured." });
              return;
            }

            // Failover LLM runner passed to the 5-Agent MARS Council (Key #1 -> Key #2)
            const callLlmWithFailover = async (
              msgs: Array<{ role: "system" | "user" | "assistant"; content: string }>,
              temp: number,
              maxTok: number,
            ) => {
              let lastErr = "GroqCloud unavailable";
              for (const k of keys) {
                const resItem = await callGroq(k.key, cfg.groq!.model, temp, msgs, maxTok);
                if (resItem.ok && resItem.answer) {
                  return { ...resItem, keySlot: k.slot };
                }
                if (!resItem.ok) lastErr = `Groq Key #${k.slot}: ${resItem.error}`;
              }
              return { ok: false, error: lastErr };
            };

            const council = await runMarsCouncil({
              message,
              language,
              mode,
              contextText,
              history: history
                .filter(
                  (h): h is { role: "user" | "assistant"; content: string } =>
                    Boolean(h && typeof h === "object" && "role" in h && "content" in h),
                )
                .map((h) => ({
                  role: h.role === "assistant" ? "assistant" : "user",
                  content: String(h.content),
                })),
              callLlm: callLlmWithFailover,
              temperature: cfg.temperature,
              maxTokens: DEFAULT_MAX_TOKENS,
              runCriticPass: mode === "pdf_rag" || mode === "college",
            });

            if (!council.ok || !council.answer) {
              sendJson(res, 502, { error: council.error ?? "MARS Council failed" });
              return;
            }

            usageState.requestsToday += 1;
            usageState.promptTokensToday += council.promptTokens ?? 0;
            usageState.completionTokensToday += council.completionTokens ?? 0;
            usageState.totalTokensToday += council.totalTokens ?? 0;
            usageState.lastKeySlot = council.keySlot ?? 0;
            usageState.lastModel = council.model ?? cfg.groq.model;

            if (shouldCache && council.route !== "blocked") {
              responseCache.set(cacheKey, {
                answer: council.answer,
                model: council.model ?? cfg.groq.model,
                expiresAt: Date.now() + CACHE_TTL_MS,
              });
            }

            sendJson(res, 200, {
              answer: council.answer,
              model: council.model ?? cfg.groq.model,
              provider: "groq",
              route: council.route,
              keySlot: council.keySlot ?? 1,
              fallbackUsed: council.keySlot === 2,
              cached: false,
              tokensUsed: council.totalTokens ?? 0,
              agentTrace: council.traces,
              usage: { ...usageState },
            });
            return;
          }

          sendJson(res, 404, { error: "Not found" });
        } catch (err) {
          sendJson(res, 500, { error: err instanceof Error ? err.message : "Backend error" });
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), groqAndPdfRagPlugin()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
