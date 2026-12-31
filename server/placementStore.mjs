import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const DEFAULT_STORE_PATH = path.resolve(process.cwd(), "data/placement_store.json");

const STAFF_ROLES = new Set(["faculty", "hod", "admin"]);

export function canManagePlacement(role) {
  return STAFF_ROLES.has(String(role || "").toLowerCase());
}

export function canAccessStudentRecord(actor, ownerId) {
  if (!actor || !actor.id) return false;
  if (actor.role === "admin") return true;
  return String(actor.id) === String(ownerId);
}

function emptyStore() {
  return {
    version: 1,
    companies: [], // Intentionally empty: verified entries only, added by authorized staff
    questions: [], // Reusable question bank
    resumes: [],   // Protected student resumes & analyses
    attempts: [],  // Student practice attempts
    auditLogs: [], // Staff action history
  };
}

function hashQuestion(category, topic, questionText) {
  return crypto
    .createHash("sha256")
    .update(`${String(category).trim().toLowerCase()}|${String(topic).trim().toLowerCase()}|${String(questionText).trim().toLowerCase()}`)
    .digest("hex")
    .slice(0, 24);
}

export class PlacementStore {
  constructor(storePath = DEFAULT_STORE_PATH) {
    this.storePath = storePath;
    this.data = this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.storePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.storePath, "utf8"));
        return {
          ...emptyStore(),
          ...parsed,
        };
      }
    } catch {
      // Fall back to empty store if unreadable
    }
    return emptyStore();
  }

  _save() {
    const dir = path.dirname(this.storePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.storePath, JSON.stringify(this.data, null, 2), "utf8");
  }

  _logAudit(actor, action, targetType, targetId, details = {}) {
    this.data.auditLogs.unshift({
      id: `audit_${crypto.randomUUID().slice(0, 8)}`,
      actorId: String(actor?.id || "unknown"),
      actorRole: String(actor?.role || "unknown"),
      action,
      targetType,
      targetId: targetId || null,
      details,
      createdAt: new Date().toISOString(),
    });
    if (this.data.auditLogs.length > 500) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 500);
    }
  }

  // ---- Verified Companies ----
  listCompanies(actor) {
    const isStaff = canManagePlacement(actor?.role);
    return this.data.companies
      .filter((c) => isStaff || c.verified === true)
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }

  addCompany(actor, payload) {
    if (!canManagePlacement(actor?.role)) {
      throw new Error("Permission denied: only authorized placement staff or admin can add verified companies.");
    }
    const companyName = String(payload.companyName || "").trim();
    const roleTitle = String(payload.roleTitle || "").trim();
    if (!companyName || !roleTitle) {
      throw new Error("Company name and role title are required.");
    }
    const now = new Date().toISOString();
    const record = {
      id: `comp_${crypto.randomUUID().slice(0, 8)}`,
      companyName,
      roleTitle,
      packageLpa: payload.packageLpa !== undefined && payload.packageLpa !== "" ? Number(payload.packageLpa) : null,
      location: String(payload.location || "").trim() || null,
      driveDate: String(payload.driveDate || "").trim() || null,
      applicationDeadline: String(payload.applicationDeadline || "").trim() || null,
      eligibleDepts: Array.isArray(payload.eligibleDepts)
        ? payload.eligibleDepts.map((d) => String(d).trim()).filter(Boolean)
        : String(payload.eligibleDepts || "")
            .split(",")
            .map((d) => d.trim())
            .filter(Boolean),
      minCgpa: payload.minCgpa !== undefined && payload.minCgpa !== "" ? Number(payload.minCgpa) : 0,
      maxBacklogs: payload.maxBacklogs !== undefined && payload.maxBacklogs !== "" ? Number(payload.maxBacklogs) : 0,
      selectionProcess: String(payload.selectionProcess || "").trim() || null,
      officialLink: String(payload.officialLink || "").trim() || null,
      notes: String(payload.notes || "").trim() || null,
      verified: true,
      createdBy: String(actor.id),
      createdByRole: String(actor.role),
      createdAt: now,
      updatedAt: now,
    };
    this.data.companies.push(record);
    this._logAudit(actor, "company.create", "company", record.id, { companyName, roleTitle });
    this._save();
    return record;
  }

  updateCompany(actor, id, payload) {
    if (!canManagePlacement(actor?.role)) {
      throw new Error("Permission denied: only authorized placement staff or admin can update companies.");
    }
    const idx = this.data.companies.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error("Company record not found.");
    const existing = this.data.companies[idx];
    const updated = {
      ...existing,
      companyName: payload.companyName !== undefined ? String(payload.companyName).trim() : existing.companyName,
      roleTitle: payload.roleTitle !== undefined ? String(payload.roleTitle).trim() : existing.roleTitle,
      packageLpa: payload.packageLpa !== undefined && payload.packageLpa !== "" ? Number(payload.packageLpa) : existing.packageLpa,
      location: payload.location !== undefined ? String(payload.location).trim() || null : existing.location,
      driveDate: payload.driveDate !== undefined ? String(payload.driveDate).trim() || null : existing.driveDate,
      applicationDeadline: payload.applicationDeadline !== undefined ? String(payload.applicationDeadline).trim() || null : existing.applicationDeadline,
      eligibleDepts: payload.eligibleDepts !== undefined
        ? (Array.isArray(payload.eligibleDepts)
            ? payload.eligibleDepts.map((d) => String(d).trim()).filter(Boolean)
            : String(payload.eligibleDepts).split(",").map((d) => d.trim()).filter(Boolean))
        : existing.eligibleDepts,
      minCgpa: payload.minCgpa !== undefined && payload.minCgpa !== "" ? Number(payload.minCgpa) : existing.minCgpa,
      maxBacklogs: payload.maxBacklogs !== undefined && payload.maxBacklogs !== "" ? Number(payload.maxBacklogs) : existing.maxBacklogs,
      selectionProcess: payload.selectionProcess !== undefined ? String(payload.selectionProcess).trim() || null : existing.selectionProcess,
      officialLink: payload.officialLink !== undefined ? String(payload.officialLink).trim() || null : existing.officialLink,
      notes: payload.notes !== undefined ? String(payload.notes).trim() || null : existing.notes,
      updatedAt: new Date().toISOString(),
    };
    this.data.companies[idx] = updated;
    this._logAudit(actor, "company.update", "company", id, { companyName: updated.companyName });
    this._save();
    return updated;
  }

  deleteCompany(actor, id) {
    if (!canManagePlacement(actor?.role)) {
      throw new Error("Permission denied: only authorized placement staff or admin can delete companies.");
    }
    const idx = this.data.companies.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error("Company record not found.");
    const [removed] = this.data.companies.splice(idx, 1);
    this._logAudit(actor, "company.delete", "company", id, { companyName: removed.companyName });
    this._save();
    return { deleted: true, id };
  }

  // ---- Reusable Question Bank ----
  listQuestions(actor, filters = {}) {
    const isStaff = canManagePlacement(actor?.role);
    return this.data.questions
      .filter((q) => {
        if (!isStaff && q.status !== "approved" && q.status !== "published") return false;
        if (filters.category && q.category !== filters.category) return false;
        if (filters.topic && !q.topic.toLowerCase().includes(String(filters.topic).toLowerCase())) return false;
        if (filters.difficulty && q.difficulty !== filters.difficulty) return false;
        if (filters.status && q.status !== filters.status) return false;
        return true;
      })
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }

  findCachedQuestions({ category, topic, difficulty, limit = 5, approvedOnly = false }) {
    const normTopic = String(topic || "").trim().toLowerCase();
    return this.data.questions
      .filter((q) => {
        if (q.category !== category) return false;
        if (difficulty && q.difficulty !== difficulty) return false;
        if (normTopic && !q.topic.toLowerCase().includes(normTopic)) return false;
        if (approvedOnly && q.status !== "approved" && q.status !== "published") return false;
        if (q.status === "rejected") return false;
        return true;
      })
      .slice(0, limit);
  }

  saveQuestions(actor, items, source = "ai_generated") {
    const now = new Date().toISOString();
    const isStaff = canManagePlacement(actor?.role);
    const saved = [];
    for (const item of items) {
      const contentHash = hashQuestion(item.category, item.topic, item.questionText);
      const existing = this.data.questions.find((q) => q.contentHash === contentHash);
      if (existing) {
        saved.push(existing);
        continue;
      }
      const record = {
        id: `pq_${crypto.randomUUID().slice(0, 8)}`,
        category: item.category,
        topic: String(item.topic || "General").trim(),
        difficulty: item.difficulty || "medium",
        questionText: String(item.questionText).trim(),
        options: Array.isArray(item.options) ? item.options : null,
        correctOption: typeof item.correctOption === "number" ? item.correctOption : null,
        explanation: String(item.explanation || "").trim(),
        starterCode: item.starterCode || null,
        source,
        status: isStaff && source === "manual" ? "published" : "pending",
        contentHash,
        createdBy: String(actor?.id || "system"),
        approvedBy: isStaff && source === "manual" ? String(actor.id) : null,
        approvedAt: isStaff && source === "manual" ? now : null,
        createdAt: now,
        updatedAt: now,
      };
      this.data.questions.push(record);
      saved.push(record);
    }
    this._save();
    return saved;
  }

  updateQuestion(actor, id, patch) {
    if (!canManagePlacement(actor?.role)) {
      throw new Error("Permission denied: only authorized staff can edit, approve, or publish questions.");
    }
    const idx = this.data.questions.findIndex((q) => q.id === id);
    if (idx === -1) throw new Error("Question not found.");
    const existing = this.data.questions[idx];
    const allowedStatuses = new Set(["pending", "approved", "rejected", "published"]);
    const nextStatus = patch.status && allowedStatuses.has(patch.status) ? patch.status : existing.status;
    const isApproving = nextStatus === "approved" || nextStatus === "published";
    const updated = {
      ...existing,
      questionText: patch.questionText !== undefined ? String(patch.questionText).trim() : existing.questionText,
      options: Array.isArray(patch.options) ? patch.options : existing.options,
      correctOption: typeof patch.correctOption === "number" ? patch.correctOption : existing.correctOption,
      explanation: patch.explanation !== undefined ? String(patch.explanation).trim() : existing.explanation,
      difficulty: patch.difficulty || existing.difficulty,
      topic: patch.topic !== undefined ? String(patch.topic).trim() : existing.topic,
      status: nextStatus,
      approvedBy: isApproving ? String(actor.id) : existing.approvedBy,
      approvedAt: isApproving ? new Date().toISOString() : existing.approvedAt,
      updatedAt: new Date().toISOString(),
    };
    this.data.questions[idx] = updated;
    this._logAudit(actor, `question.${nextStatus}`, "question", id, { topic: updated.topic });
    this._save();
    return updated;
  }

  deleteQuestion(actor, id) {
    if (!canManagePlacement(actor?.role)) {
      throw new Error("Permission denied: only authorized staff can delete questions.");
    }
    const idx = this.data.questions.findIndex((q) => q.id === id);
    if (idx === -1) throw new Error("Question not found.");
    this.data.questions.splice(idx, 1);
    this._logAudit(actor, "question.delete", "question", id);
    this._save();
    return { deleted: true, id };
  }

  // ---- Protected Resumes ----
  saveResume(actor, { filename, extractedText, analysis }) {
    if (!actor?.id) throw new Error("Authentication required.");
    const now = new Date().toISOString();
    const record = {
      id: `res_${crypto.randomUUID().slice(0, 8)}`,
      studentId: String(actor.id),
      filename: String(filename || "resume.txt").trim(),
      extractedText: String(extractedText || "").slice(0, 20000),
      analysis: analysis || {},
      createdAt: now,
      updatedAt: now,
    };
    this.data.resumes.unshift(record);
    this._save();
    return record;
  }

  listResumes(actor) {
    if (!actor?.id) throw new Error("Authentication required.");
    if (actor.role === "admin") return this.data.resumes;
    return this.data.resumes.filter((r) => String(r.studentId) === String(actor.id));
  }

  deleteResume(actor, id) {
    const idx = this.data.resumes.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error("Resume not found.");
    const record = this.data.resumes[idx];
    if (!canAccessStudentRecord(actor, record.studentId)) {
      throw new Error("Permission denied: you can only delete your own resume.");
    }
    this.data.resumes.splice(idx, 1);
    this._save();
    return { deleted: true, id };
  }

  // ---- Practice Attempts ----
  recordAttempt(actor, payload) {
    if (!actor?.id) throw new Error("Authentication required.");
    const record = {
      id: `att_${crypto.randomUUID().slice(0, 8)}`,
      studentId: String(actor.id),
      deptCode: actor.deptCode || payload.deptCode || null,
      category: String(payload.category || "aptitude"),
      topic: String(payload.topic || "General").trim(),
      score: Number(payload.score || 0),
      maxScore: Number(payload.maxScore || 100),
      metadata: payload.metadata || {},
      createdAt: new Date().toISOString(),
    };
    this.data.attempts.unshift(record);
    this._save();
    return record;
  }

  listAttempts(actor) {
    if (!actor?.id) throw new Error("Authentication required.");
    if (actor.role === "admin") return this.data.attempts;
    if (actor.role === "hod" && actor.deptCode) {
      return this.data.attempts.filter((a) => a.deptCode === actor.deptCode || a.studentId === String(actor.id));
    }
    return this.data.attempts.filter((a) => String(a.studentId) === String(actor.id));
  }

  submitAptitudeAttempt(actor, payload, scoreFn) {
    if (!actor?.id) throw new Error("Authentication required.");
    const sessionId = String(payload.sessionId || "").trim();
    if (!sessionId) throw new Error("Test sessionId is required.");

    // Prevent duplicate submission for the same test session
    const duplicate = this.data.attempts.find(
      (a) => a.studentId === String(actor.id) && a.metadata?.sessionId === sessionId,
    );
    if (duplicate) {
      return { duplicate: true, attempt: duplicate };
    }

    const questionIds = Array.isArray(payload.questionIds) ? payload.questionIds.map(String) : [];
    const storedQuestions = questionIds
      .map((id) => this.data.questions.find((q) => q.id === id))
      .filter(Boolean);
    if (storedQuestions.length === 0) {
      throw new Error("No matching stored questions found for this test session.");
    }

    const selectedAnswers = payload.selectedAnswers && typeof payload.selectedAnswers === "object"
      ? payload.selectedAnswers
      : {};
    const graded = scoreFn(storedQuestions, selectedAnswers);
    const now = new Date().toISOString();

    const record = {
      id: `att_${crypto.randomUUID().slice(0, 8)}`,
      studentId: String(actor.id),
      deptCode: actor.deptCode || null,
      category: "aptitude",
      topic: String(payload.topic || storedQuestions[0]?.topic || "General").trim(),
      difficulty: String(payload.difficulty || storedQuestions[0]?.difficulty || "medium"),
      score: graded.score,
      maxScore: graded.maxScore,
      status: "completed",
      metadata: {
        sessionId,
        total: graded.total,
        correct: graded.correct,
        wrong: graded.wrong,
        unanswered: graded.unanswered,
        accuracy: graded.accuracy,
        timeTakenSec: Math.max(0, Number(payload.timeTakenSec || 0)),
        startedAt: payload.startedAt || now,
        submittedAt: now,
        results: graded.results,
      },
      createdAt: now,
    };
    this.data.attempts.unshift(record);
    this._save();
    return { duplicate: false, attempt: record };
  }

  getPerformanceSummary(actor) {
    const history = this.listAttempts(actor);
    const completed = history.filter((a) => (a.status || "completed") === "completed");
    const aptitude = completed.filter((a) => a.category === "aptitude");
    const coding = completed.filter((a) => a.category === "coding");
    const interviews = completed.filter((a) => a.category === "interview");

    const scores = completed.map((a) => Number(a.score || 0));
    const avgScore = scores.length > 0 ? Math.round(scores.reduce((s, n) => s + n, 0) / scores.length) : 0;
    const highestScore = scores.length > 0 ? Math.max(...scores) : 0;

    let totalCorrect = 0;
    let totalWrong = 0;
    const topicMap = new Map();

    for (const a of aptitude) {
      const c = Number(a.metadata?.correct || 0);
      const w = Number(a.metadata?.wrong || 0);
      totalCorrect += c;
      totalWrong += w;
      const key = String(a.topic || "General");
      const prev = topicMap.get(key) || { topic: key, attempts: 0, totalScore: 0, correct: 0, wrong: 0 };
      prev.attempts += 1;
      prev.totalScore += Number(a.score || 0);
      prev.correct += c;
      prev.wrong += w;
      topicMap.set(key, prev);
    }

    const topicStats = Array.from(topicMap.values()).map((t) => ({
      topic: t.topic,
      attempts: t.attempts,
      avgScore: Math.round(t.totalScore / t.attempts),
      accuracy: t.correct + t.wrong > 0 ? Math.round((t.correct / (t.correct + t.wrong)) * 100) : 0,
    }));

    const strongTopics = topicStats.filter((t) => t.avgScore >= 70).map((t) => t.topic);
    const weakTopics = topicStats.filter((t) => t.avgScore < 50).map((t) => t.topic);
    const totalAnswered = totalCorrect + totalWrong;
    const overallAccuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

    return {
      totalAttempted: history.length,
      totalCompleted: completed.length,
      avgScore,
      highestScore,
      totalQuestionsAnswered: totalAnswered,
      overallAccuracy,
      codingSubmissions: coding.length,
      mockInterviewsCompleted: interviews.length,
      topicStats,
      strongTopics,
      weakTopics,
      history,
    };
  }

  // ---- Audit Logs ----
  listAuditLogs(actor, limit = 100) {
    if (!canManagePlacement(actor?.role)) {
      throw new Error("Permission denied: audit logs are restricted to authorized staff.");
    }
    return this.data.auditLogs.slice(0, limit);
  }
}

export const defaultPlacementStore = new PlacementStore();
