import { useEffect, useState } from "react";
import {
  Briefcase,
  Building2,
  CheckCircle2,
  Code2,
  FileText,
  GraduationCap,
  Loader2,
  MessageSquare,
  Play,
  Plus,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { useAppStore } from "@/store/useAppStore";

type TabId = "overview" | "aptitude" | "performance" | "coding" | "interview" | "resume" | "companies" | "bank";

interface GradedQuestionResult {
  questionId: string;
  questionText: string;
  options: string[];
  selectedOption: number | null;
  correctOption: number;
  isCorrect: boolean;
  explanation: string;
}

interface AttemptRecord {
  id: string;
  category: string;
  topic: string;
  difficulty?: string;
  score: number;
  maxScore: number;
  status?: string;
  createdAt: string;
  metadata?: {
    correct?: number;
    wrong?: number;
    unanswered?: number;
    accuracy?: number;
    timeTakenSec?: number;
    results?: GradedQuestionResult[];
  };
}

interface PerformanceSummary {
  totalAttempted: number;
  totalCompleted: number;
  avgScore: number;
  highestScore: number;
  totalQuestionsAnswered: number;
  overallAccuracy: number;
  codingSubmissions: number;
  mockInterviewsCompleted: number;
  topicStats: Array<{ topic: string; attempts: number; avgScore: number; accuracy: number }>;
  strongTopics: string[];
  weakTopics: string[];
  history: AttemptRecord[];
}

interface Company {
  id: string;
  companyName: string;
  roleTitle: string;
  packageLpa: number | null;
  location: string | null;
  driveDate: string | null;
  eligibleDepts: string[];
  minCgpa: number;
  maxBacklogs: number;
  selectionProcess: string | null;
  verified: boolean;
}

interface QuestionItem {
  id: string;
  category: string;
  topic: string;
  difficulty: string;
  questionText: string;
  options: string[] | null;
  correctOption: number | null;
  explanation: string;
  status: string;
  source: string;
}

interface RecommendationResult {
  readinessLevel: string;
  summary: string;
  prioritySkills: string[];
  studyPlan: string[];
  companyFitNotes: string;
}

interface CodingAssistResult {
  hint: string;
  approach: string;
  timeComplexity: string;
  spaceComplexity: string;
  issues: string[];
  improvedCode: string | null;
}

interface ResumeAnalysisResult {
  atsScore: number;
  summary: string;
  strengths: string[];
  gaps: string[];
  actionItems: string[];
  recommendedRoles: string[];
}

export function PlacementPage() {
  const { user } = useAppStore();
  const role = user?.role ?? "guest";
  const isStaff = role === "faculty" || role === "hod" || role === "admin";

  const headers = {
    "Content-Type": "application/json",
    "x-user-id": user?.id ?? user?.linked_id ?? "",
    "x-user-role": role,
    "x-user-dept": user?.dept_code ?? "",
  };

  const [tab, setTab] = useState<TabId>("overview");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Verified companies
  const [companies, setCompanies] = useState<Company[]>([]);
  const [compName, setCompName] = useState("");
  const [compRole, setCompRole] = useState("");
  const [compPkg, setCompPkg] = useState("");
  const [compCgpa, setCompCgpa] = useState("6.5");
  const [compDepts, setCompDepts] = useState("CSE,IT");
  const [compDate, setCompDate] = useState("");

  // Recommendations
  const [recs, setRecs] = useState<RecommendationResult | null>(null);

  // Aptitude test session state
  const [aptTopic, setAptTopic] = useState("Percentages & Ratios");
  const [aptDiff, setAptDiff] = useState("medium");
  const [aptCount, setAptCount] = useState(3);
  const [aptSessionId, setAptSessionId] = useState("");
  const [aptStartedAt, setAptStartedAt] = useState<string>("");
  const [aptElapsedSec, setAptElapsedSec] = useState(0);
  const [aptCurrentIdx, setAptCurrentIdx] = useState(0);
  const [aptQuestions, setAptQuestions] = useState<QuestionItem[]>([]);
  const [aptSelected, setAptSelected] = useState<Record<string, number>>({});
  const [aptMeta, setAptMeta] = useState<{ reused: number; created: number } | null>(null);
  const [aptConfirmSubmit, setAptConfirmSubmit] = useState(false);
  const [aptSubmitting, setAptSubmitting] = useState(false);
  const [aptResult, setAptResult] = useState<AttemptRecord | null>(null);

  // Centralized Performance Dashboard
  const [perf, setPerf] = useState<PerformanceSummary | null>(null);
  const [perfFilterCat, setPerfFilterCat] = useState("all");
  const [perfFilterTopic, setPerfFilterTopic] = useState("");
  const [selectedAttempt, setSelectedAttempt] = useState<AttemptRecord | null>(null);

  // Question Bank (staff)
  const [bankQuestions, setBankQuestions] = useState<QuestionItem[]>([]);

  // Coding
  const [codeProblem, setCodeProblem] = useState("Given an array of integers, find two indices whose values sum to a target.");
  const [codeText, setCodeText] = useState("function twoSum(nums, target) {\n  // Write your solution here\n}");
  const [codeLang, setCodeLang] = useState("javascript");
  const [codeAssist, setCodeAssist] = useState<CodingAssistResult | null>(null);
  const [execResult, setExecResult] = useState<{ executed: boolean; message?: string; stdout?: string; stderr?: string } | null>(null);

  // Mock Interview
  const [intRole, setIntRole] = useState("Software Developer");
  const [intQuestions, setIntQuestions] = useState<Array<{ id: string; question: string; focus: string }>>([]);
  const [intAnswers, setIntAnswers] = useState<Record<string, string>>({});
  const [intEvals, setIntEvals] = useState<Record<string, { score: number; strengths: string[]; improvements: string[]; sampleAnswer: string }>>({});

  // Resume
  const [resumeText, setResumeText] = useState("");
  const [resumeFileName, setResumeFileName] = useState("resume.txt");
  const [targetRole, setTargetRole] = useState("Software Engineer");
  const [resumeResult, setResumeResult] = useState<ResumeAnalysisResult | null>(null);
  const [savedResumes, setSavedResumes] = useState<Array<{ id: string; filename: string; createdAt: string; analysis: ResumeAnalysisResult }>>([]);

  const loadCompanies = async () => {
    try {
      const r = await fetch("/api/placement/companies", { headers });
      const data = await r.json();
      if (r.ok) setCompanies(data.companies ?? []);
    } catch {
      // silent
    }
  };

  const loadBank = async () => {
    try {
      const r = await fetch("/api/placement/questions", { headers });
      const data = await r.json();
      if (r.ok) setBankQuestions(data.questions ?? []);
    } catch {
      // silent
    }
  };

  const loadResumes = async () => {
    try {
      const r = await fetch("/api/placement/resumes", { headers });
      const data = await r.json();
      if (r.ok) setSavedResumes(data.resumes ?? []);
    } catch {
      // silent
    }
  };

  const loadPerformance = async () => {
    try {
      const r = await fetch("/api/placement/performance", { headers });
      const data = await r.json();
      if (r.ok) setPerf(data as PerformanceSummary);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    void loadCompanies();
    void loadBank();
    void loadResumes();
    void loadPerformance();
    // Restore active aptitude session on refresh
    try {
      const saved = sessionStorage.getItem("campusgpt_apt_session");
      if (saved) {
        const parsed = JSON.parse(saved) as {
          sessionId: string;
          topic: string;
          difficulty: string;
          startedAt: string;
          questions: QuestionItem[];
          selected: Record<string, number>;
          currentIdx: number;
        };
        if (parsed.sessionId && Array.isArray(parsed.questions) && parsed.questions.length > 0) {
          setAptSessionId(parsed.sessionId);
          setAptTopic(parsed.topic);
          setAptDiff(parsed.difficulty);
          setAptStartedAt(parsed.startedAt);
          setAptQuestions(parsed.questions);
          setAptSelected(parsed.selected || {});
          setAptCurrentIdx(parsed.currentIdx || 0);
        }
      }
    } catch {
      // ignore corrupt sessionStorage
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!aptSessionId || aptResult || aptQuestions.length === 0) return;
    const timer = window.setInterval(() => {
      const start = new Date(aptStartedAt).getTime();
      if (Number.isFinite(start)) setAptElapsedSec(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [aptSessionId, aptResult, aptQuestions.length, aptStartedAt]);

  useEffect(() => {
    if (!aptSessionId || aptResult || aptQuestions.length === 0) return;
    try {
      sessionStorage.setItem(
        "campusgpt_apt_session",
        JSON.stringify({
          sessionId: aptSessionId,
          topic: aptTopic,
          difficulty: aptDiff,
          startedAt: aptStartedAt,
          questions: aptQuestions,
          selected: aptSelected,
          currentIdx: aptCurrentIdx,
        }),
      );
    } catch {
      // ignore storage quota errors
    }
  }, [aptSessionId, aptTopic, aptDiff, aptStartedAt, aptQuestions, aptSelected, aptCurrentIdx, aptResult]);

  const handleGetRecommendations = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/placement/recommendations", {
        method: "POST",
        headers,
        body: JSON.stringify({
          academicContext: {
            deptCode: user?.dept_code || "CSE",
            semester: 6,
            cgpa: 7.8,
            attendancePct: 86,
            backlogs: 0,
            skills: ["JavaScript", "Python", "SQL"],
          },
        }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Failed to generate recommendations.");
      setRecs(data.recommendations);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error generating recommendations.");
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateAptitude = async () => {
    setBusy(true);
    setError(null);
    setAptSelected({});
    setAptResult(null);
    setAptConfirmSubmit(false);
    setAptCurrentIdx(0);
    try {
      const r = await fetch("/api/placement/questions/generate", {
        method: "POST",
        headers,
        body: JSON.stringify({ topic: aptTopic, difficulty: aptDiff, count: aptCount }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Aptitude generation failed.");
      const qs = (data.questions ?? []) as QuestionItem[];
      setAptQuestions(qs);
      setAptSessionId(`apt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
      setAptStartedAt(new Date().toISOString());
      setAptElapsedSec(0);
      setAptMeta({ reused: data.reusedFromBank ?? 0, created: data.generatedNew ?? 0 });
      void loadBank();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error generating aptitude set.");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAptitudeTest = async () => {
    if (aptSubmitting || !aptSessionId || aptQuestions.length === 0) return;
    setAptSubmitting(true);
    setError(null);
    try {
      const r = await fetch("/api/placement/aptitude/submit", {
        method: "POST",
        headers,
        body: JSON.stringify({
          sessionId: aptSessionId,
          topic: aptTopic,
          difficulty: aptDiff,
          questionIds: aptQuestions.map((q) => q.id),
          selectedAnswers: aptSelected,
          timeTakenSec: aptElapsedSec,
          startedAt: aptStartedAt,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Failed to submit test.");
      setAptResult(data.attempt as AttemptRecord);
      setAptConfirmSubmit(false);
      try {
        sessionStorage.removeItem("campusgpt_apt_session");
      } catch {
        // ignore
      }
      void loadPerformance();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error submitting test.");
    } finally {
      setAptSubmitting(false);
    }
  };

  const handleCodingAssist = async (mode: string) => {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/placement/coding/assist", {
        method: "POST",
        headers,
        body: JSON.stringify({ problem: codeProblem, code: codeText, language: codeLang, mode }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Coding assistance failed.");
      setCodeAssist(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error getting coding assistance.");
    } finally {
      setBusy(false);
    }
  };

  const handleRunCode = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/placement/coding/execute", {
        method: "POST",
        headers,
        body: JSON.stringify({ code: codeText, language: codeLang }),
      });
      const data = await r.json();
      setExecResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error executing code.");
    } finally {
      setBusy(false);
    }
  };

  const handleStartInterview = async () => {
    setBusy(true);
    setError(null);
    setIntEvals({});
    try {
      const r = await fetch("/api/placement/interview/start", {
        method: "POST",
        headers,
        body: JSON.stringify({ roleTitle: intRole, difficulty: "medium" }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Failed to start mock interview.");
      setIntQuestions(data.questions ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error starting interview.");
    } finally {
      setBusy(false);
    }
  };

  const handleEvaluateAnswer = async (q: { id: string; question: string }) => {
    const answer = intAnswers[q.id] || "";
    if (!answer.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/placement/interview/evaluate", {
        method: "POST",
        headers,
        body: JSON.stringify({ question: q.question, answer, roleTitle: intRole }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Evaluation failed.");
      setIntEvals((prev) => ({ ...prev, [q.id]: data }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error evaluating answer.");
    } finally {
      setBusy(false);
    }
  };

  const handleAnalyzeResume = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/placement/resumes/analyze", {
        method: "POST",
        headers,
        body: JSON.stringify({ filename: resumeFileName, resumeText, targetRole }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Resume analysis failed.");
      setResumeResult(data.analysis);
      void loadResumes();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error analyzing resume.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddCompany = async () => {
    if (!compName.trim() || !compRole.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/placement/companies", {
        method: "POST",
        headers,
        body: JSON.stringify({
          companyName: compName,
          roleTitle: compRole,
          packageLpa: compPkg,
          minCgpa: compCgpa,
          eligibleDepts: compDepts,
          driveDate: compDate,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Could not add company.");
      setCompName("");
      setCompRole("");
      setCompPkg("");
      setCompDate("");
      void loadCompanies();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error adding company.");
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateQuestionStatus = async (id: string, status: string) => {
    setError(null);
    try {
      const r = await fetch(`/api/placement/questions/${id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Failed to update question.");
      void loadBank();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error updating question.");
    }
  };

  const tabs: Array<{ id: TabId; label: string; icon: typeof Briefcase; staffOnly?: boolean }> = [
    { id: "overview", label: "Overview", icon: Sparkles },
    { id: "aptitude", label: "Aptitude", icon: GraduationCap },
    { id: "performance", label: "My Performance", icon: CheckCircle2 },
    { id: "coding", label: "Coding", icon: Code2 },
    { id: "interview", label: "Mock Interview", icon: MessageSquare },
    { id: "resume", label: "Resume Analyzer", icon: FileText },
    { id: "companies", label: `Verified Drives (${companies.length})`, icon: Building2 },
    ...(isStaff ? [{ id: "bank" as TabId, label: `Question Bank (${bankQuestions.length})`, icon: Briefcase, staffOnly: true }] : []),
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-6">
      <div className="glass-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold text-on-surface">
              <Briefcase className="h-5 w-5 text-primary" />
              Placement Preparation Hub
            </h1>
            <p className="mt-1 text-xs text-on-surface-variant">
              Powered by GroqCloud AI with reusable question bank caching, structured validation, and verified-only company listings.
            </p>
          </div>
          <span className="rounded-full border border-outline-variant bg-surface-container px-3 py-1 text-[11px] font-semibold text-on-surface-variant">
            Role: {role.toUpperCase()}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  tab === t.id
                    ? "bg-primary-container text-on-primary-container"
                    : "border border-outline-variant bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {tab === "overview" && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-outline-variant bg-surface-container p-4">
              <div className="text-[11px] text-on-surface-variant">Verified Company Drives</div>
              <div className="mt-1 text-2xl font-bold text-on-surface">{companies.length}</div>
              <div className="mt-1 text-[11px] text-on-surface-variant">
                {companies.length === 0 ? "No fabricated data. Staff-verified only." : "Authorized entries"}
              </div>
            </div>
            <div className="rounded-xl border border-outline-variant bg-surface-container p-4">
              <div className="text-[11px] text-on-surface-variant">Reusable Question Bank</div>
              <div className="mt-1 text-2xl font-bold text-on-surface">{bankQuestions.length}</div>
              <div className="mt-1 text-[11px] text-on-surface-variant">Reduces repeated AI API calls</div>
            </div>
            <div className="rounded-xl border border-outline-variant bg-surface-container p-4">
              <div className="text-[11px] text-on-surface-variant">Saved Resumes</div>
              <div className="mt-1 text-2xl font-bold text-on-surface">{savedResumes.length}</div>
              <div className="mt-1 text-[11px] text-on-surface-variant">Private to your account</div>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGetRecommendations()}
            className="flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2 text-xs font-semibold text-on-primary-container hover:opacity-90 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Generate Personalized Readiness Recommendations
          </button>

          {recs && (
            <div className="rounded-xl border border-outline-variant bg-surface-container p-4 space-y-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-on-surface">Readiness Level:</span>
                <span className="rounded-full bg-primary-container px-2.5 py-0.5 font-bold text-on-primary-container">
                  {recs.readinessLevel}
                </span>
              </div>
              <p className="text-on-surface-variant">{recs.summary}</p>
              <div>
                <div className="font-semibold text-on-surface">Priority Skills</div>
                <ul className="mt-1 list-disc pl-5 text-on-surface-variant">
                  {recs.prioritySkills.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-on-surface">Study Plan</div>
                <ul className="mt-1 list-disc pl-5 text-on-surface-variant">
                  {recs.studyPlan.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
              <div className="rounded-lg border border-outline-variant p-3 text-on-surface-variant">
                <span className="font-semibold text-on-surface">Company Fit Notes: </span>
                {recs.companyFitNotes}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "aptitude" && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex-1 min-w-[180px] text-xs text-on-surface-variant">
              Topic
              <input
                value={aptTopic}
                onChange={(e) => setAptTopic(e.target.value)}
                className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface"
              />
            </label>
            <label className="text-xs text-on-surface-variant">
              Difficulty
              <select
                value={aptDiff}
                onChange={(e) => setAptDiff(e.target.value)}
                className="mt-1 block rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </label>
            <label className="text-xs text-on-surface-variant">
              Questions
              <select
                value={aptCount}
                onChange={(e) => setAptCount(Number(e.target.value))}
                className="mt-1 block rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface"
              >
                <option value={3}>3</option>
                <option value={5}>5</option>
              </select>
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGenerateAptitude()}
              className="flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2 text-xs font-semibold text-on-primary-container disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Start New Test
            </button>
          </div>

          {aptMeta && !aptResult && (
            <p className="text-[11px] text-on-surface-variant">
              Reused from Question Bank: <strong>{aptMeta.reused}</strong> | Newly generated: <strong>{aptMeta.created}</strong>
            </p>
          )}

          {aptResult && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-3 text-center">
                  <div className="text-[11px] text-emerald-200">Score</div>
                  <div className="text-2xl font-bold text-emerald-100">{aptResult.score}%</div>
                </div>
                <div className="rounded-xl border border-outline-variant bg-surface-container p-3 text-center">
                  <div className="text-[11px] text-on-surface-variant">Correct</div>
                  <div className="text-2xl font-bold text-emerald-300">{aptResult.metadata?.correct ?? 0}</div>
                </div>
                <div className="rounded-xl border border-outline-variant bg-surface-container p-3 text-center">
                  <div className="text-[11px] text-on-surface-variant">Wrong</div>
                  <div className="text-2xl font-bold text-red-300">{aptResult.metadata?.wrong ?? 0}</div>
                </div>
                <div className="rounded-xl border border-outline-variant bg-surface-container p-3 text-center">
                  <div className="text-[11px] text-on-surface-variant">Time Taken</div>
                  <div className="text-2xl font-bold text-on-surface">{aptResult.metadata?.timeTakenSec ?? 0}s</div>
                </div>
              </div>

              <div className="space-y-3">
                {(aptResult.metadata?.results ?? []).map((r, i) => (
                  <div key={r.questionId} className="rounded-xl border border-outline-variant bg-surface-container p-4 text-xs space-y-2">
                    <div className="font-semibold text-on-surface">
                      Q{i + 1}. {r.questionText}
                    </div>
                    <div className="text-on-surface-variant">
                      Your answer:{" "}
                      <strong className={r.isCorrect ? "text-emerald-300" : "text-red-300"}>
                        {r.selectedOption !== null ? r.options[r.selectedOption] : "Unanswered"}
                      </strong>
                      {" • "}
                      Correct answer: <strong className="text-emerald-300">{r.options[r.correctOption]}</strong>
                    </div>
                    <p className="rounded-lg border border-outline-variant p-2.5 text-on-surface-variant">
                      <strong className="text-on-surface">Explanation:</strong> {r.explanation}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setTab("performance")}
                  className="rounded-lg bg-primary-container px-4 py-2 text-xs font-semibold text-on-primary-container"
                >
                  View in My Performance
                </button>
                <button
                  type="button"
                  onClick={() => void handleGenerateAptitude()}
                  className="rounded-lg border border-outline-variant bg-surface-container px-4 py-2 text-xs font-medium text-on-surface"
                >
                  Start Another Test
                </button>
              </div>
            </div>
          )}

          {!aptResult && aptQuestions.length > 0 && (() => {
            const q = aptQuestions[aptCurrentIdx];
            const picked = aptSelected[q.id];
            const answeredCount = Object.keys(aptSelected).length;
            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
                  <span>
                    Question <strong className="text-on-surface">{aptCurrentIdx + 1}</strong> of{" "}
                    <strong className="text-on-surface">{aptQuestions.length}</strong> • Answered: {answeredCount}
                  </span>
                  <span className="font-mono">Timer: {Math.floor(aptElapsedSec / 60)}:{String(aptElapsedSec % 60).padStart(2, "0")}</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {aptQuestions.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setAptCurrentIdx(idx)}
                      className={`h-7 w-7 rounded-md text-xs font-semibold transition ${
                        idx === aptCurrentIdx
                          ? "bg-primary-container text-on-primary-container"
                          : aptSelected[item.id] !== undefined
                            ? "border border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                            : "border border-outline-variant bg-surface-container text-on-surface-variant"
                      }`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>

                <div className="rounded-xl border border-outline-variant bg-surface-container p-5 text-xs space-y-3">
                  <div className="text-sm font-semibold text-on-surface">
                    Q{aptCurrentIdx + 1}. {q.questionText}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(q.options ?? []).map((opt, oi) => (
                      <button
                        key={oi}
                        type="button"
                        onClick={() => setAptSelected((prev) => ({ ...prev, [q.id]: oi }))}
                        className={`rounded-lg border px-3 py-2.5 text-left transition ${
                          picked === oi
                            ? "border-primary bg-primary-container/30 text-on-surface font-semibold"
                            : "border-outline-variant hover:bg-surface-container-high text-on-surface-variant"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={aptCurrentIdx === 0}
                      onClick={() => setAptCurrentIdx((i) => Math.max(0, i - 1))}
                      className="rounded-lg border border-outline-variant bg-surface-container px-4 py-2 text-xs font-medium text-on-surface disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={aptCurrentIdx >= aptQuestions.length - 1}
                      onClick={() => setAptCurrentIdx((i) => Math.min(aptQuestions.length - 1, i + 1))}
                      className="rounded-lg border border-outline-variant bg-surface-container px-4 py-2 text-xs font-medium text-on-surface disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>

                  {!aptConfirmSubmit ? (
                    <button
                      type="button"
                      onClick={() => setAptConfirmSubmit(true)}
                      className="rounded-lg bg-primary-container px-4 py-2 text-xs font-semibold text-on-primary-container"
                    >
                      Submit Test
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-on-surface-variant">
                        Submit ({answeredCount}/{aptQuestions.length} answered)?
                      </span>
                      <button
                        type="button"
                        disabled={aptSubmitting}
                        onClick={() => void handleSubmitAptitudeTest()}
                        className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        {aptSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Confirm Submit
                      </button>
                      <button
                        type="button"
                        onClick={() => setAptConfirmSubmit(false)}
                        className="rounded-lg border border-outline-variant px-3 py-1.5 text-xs text-on-surface-variant"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {tab === "performance" && (
        <div className="glass-panel rounded-2xl p-5 space-y-5">
          <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
            <div className="rounded-xl border border-outline-variant bg-surface-container p-3">
              <div className="text-[11px] text-on-surface-variant">Tests Attempted</div>
              <div className="mt-1 text-xl font-bold text-on-surface">{perf?.totalAttempted ?? 0}</div>
            </div>
            <div className="rounded-xl border border-outline-variant bg-surface-container p-3">
              <div className="text-[11px] text-on-surface-variant">Tests Completed</div>
              <div className="mt-1 text-xl font-bold text-on-surface">{perf?.totalCompleted ?? 0}</div>
            </div>
            <div className="rounded-xl border border-outline-variant bg-surface-container p-3">
              <div className="text-[11px] text-on-surface-variant">Average Score</div>
              <div className="mt-1 text-xl font-bold text-on-surface">{perf?.avgScore ?? 0}%</div>
            </div>
            <div className="rounded-xl border border-outline-variant bg-surface-container p-3">
              <div className="text-[11px] text-on-surface-variant">Highest Score</div>
              <div className="mt-1 text-xl font-bold text-emerald-300">{perf?.highestScore ?? 0}%</div>
            </div>
            <div className="rounded-xl border border-outline-variant bg-surface-container p-3">
              <div className="text-[11px] text-on-surface-variant">Questions Answered</div>
              <div className="mt-1 text-xl font-bold text-on-surface">{perf?.totalQuestionsAnswered ?? 0}</div>
            </div>
            <div className="rounded-xl border border-outline-variant bg-surface-container p-3">
              <div className="text-[11px] text-on-surface-variant">Overall Accuracy</div>
              <div className="mt-1 text-xl font-bold text-on-surface">{perf?.overallAccuracy ?? 0}%</div>
            </div>
            <div className="rounded-xl border border-outline-variant bg-surface-container p-3">
              <div className="text-[11px] text-on-surface-variant">Coding Submissions</div>
              <div className="mt-1 text-xl font-bold text-on-surface">{perf?.codingSubmissions ?? 0}</div>
            </div>
            <div className="rounded-xl border border-outline-variant bg-surface-container p-3">
              <div className="text-[11px] text-on-surface-variant">Mock Interviews</div>
              <div className="mt-1 text-xl font-bold text-on-surface">{perf?.mockInterviewsCompleted ?? 0}</div>
            </div>
          </div>

          {perf && perf.topicStats.length > 0 && (
            <div className="rounded-xl border border-outline-variant bg-surface-container p-4 space-y-2">
              <div className="text-xs font-semibold text-on-surface">Topic-wise Performance</div>
              {perf.topicStats.map((t) => (
                <div key={t.topic} className="space-y-1 text-xs">
                  <div className="flex justify-between text-on-surface-variant">
                    <span>{t.topic} ({t.attempts} attempts)</span>
                    <span className="font-semibold text-on-surface">{t.avgScore}% • Acc {t.accuracy}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-surface">
                    <div className="h-2 rounded-full bg-primary" style={{ width: `${Math.min(100, t.avgScore)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <select
              value={perfFilterCat}
              onChange={(e) => setPerfFilterCat(e.target.value)}
              className="rounded-lg border border-outline-variant bg-surface-container px-3 py-1.5 text-xs text-on-surface"
            >
              <option value="all">All Categories</option>
              <option value="aptitude">Aptitude</option>
              <option value="coding">Coding</option>
              <option value="interview">Mock Interview</option>
            </select>
            <input
              placeholder="Filter by topic..."
              value={perfFilterTopic}
              onChange={(e) => setPerfFilterTopic(e.target.value)}
              className="rounded-lg border border-outline-variant bg-surface-container px-3 py-1.5 text-xs text-on-surface"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-outline-variant text-on-surface-variant">
                <tr>
                  <th className="py-2 pr-3">Test</th>
                  <th className="py-2 pr-3">Topic</th>
                  <th className="py-2 pr-3">Difficulty</th>
                  <th className="py-2 pr-3">Score</th>
                  <th className="py-2 pr-3">Correct</th>
                  <th className="py-2 pr-3">Wrong</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {(perf?.history ?? [])
                  .filter((h) => perfFilterCat === "all" || h.category === perfFilterCat)
                  .filter((h) => !perfFilterTopic || h.topic.toLowerCase().includes(perfFilterTopic.toLowerCase()))
                  .map((h) => (
                    <tr
                      key={h.id}
                      onClick={() => setSelectedAttempt(h)}
                      className="cursor-pointer border-b border-outline-variant/50 hover:bg-surface-container"
                    >
                      <td className="py-2 pr-3 capitalize text-on-surface">{h.category}</td>
                      <td className="py-2 pr-3 text-on-surface-variant">{h.topic}</td>
                      <td className="py-2 pr-3 capitalize text-on-surface-variant">{h.difficulty || "—"}</td>
                      <td className="py-2 pr-3 font-semibold text-on-surface">{h.score}%</td>
                      <td className="py-2 pr-3 text-emerald-300">{h.metadata?.correct ?? "—"}</td>
                      <td className="py-2 pr-3 text-red-300">{h.metadata?.wrong ?? "—"}</td>
                      <td className="py-2 pr-3 text-on-surface-variant">{new Date(h.createdAt).toLocaleDateString()}</td>
                      <td className="py-2 capitalize text-emerald-300">{h.status || "completed"}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {(!perf || perf.history.length === 0) && (
              <p className="py-6 text-center text-xs text-on-surface-variant">
                No completed placement tests yet. Complete an aptitude test to see your real history here.
              </p>
            )}
          </div>

          {selectedAttempt && (
            <div className="rounded-xl border border-outline-variant bg-surface-container p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <strong className="text-on-surface">
                  Attempt Details: {selectedAttempt.topic} ({selectedAttempt.score}%)
                </strong>
                <button
                  type="button"
                  onClick={() => setSelectedAttempt(null)}
                  className="text-on-surface-variant hover:text-on-surface"
                >
                  Close
                </button>
              </div>
              {(selectedAttempt.metadata?.results ?? []).map((r, idx) => (
                <div key={r.questionId} className="rounded-lg border border-outline-variant p-2.5 space-y-1">
                  <div className="font-medium text-on-surface">Q{idx + 1}. {r.questionText}</div>
                  <div className="text-on-surface-variant">
                    Selected: <strong className={r.isCorrect ? "text-emerald-300" : "text-red-300"}>{r.selectedOption !== null ? r.options[r.selectedOption] : "Unanswered"}</strong> • Correct: <strong className="text-emerald-300">{r.options[r.correctOption]}</strong>
                  </div>
                  <div className="text-on-surface-variant">{r.explanation}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "coding" && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="grid gap-3">
            <label className="text-xs text-on-surface-variant">
              Problem Statement
              <textarea
                rows={2}
                value={codeProblem}
                onChange={(e) => setCodeProblem(e.target.value)}
                className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface"
              />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={codeLang}
                onChange={(e) => setCodeLang(e.target.value)}
                className="rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface"
              >
                <option value="javascript">JavaScript</option>
                <option value="python">Python</option>
                <option value="java">Java</option>
                <option value="cpp">C++</option>
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCodingAssist("hint")}
                className="rounded-lg bg-primary-container px-3 py-2 text-xs font-semibold text-on-primary-container disabled:opacity-50"
              >
                Get AI Hint & Complexity
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCodingAssist("review")}
                className="rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs font-medium text-on-surface hover:bg-surface-container-high"
              >
                Review My Code
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRunCode()}
                className="flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs font-medium text-on-surface hover:bg-surface-container-high"
              >
                <Play className="h-3.5 w-3.5" /> Run in Sandbox
              </button>
            </div>
            <textarea
              rows={8}
              value={codeText}
              onChange={(e) => setCodeText(e.target.value)}
              className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 font-mono text-xs text-on-surface"
            />
          </div>

          {execResult && (
            <div className="rounded-xl border border-outline-variant bg-surface-container p-3 text-xs text-on-surface-variant">
              <strong className="text-on-surface">Sandbox Execution: </strong>
              {execResult.executed ? (
                <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px]">{execResult.stdout || execResult.stderr || "(no output)"}</pre>
              ) : (
                <span>{execResult.message}</span>
              )}
            </div>
          )}

          {codeAssist && (
            <div className="rounded-xl border border-outline-variant bg-surface-container p-4 text-xs space-y-2">
              <div><strong className="text-on-surface">Hint:</strong> <span className="text-on-surface-variant">{codeAssist.hint}</span></div>
              <div><strong className="text-on-surface">Approach:</strong> <span className="text-on-surface-variant">{codeAssist.approach}</span></div>
              <div className="flex gap-4 text-on-surface-variant">
                <span><strong className="text-on-surface">Time:</strong> {codeAssist.timeComplexity}</span>
                <span><strong className="text-on-surface">Space:</strong> {codeAssist.spaceComplexity}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "interview" && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex-1 min-w-[200px] text-xs text-on-surface-variant">
              Target Role
              <input
                value={intRole}
                onChange={(e) => setIntRole(e.target.value)}
                className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface"
              />
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartInterview()}
              className="flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2 text-xs font-semibold text-on-primary-container disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Start Mock Interview
            </button>
          </div>
          {intQuestions.map((q) => {
            const ev = intEvals[q.id];
            return (
              <div key={q.id} className="rounded-xl border border-outline-variant bg-surface-container p-4 text-xs space-y-2">
                <div className="font-semibold text-on-surface">{q.question}</div>
                <span className="inline-block rounded-full border border-outline-variant px-2 py-0.5 text-[10px] text-on-surface-variant">{q.focus}</span>
                <textarea
                  rows={3}
                  placeholder="Type your answer..."
                  value={intAnswers[q.id] || ""}
                  onChange={(e) => setIntAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleEvaluateAnswer(q)}
                  className="rounded-lg bg-primary-container px-3 py-1.5 text-xs font-semibold text-on-primary-container"
                >
                  Evaluate Answer
                </button>
                {ev && (
                  <div className="rounded-lg border border-outline-variant p-3 space-y-1 text-on-surface-variant">
                    <div className="font-semibold text-on-surface">Score: {ev.score} / 10</div>
                    <div><strong>Strengths:</strong> {ev.strengths.join("; ")}</div>
                    <div><strong>Improvements:</strong> {ev.improvements.join("; ")}</div>
                    <div><strong>Sample Answer:</strong> {ev.sampleAnswer}</div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === "resume" && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-on-surface-variant">
              Filename
              <input
                value={resumeFileName}
                onChange={(e) => setResumeFileName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface"
              />
            </label>
            <label className="text-xs text-on-surface-variant">
              Target Role
              <input
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface"
              />
            </label>
          </div>
          <textarea
            rows={7}
            placeholder="Paste your resume text here for ATS & skill-gap analysis (protected under your account)..."
            value={resumeText}
            onChange={(e) => setResumeText(e.target.value)}
            className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface"
          />
          <button
            type="button"
            disabled={busy || resumeText.trim().length < 30}
            onClick={() => void handleAnalyzeResume()}
            className="flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2 text-xs font-semibold text-on-primary-container disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
            Analyze & Save Resume
          </button>

          {resumeResult && (
            <div className="rounded-xl border border-outline-variant bg-surface-container p-4 text-xs space-y-2">
              <div className="text-sm font-bold text-on-surface">ATS Score: {resumeResult.atsScore} / 100</div>
              <p className="text-on-surface-variant">{resumeResult.summary}</p>
              <div><strong className="text-on-surface">Strengths:</strong> <span className="text-on-surface-variant">{resumeResult.strengths.join("; ")}</span></div>
              <div><strong className="text-on-surface">Gaps:</strong> <span className="text-on-surface-variant">{resumeResult.gaps.join("; ")}</span></div>
              <div><strong className="text-on-surface">Action Items:</strong> <span className="text-on-surface-variant">{resumeResult.actionItems.join("; ")}</span></div>
            </div>
          )}
        </div>
      )}

      {tab === "companies" && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="text-xs text-on-surface-variant">
            Only verified recruitment information entered by authorized placement officers, HODs, or administrators is listed here.
          </div>

          {isStaff && (
            <div className="rounded-xl border border-outline-variant bg-surface-container p-4 space-y-3">
              <div className="text-xs font-semibold text-on-surface">Add Verified Company Drive</div>
              <div className="grid gap-2 sm:grid-cols-3">
                <input placeholder="Company Name *" value={compName} onChange={(e) => setCompName(e.target.value)} className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface" />
                <input placeholder="Role Title *" value={compRole} onChange={(e) => setCompRole(e.target.value)} className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface" />
                <input placeholder="Package (LPA)" value={compPkg} onChange={(e) => setCompPkg(e.target.value)} className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface" />
                <input placeholder="Min CGPA" value={compCgpa} onChange={(e) => setCompCgpa(e.target.value)} className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface" />
                <input placeholder="Eligible Depts (CSE,IT)" value={compDepts} onChange={(e) => setCompDepts(e.target.value)} className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface" />
                <input type="date" value={compDate} onChange={(e) => setCompDate(e.target.value)} className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface" />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAddCompany()}
                className="flex items-center gap-1.5 rounded-lg bg-primary-container px-4 py-2 text-xs font-semibold text-on-primary-container"
              >
                <Plus className="h-3.5 w-3.5" /> Add Verified Drive
              </button>
            </div>
          )}

          {companies.length === 0 ? (
            <div className="rounded-xl border border-dashed border-outline-variant p-6 text-center text-xs text-on-surface-variant">
              No verified company drives have been published yet.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {companies.map((c) => (
                <div key={c.id} className="rounded-xl border border-outline-variant bg-surface-container p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-on-surface">{c.companyName}</span>
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">Verified</span>
                  </div>
                  <div className="text-on-surface-variant">{c.roleTitle} {c.packageLpa ? `• ${c.packageLpa} LPA` : ""}</div>
                  <div className="text-on-surface-variant">Min CGPA: {c.minCgpa} • Depts: {c.eligibleDepts.join(", ") || "All"}</div>
                  {c.driveDate && <div className="text-on-surface-variant">Drive Date: {c.driveDate}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "bank" && isStaff && (
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <div className="text-xs text-on-surface-variant">
            Review, approve, reject, or publish reusable questions generated by GroqCloud AI.
          </div>
          {bankQuestions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-outline-variant p-6 text-center text-xs text-on-surface-variant">
              Question bank is empty. Generate aptitude questions to populate it.
            </div>
          ) : (
            bankQuestions.map((q) => (
              <div key={q.id} className="rounded-xl border border-outline-variant bg-surface-container p-4 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-on-surface">{q.topic} ({q.difficulty})</span>
                  <span className="rounded-full border border-outline-variant px-2 py-0.5 text-[10px] uppercase text-on-surface-variant">{q.status}</span>
                </div>
                <p className="text-on-surface">{q.questionText}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleUpdateQuestionStatus(q.id, "published")}
                    className="flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-200"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Publish
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleUpdateQuestionStatus(q.id, "rejected")}
                    className="flex items-center gap-1 rounded-lg bg-red-500/20 px-2.5 py-1 text-[11px] font-semibold text-red-200"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/placement/questions/${q.id}`, { method: "DELETE", headers });
                      void loadBank();
                    }}
                    className="flex items-center gap-1 rounded-lg border border-outline-variant px-2.5 py-1 text-[11px] text-on-surface-variant"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
