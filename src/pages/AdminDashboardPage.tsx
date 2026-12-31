import { useState, type FormEvent } from "react";
import { Download, FileUp, Shield, Sliders, Users, Wallet } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { demoData, formatINR } from "@/lib/demoDb";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PermissionLock } from "@/components/ui/StateCards";
import { AiBackendSettings } from "@/components/ui/AiBackendSettings";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { KnowledgeManagementPanel } from "@/components/ui/KnowledgeManagementPanel";
import type { KnowledgeDoc } from "@/types/domain";

type AdminTab = "users" | "docs" | "fees" | "audit" | "settings";

export function AdminDashboardPage() {
  const {
    user,
    feeLedger,
    knowledgeBase,
    auditLogs,
    settings,
    recordOfflinePayment,
    addKnowledgeDoc,
    updateSettings,
  } = useAppStore();

  const [tab, setTab] = useState<AdminTab>("docs");
  const [payReg, setPayReg] = useState("DIT23CS005");
  const [payAmount, setPayAmount] = useState("10000");
  const [payMode, setPayMode] = useState("UPI");
  const [paySaved, setPaySaved] = useState("");

  const [docTitle, setDocTitle] = useState("");
  const [docVis, setDocVis] = useState<KnowledgeDoc["visibility"]>("public");
  const [docContent, setDocContent] = useState("");

  if (!user || user.role !== "admin") {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <PermissionLock message="Admin Console is restricted to authorized Office Administrators." />
      </div>
    );
  }

  const handlePayment = (e: FormEvent) => {
    e.preventDefault();
    const amt = Number(payAmount);
    if (!amt || amt <= 0) return;
    recordOfflinePayment(payReg, amt, payMode);
    setPaySaved(`Recorded ${formatINR(amt)} payment for ${payReg}.`);
    setTimeout(() => setPaySaved(""), 3000);
  };

  const handleDocUpload = (e: FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim()) return;
    addKnowledgeDoc(docTitle.trim(), docVis, docContent);
    setDocTitle("");
    setDocContent("");
  };

  const exportAuditCsv = () => {
    const header = "id,actor_id,action,table_name,record_key,summary,created_at\n";
    const body = auditLogs
      .map(
        (a) =>
          `"${a.id}","${a.actor_id}","${a.action}","${a.table_name}","${a.record_key}","${a.summary.replace(/"/g, '""')}","${a.created_at}"`,
      )
      .join("\n");
    const blob = new Blob([header + body], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "campusgpt_audit_logs.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof Users }> = [
    { id: "docs", label: "Documents & RAG", icon: FileUp },
    { id: "fees", label: "Fee Payments", icon: Wallet },
    { id: "users", label: "Users", icon: Users },
    { id: "audit", label: "Audit Log", icon: Shield },
    { id: "settings", label: "Rules Config", icon: Sliders },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-on-surface">Admin Console</h1>
        <p className="text-xs text-on-surface-variant">
          SHA College Office Administration · Zero user impersonation &amp; append-only audit (FR-ADM-06, FR-ADM-08) · DEMO
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                tab === item.id
                  ? "bg-primary-container text-on-primary-container"
                  : "border border-outline-variant bg-surface-container text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "docs" && (
        <div className="space-y-6">
          <KnowledgeManagementPanel mode="admin" />
          <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleDocUpload}
            className="space-y-3 rounded-md border border-outline-variant bg-surface-container p-5 text-xs"
          >
            <h2 className="text-base font-semibold text-on-surface">Index New Knowledge Document</h2>
            <input
              type="text"
              required
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Document title (e.g., Library Holiday Notice 2027)"
              className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface"
            />
            <select
              value={docVis}
              onChange={(e) => setDocVis(e.target.value as KnowledgeDoc["visibility"])}
              className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface"
            >
              <option value="public">Public (all visitors &amp; students)</option>
              <option value="students">All Students</option>
              <option value="faculty">Faculty Only</option>
              <option value="hod">HOD Only</option>
              <option value="admin">Admin Only</option>
            </select>
            <RichTextEditor
              rows={6}
              value={docContent}
              onChange={setDocContent}
              ariaLabel="Document content editor"
              placeholder="Write or paste formatted knowledge content (leave blank to simulate scanned PDF 'needs_ocr' status)..."
            />
            <button
              type="submit"
              className="rounded-md bg-primary-container px-4 py-2 font-semibold text-on-primary-container hover:opacity-90"
            >
              Upload &amp; Index
            </button>
          </form>

          <div className="rounded-md border border-outline-variant bg-surface-container p-5">
            <h2 className="text-base font-semibold text-on-surface">
              Indexed Knowledge Base ({knowledgeBase.length})
            </h2>
            <div className="mt-3 space-y-2 max-h-96 overflow-y-auto">
              {knowledgeBase.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-2 rounded border border-outline-variant bg-surface-container-low p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-on-surface">{doc.title}</p>
                    <p className="font-mono text-[11px] text-on-surface-variant">
                      {doc.visibility ?? "public"} · v{doc.version ?? 1}
                    </p>
                  </div>
                  <StatusBadge
                    variant={doc.status === "needs_ocr" ? "warning" : "success"}
                    label={doc.status === "needs_ocr" ? "Needs OCR" : "Ready"}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
        </div>
      )}

      {tab === "fees" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handlePayment}
            className="space-y-3 rounded-md border border-outline-variant bg-surface-container p-5 text-xs"
          >
            <h2 className="text-base font-semibold text-on-surface">Record Offline Fee Payment</h2>
            <select
              value={payReg}
              onChange={(e) => setPayReg(e.target.value)}
              className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface"
            >
              {feeLedger.map((f) => {
                const st = demoData.students.find((s) => s.reg_no === f.reg_no);
                return (
                  <option key={f.reg_no} value={f.reg_no}>
                    {st?.name ?? f.reg_no} ({f.reg_no}) — Bal: {formatINR(f.balance_inr)}
                  </option>
                );
              })}
            </select>
            <input
              type="number"
              min={1}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 font-mono text-on-surface"
            />
            <select
              value={payMode}
              onChange={(e) => setPayMode(e.target.value)}
              className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface"
            >
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="DD">Demand Draft</option>
              <option value="NEFT">NEFT</option>
            </select>
            {paySaved && <p className="text-success font-medium">{paySaved}</p>}
            <button
              type="submit"
              className="rounded-md bg-primary-container px-4 py-2 font-semibold text-on-primary-container hover:opacity-90"
            >
              Generate Receipt &amp; Update Ledger
            </button>
          </form>

          <div className="rounded-md border border-outline-variant bg-surface-container p-5">
            <h2 className="text-base font-semibold text-on-surface">Fee Ledger Overview</h2>
            <div className="mt-3 space-y-2">
              {feeLedger.map((f) => {
                const st = demoData.students.find((s) => s.reg_no === f.reg_no);
                return (
                  <div
                    key={f.reg_no}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-outline-variant bg-surface-container-low p-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-on-surface">{st?.name ?? f.reg_no}</p>
                      <p className="font-mono text-[11px] text-on-surface-variant">
                        Due {formatINR(f.total_due_inr)} · Paid {formatINR(f.paid_inr)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-warning tabular-nums">
                        {formatINR(f.balance_inr)}
                      </span>
                      <StatusBadge
                        variant={f.status === "Paid" ? "success" : "warning"}
                        label={f.status}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === "users" && (
        <div className="rounded-md border border-outline-variant bg-surface-container overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-container-high text-on-surface-variant">
              <tr>
                <th className="px-4 py-3 font-semibold">Name</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Role</th>
                <th className="px-4 py-3 font-semibold">Linked ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {demoData.users.map((u) => (
                <tr key={u.email}>
                  <td className="px-4 py-3 font-semibold text-on-surface">{u.full_name}</td>
                  <td className="px-4 py-3 font-mono text-on-surface-variant">{u.email}</td>
                  <td className="px-4 py-3 capitalize text-primary font-semibold">{u.role}</td>
                  <td className="px-4 py-3 font-mono text-tertiary">{u.linked_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "audit" && (
        <div className="rounded-md border border-outline-variant bg-surface-container p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-on-surface">Append-Only Audit Log</h2>
              <p className="text-xs text-on-surface-variant">
                Identifiers are masked per NFR-PRV-04. Rows cannot be edited or deleted.
              </p>
            </div>
            <button
              type="button"
              onClick={exportAuditCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-high px-3 py-1.5 text-xs font-semibold text-on-surface"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
          <div className="space-y-2">
            {auditLogs.map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-outline-variant bg-surface-container-low p-3 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-tertiary">{a.action}</span>
                  <span className="ml-2 font-mono text-on-surface-variant">{a.table_name}</span>
                  <p className="mt-0.5 text-on-surface">{a.summary}</p>
                </div>
                <span className="font-mono text-[11px] text-on-surface-variant">
                  {a.actor_id} · {a.created_at.slice(0, 19).replace("T", " ")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "settings" && (
        <div className="space-y-6">
          <AiBackendSettings />
          <div className="max-w-lg rounded-md border border-outline-variant bg-surface-container p-5 space-y-4 text-xs">
          <h2 className="text-base font-semibold text-on-surface">
            Business Rules Configuration (Stored in Data)
          </h2>
          <div>
            <label className="block font-semibold text-on-surface">
              BR-01 Attendance Threshold (%)
            </label>
            <input
              type="number"
              min={50}
              max={95}
              value={settings.attendanceThresholdPct}
              onChange={(e) => updateSettings({ attendanceThresholdPct: Number(e.target.value) })}
              className="mt-1 w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 font-mono text-on-surface"
            />
          </div>
          <div>
            <label className="block font-semibold text-on-surface">
              BR-05 Late Fee per Day (INR)
            </label>
            <input
              type="number"
              min={0}
              value={settings.lateFeePerDayInr}
              onChange={(e) => updateSettings({ lateFeePerDayInr: Number(e.target.value) })}
              className="mt-1 w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 font-mono text-on-surface"
            />
          </div>
          <div>
            <label className="block font-semibold text-on-surface">
              FR-CHAT-11 Chat Retention (Months)
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={settings.chatRetentionMonths}
              onChange={(e) => updateSettings({ chatRetentionMonths: Number(e.target.value) })}
              className="mt-1 w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 font-mono text-on-surface"
            />
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
