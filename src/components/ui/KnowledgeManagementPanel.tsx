import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import {
  CheckCircle2,
  Edit3,
  Eye,
  FileUp,
  History,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/StateCards";

export interface PortalKnowledgeItem {
  id: string;
  title: string;
  category: string;
  deptCode: string;
  subjectCode: string;
  academicYear: string;
  semester: string;
  sourceType: "file" | "manual";
  filename: string;
  pageCount: number;
  status: "pending" | "approved" | "rejected" | "processing" | "failed";
  processingStage?: string;
  ocrUsed?: boolean;
  ocrPages?: number;
  aiIndexed: boolean;
  failureReason: string | null;
  chunkCount: number;
  version: number;
  versionHistory: Array<{ version: number; note: string; actor: string; at: string }>;
  uploadedBy: string;
  uploaderName: string;
  uploaderRole: string;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AuditItem {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  title: string;
  detail: string;
  createdAt: string;
}

const CATEGORIES = [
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

const ACCEPTED_TYPES = ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt";

async function fileToBase64(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    bin += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(bin);
}

export function KnowledgeManagementPanel({ mode }: { mode: "faculty" | "hod" | "admin" }) {
  const { user } = useAppStore();
  const fileRef = useRef<HTMLInputElement>(null);

  const [items, setItems] = useState<PortalKnowledgeItem[]>([]);
  const [audit, setAudit] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterDept, setFilterDept] = useState(mode === "hod" ? user?.dept_code || "CSE" : "");

  // Upload form
  const [entryMode, setEntryMode] = useState<"file" | "manual">("file");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(CATEGORIES[1]);
  const [deptCode, setDeptCode] = useState(user?.dept_code || "CSE");
  const [subjectCode, setSubjectCode] = useState("");
  const [academicYear, setAcademicYear] = useState("2026-2027");
  const [semester, setSemester] = useState("5");
  const [manualText, setManualText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // Preview / Edit modals
  const [previewItem, setPreviewItem] = useState<PortalKnowledgeItem | null>(null);
  const [editingItem, setEditingItem] = useState<PortalKnowledgeItem | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editText, setEditText] = useState("");
  const [editFile, setEditFile] = useState<File | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showAudit, setShowAudit] = useState(false);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        role: user?.role || mode,
        userId: user?.linked_id || "",
      });
      if (filterDept) qs.set("deptCode", filterDept);
      if (filterCategory) qs.set("category", filterCategory);
      if (filterStatus) qs.set("status", filterStatus);
      if (search.trim()) qs.set("search", search.trim());

      const res = await fetch(`/api/knowledge/list?${qs.toString()}`);
      const data = (await res.json()) as { items?: PortalKnowledgeItem[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to load knowledge items.");
      setItems(data.items ?? []);

      if (mode === "hod" || mode === "admin") {
        const aQs = new URLSearchParams({
          role: mode,
          deptCode: mode === "hod" ? user?.dept_code || "CSE" : "",
        });
        const aRes = await fetch(`/api/knowledge/audit?${aQs.toString()}`);
        if (aRes.ok) {
          const aData = (await aRes.json()) as { audit?: AuditItem[] };
          setAudit(aData.audit ?? []);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to reach knowledge backend.");
    } finally {
      setLoading(false);
    }
  }, [user, mode, filterDept, filterCategory, filterStatus, search]);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) {
      setEntryMode("file");
      setSelectedFile(f);
      if (!title.trim()) setTitle(f.name.replace(/\.[^.]+$/, ""));
    }
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Please enter a document title.");
      return;
    }
    if (entryMode === "file" && !selectedFile) {
      setError("Please choose a file to upload.");
      return;
    }
    if (entryMode === "manual" && !manualText.trim()) {
      setError("Please enter manual knowledge content.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setProgress(25);
    try {
      const base64 = entryMode === "file" && selectedFile ? await fileToBase64(selectedFile) : "";
      setProgress(60);

      const res = await fetch("/api/knowledge/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category,
          deptCode,
          subjectCode: subjectCode.trim(),
          academicYear: academicYear.trim(),
          semester,
          sourceType: entryMode,
          filename: selectedFile?.name || "",
          mimeType: selectedFile?.type || "text/plain",
          base64,
          rawText: manualText,
          uploadedBy: user?.linked_id || "FAC002",
          uploaderName: user?.full_name || "Faculty",
          uploaderRole: user?.role || mode,
        }),
      });
      setProgress(90);
      const data = (await res.json()) as {
        item?: PortalKnowledgeItem;
        duplicate?: boolean;
        error?: string;
      };
      if (!res.ok || !data.item) throw new Error(data.error || "Upload failed.");

      setProgress(100);
      setTitle("");
      setSubjectCode("");
      setManualText("");
      setSelectedFile(null);
      if (data.duplicate) {
        showToast(`Duplicate skipped — "${data.item.title}" is already in the knowledge base.`);
      } else if (data.item.status === "pending") {
        showToast(`Submitted "${data.item.title}" — waiting for HOD approval.`);
      } else if (data.item.aiIndexed) {
        showToast(`Approved & AI-synced "${data.item.title}" (${data.item.chunkCount} chunks).`);
      } else {
        showToast(`Uploaded "${data.item.title}" with status: ${data.item.status}.`);
      }
      await fetchItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setSubmitting(false);
      setTimeout(() => setProgress(0), 600);
    }
  };

  const handleReview = async (id: string, decision: "approve" | "reject") => {
    setBusyId(id);
    setError(null);
    try {
      const note =
        decision === "reject"
          ? window.prompt("Optional rejection reason:", "Needs updated information") || "Rejected"
          : "Approved for CampusGPT AI retrieval";
      const res = await fetch(`/api/knowledge/${encodeURIComponent(id)}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          note,
          actorId: user?.linked_id || "ADMIN",
          actorName: user?.full_name || "Reviewer",
          actorRole: user?.role || mode,
          actorDept: user?.dept_code || "CSE",
        }),
      });
      const data = (await res.json()) as { item?: PortalKnowledgeItem; error?: string };
      if (!res.ok) throw new Error(data.error || "Review failed.");
      showToast(
        decision === "approve"
          ? data.item?.aiIndexed
            ? `Approved & AI-synced (${data.item.chunkCount} chunks)!`
            : `Approved — status: ${data.item?.status}`
          : "Submission rejected and removed from AI retrieval.",
      );
      await fetchItems();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Review failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRetry = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`/api/knowledge/${encodeURIComponent(id)}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorId: user?.linked_id || "ADMIN",
          actorName: user?.full_name || "Admin",
          actorRole: user?.role || mode,
          actorDept: user?.dept_code || "CSE",
        }),
      });
      const data = (await res.json()) as { item?: PortalKnowledgeItem; error?: string };
      if (!res.ok) throw new Error(data.error || "Retry failed.");
      showToast(
        data.item?.aiIndexed
          ? `Retry succeeded! ${data.item.chunkCount} chunks indexed.`
          : `Retry finished with status: ${data.item?.status}`,
      );
      await fetchItems();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Retry failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: PortalKnowledgeItem) => {
    if (!window.confirm(`Delete "${item.title}" and all its AI knowledge chunks?`)) return;
    setBusyId(item.id);
    try {
      const qs = new URLSearchParams({
        actorId: user?.linked_id || "",
        actorName: user?.full_name || "",
        actorRole: user?.role || mode,
        actorDept: user?.dept_code || "CSE",
      });
      const res = await fetch(`/api/knowledge/${encodeURIComponent(item.id)}?${qs.toString()}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Delete failed.");
      showToast(`Deleted "${item.title}" and removed its embeddings.`);
      await fetchItems();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setBusyId(editingItem.id);
    setError(null);
    try {
      const base64 = editFile ? await fileToBase64(editFile) : undefined;
      const res = await fetch(`/api/knowledge/${encodeURIComponent(editingItem.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle.trim(),
          rawText: editText.trim() || undefined,
          filename: editFile?.name,
          mimeType: editFile?.type,
          base64,
          actorId: user?.linked_id || "",
          actorName: user?.full_name || "",
          actorRole: user?.role || mode,
          actorDept: user?.dept_code || "CSE",
        }),
      });
      const data = (await res.json()) as { item?: PortalKnowledgeItem; error?: string };
      if (!res.ok) throw new Error(data.error || "Update failed.");
      setEditingItem(null);
      setEditFile(null);
      setEditText("");
      showToast(`Updated "${data.item?.title}" to v${data.item?.version}.`);
      await fetchItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusyId(null);
    }
  };

  const counts = {
    total: items.length,
    pending: items.filter((i) => i.status === "pending").length,
    approved: items.filter((i) => i.status === "approved" && i.aiIndexed).length,
    rejected: items.filter((i) => i.status === "rejected").length,
    failed: items.filter((i) => i.status === "failed").length,
  };

  const badgeVariant = (item: PortalKnowledgeItem) => {
    if (item.status === "approved" && item.aiIndexed) return "success";
    if (item.status === "pending" || item.status === "processing") return "warning";
    if (item.status === "rejected" || item.status === "failed") return "error";
    return "neutral";
  };

  const badgeLabel = (item: PortalKnowledgeItem) => {
    if (item.status === "approved" && item.aiIndexed) {
      return item.ocrUsed ? "AI Synced (OCR)" : "AI Synced";
    }
    if (item.status === "processing" && item.processingStage) return item.processingStage;
    if (item.status === "approved" && !item.aiIndexed) return "Processing";
    return item.status.charAt(0).toUpperCase() + item.status.slice(1);
  };

  return (
    <section className="rounded-md border border-outline-variant bg-surface-container p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-on-surface">
            Knowledge Management Portal
          </h2>
          <p className="text-xs text-on-surface-variant">
            {mode === "faculty"
              ? "Upload notes, question papers, events & announcements → HOD approval → automatic AI chatbot indexing."
              : mode === "hod"
                ? "Review & approve faculty uploads, publish department knowledge, and keep CampusGPT AI synced."
                : "Monitor all department uploads, override approvals, retry failed indexing, and audit updates."}
          </p>
        </div>
        {(mode === "hod" || mode === "admin") && (
          <button
            type="button"
            onClick={() => setShowAudit((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-high px-3 py-1.5 text-xs font-semibold text-on-surface hover:border-primary"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            {showAudit ? "Hide History" : `Update History (${audit.length})`}
          </button>
        )}
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
        <div className="rounded border border-outline-variant bg-surface-container-low p-3">
          <span className="text-on-surface-variant">Total</span>
          <p className="mt-0.5 font-mono text-lg font-bold text-on-surface">{counts.total}</p>
        </div>
        <div className="rounded border border-outline-variant bg-surface-container-low p-3">
          <span className="text-on-surface-variant">Pending</span>
          <p className="mt-0.5 font-mono text-lg font-bold text-warning">{counts.pending}</p>
        </div>
        <div className="rounded border border-outline-variant bg-surface-container-low p-3">
          <span className="text-on-surface-variant">AI Synced</span>
          <p className="mt-0.5 font-mono text-lg font-bold text-success">{counts.approved}</p>
        </div>
        <div className="rounded border border-outline-variant bg-surface-container-low p-3">
          <span className="text-on-surface-variant">Rejected</span>
          <p className="mt-0.5 font-mono text-lg font-bold text-error">{counts.rejected}</p>
        </div>
        <div className="rounded border border-outline-variant bg-surface-container-low p-3">
          <span className="text-on-surface-variant">Failed</span>
          <p className="mt-0.5 font-mono text-lg font-bold text-error">{counts.failed}</p>
        </div>
      </div>

      {toast && (
        <div className="rounded-md border border-success bg-success-container/20 px-3 py-2 text-xs font-medium text-success">
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-md border border-error bg-error-container/20 px-3 py-2 text-xs font-medium text-error">
          {error}
        </div>
      )}

      {/* Upload / Manual Knowledge Form */}
      <form
        onSubmit={(e) => void handleUpload(e)}
        className="rounded-md border border-outline-variant bg-surface-container-low p-4 space-y-3 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-on-surface">
            Add New Knowledge
          </h3>
          <div className="flex gap-1.5">
            {(["file", "manual"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setEntryMode(m)}
                className={`rounded-full px-3 py-1 font-semibold ${
                  entryMode === m
                    ? "bg-primary-container text-on-primary-container"
                    : "border border-outline-variant bg-surface-container text-on-surface-variant"
                }`}
              >
                {m === "file" ? "Upload File" : "Manual Entry"}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Document / Notice title"
            className="lg:col-span-2 rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-2 text-on-surface"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input
            type="text"
            value={deptCode}
            onChange={(e) => setDeptCode(e.target.value.toUpperCase())}
            placeholder="Dept (e.g. CSE)"
            disabled={mode === "hod"}
            className="rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-2 font-mono text-on-surface disabled:opacity-70"
          />
          <input
            type="text"
            value={subjectCode}
            onChange={(e) => setSubjectCode(e.target.value.toUpperCase())}
            placeholder="Subject (opt. CS501)"
            className="rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-2 font-mono text-on-surface"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            placeholder="Academic Year (2026-2027)"
            className="rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-2 text-on-surface"
          />
          <input
            type="number"
            min={1}
            max={8}
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
            placeholder="Semester"
            className="rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-2 text-on-surface"
          />
        </div>

        {entryMode === "file" ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileRef.current?.click()}
            className={`cursor-pointer rounded-md border-2 border-dashed p-5 text-center transition-colors ${
              dragging
                ? "border-primary bg-primary-container/15"
                : "border-outline-variant bg-surface-container hover:border-primary"
            }`}
          >
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPTED_TYPES}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setSelectedFile(f);
                  if (!title.trim()) setTitle(f.name.replace(/\.[^.]+$/, ""));
                }
                e.target.value = "";
              }}
            />
            <FileUp className="mx-auto h-6 w-6 text-primary" aria-hidden="true" />
            <p className="mt-1.5 font-medium text-on-surface">
              {selectedFile
                ? `Selected: ${selectedFile.name} (${Math.max(1, Math.round(selectedFile.size / 1024))} KB)`
                : "Drag & drop or click to upload PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, CSV, TXT"}
            </p>
            <p className="mt-0.5 text-[11px] text-on-surface-variant">Max file size: 25 MB</p>
          </div>
        ) : (
          <RichTextEditor
            rows={5}
            value={manualText}
            onChange={setManualText}
            ariaLabel="Manual knowledge content editor"
            placeholder="Write announcements, event details, syllabus notes, tournament updates, or placement info..."
          />
        )}

        {progress > 0 && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-highest">
            <div
              className="h-full bg-primary-container transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 rounded-md bg-primary-container px-4 py-2 font-semibold text-on-primary-container hover:opacity-90 disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {mode === "faculty" ? "Submit for HOD Approval" : "Publish & Sync to AI"}
        </button>
      </form>

      {/* Search & Filters */}
      <div className="flex flex-wrap gap-2 text-xs">
        <div className="flex flex-1 min-w-[200px] items-center gap-2 rounded border border-outline-variant bg-surface-container-lowest px-3 py-1.5">
          <Search className="h-3.5 w-3.5 text-on-surface-variant" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, category, subject, uploader..."
            className="w-full bg-transparent text-on-surface focus:outline-none"
          />
        </div>
        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-on-surface"
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-on-surface"
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="failed">Failed</option>
        </select>
        {mode === "admin" && (
          <input
            type="text"
            value={filterDept}
            onChange={(e) => setFilterDept(e.target.value.toUpperCase())}
            placeholder="Dept filter"
            className="w-24 rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 font-mono text-on-surface"
          />
        )}
      </div>

      {/* Document List */}
      {loading ? (
        <div className="flex items-center gap-2 py-6 text-xs text-on-surface-variant">
          <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading knowledge base...
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No knowledge documents yet"
          description="Upload a file or add manual campus information above to power CampusGPT."
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-outline-variant bg-surface-container-low p-3.5 text-xs"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm text-on-surface">{item.title}</span>
                  <StatusBadge variant={badgeVariant(item)} label={badgeLabel(item)} />
                  <span className="font-mono text-[10px] rounded bg-surface-container-high px-1.5 py-0.5 text-on-surface-variant">
                    v{item.version}
                  </span>
                </div>
                <p className="text-on-surface-variant">
                  {item.category} · {item.deptCode}
                  {item.subjectCode ? ` · ${item.subjectCode}` : ""} · by {item.uploaderName} ·{" "}
                  {item.updatedAt.slice(0, 10)}
                  {item.aiIndexed ? ` · ${item.chunkCount} vector chunk(s)` : ""}
                </p>
                {item.failureReason && (
                  <p className="text-error font-medium">Reason: {item.failureReason}</p>
                )}
                {item.status === "rejected" && item.reviewNote && (
                  <p className="text-error">Review note: {item.reviewNote}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(mode === "hod" || mode === "admin") && item.status === "pending" && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleReview(item.id, "approve")}
                      className="inline-flex items-center gap-1 rounded bg-success-container px-2.5 py-1 font-semibold text-on-success-container"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleReview(item.id, "reject")}
                      className="inline-flex items-center gap-1 rounded bg-error-container px-2.5 py-1 font-semibold text-on-error-container"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </>
                )}
                {(mode === "hod" || mode === "admin") && item.status === "failed" && (
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleRetry(item.id)}
                    className="inline-flex items-center gap-1 rounded bg-warning-container px-2.5 py-1 font-semibold text-on-warning-container"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Retry
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewItem(item)}
                  aria-label="Preview document"
                  className="rounded border border-outline-variant p-1.5 text-on-surface-variant hover:text-on-surface"
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(item);
                    setEditTitle(item.title);
                    setEditText("");
                    setEditFile(null);
                  }}
                  aria-label="Edit or replace document"
                  className="rounded border border-outline-variant p-1.5 text-on-surface-variant hover:text-primary"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => void handleDelete(item)}
                  aria-label="Delete document"
                  className="rounded border border-error/40 p-1.5 text-error hover:bg-error-container/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Audit History Drawer Section */}
      {showAudit && (
        <div className="rounded-md border border-outline-variant bg-surface-container-low p-4 space-y-2 text-xs">
          <h3 className="font-semibold text-on-surface">Knowledge Update Activity</h3>
          {audit.length === 0 ? (
            <p className="text-on-surface-variant">No updates recorded yet.</p>
          ) : (
            audit.slice(0, 20).map((a) => (
              <div key={a.id} className="flex flex-wrap justify-between gap-2 border-b border-outline-variant/40 pb-1.5">
                <span>
                  <strong className="font-mono text-tertiary">{a.action}</strong> · {a.title} — {a.detail}
                </span>
                <span className="font-mono text-[11px] text-on-surface-variant">
                  {a.actorName} ({a.actorRole}) · {a.createdAt.slice(0, 16).replace("T", " ")}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-lg border border-outline-variant bg-surface-container p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-on-surface">{previewItem.title}</h3>
              <button type="button" onClick={() => setPreviewItem(null)} aria-label="Close preview">
                <X className="h-4 w-4 text-on-surface-variant" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded bg-surface-container-low p-3">
              <div><span className="text-on-surface-variant">Category:</span> <p className="font-semibold">{previewItem.category}</p></div>
              <div><span className="text-on-surface-variant">Department:</span> <p className="font-mono">{previewItem.deptCode}</p></div>
              <div><span className="text-on-surface-variant">Version:</span> <p className="font-mono">v{previewItem.version}</p></div>
              <div><span className="text-on-surface-variant">AI Chunks:</span> <p className="font-mono">{previewItem.chunkCount}</p></div>
              <div><span className="text-on-surface-variant">File:</span> <p className="font-mono truncate">{previewItem.filename}</p></div>
              <div><span className="text-on-surface-variant">Uploader:</span> <p>{previewItem.uploaderName}</p></div>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-on-surface">Version History</p>
              {previewItem.versionHistory.map((h) => (
                <p key={`${h.version}-${h.at}`} className="text-on-surface-variant font-mono text-[11px]">
                  v{h.version}: {h.note} — {h.actor} ({h.at.slice(0, 10)})
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Edit / Replace Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="w-full max-w-lg rounded-lg border border-outline-variant bg-surface-container p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-on-surface">
                Edit / Replace (v{editingItem.version} → v{editingItem.version + 1})
              </h3>
              <button type="button" onClick={() => setEditingItem(null)} aria-label="Close edit dialog">
                <X className="h-4 w-4 text-on-surface-variant" />
              </button>
            </div>
            <input
              type="text"
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface"
            />
            <input
              type="file"
              accept={ACCEPTED_TYPES}
              onChange={(e) => setEditFile(e.target.files?.[0] || null)}
              className="w-full text-on-surface-variant"
            />
            <RichTextEditor
              rows={4}
              value={editText}
              onChange={setEditText}
              placeholder="Or enter replacement text (old AI chunks are removed automatically)..."
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded border border-outline-variant px-3 py-1.5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === editingItem.id}
                className="rounded bg-primary-container px-4 py-1.5 font-semibold text-on-primary-container"
              >
                Save New Version
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
