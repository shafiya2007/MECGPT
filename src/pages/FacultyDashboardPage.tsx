import { useState, type FormEvent } from "react";
import { Check, Megaphone, X } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { calcAttendancePct, demoData, getVisibleAttendance } from "@/lib/demoDb";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PermissionLock } from "@/components/ui/StateCards";
import { KnowledgeManagementPanel } from "@/components/ui/KnowledgeManagementPanel";

export function FacultyDashboardPage() {
  const {
    user,
    attendance,
    marks,
    leaves,
    feeLedger,
    settings,
    markAttendance,
    updateInternalMark,
    updateLeaveStatus,
    postAnnouncement,
  } = useAppStore();

  const [annTitle, setAnnTitle] = useState("");
  const [annAudience, setAnnAudience] = useState("III CSE-A");
  const [annSaved, setAnnSaved] = useState(false);

  if (!user || !["faculty", "hod"].includes(user.role)) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <PermissionLock message="Faculty Tools are restricted to assigned faculty and HODs." />
      </div>
    );
  }

  const assignedSubjects =
    user.role === "hod"
      ? demoData.subjects.filter((s) => s.dept_code === user.dept_code)
      : demoData.subjects.filter((s) => s.faculty_id === user.linked_id);

  const visibleAtt = getVisibleAttendance(user, attendance, demoData.subjects, demoData.students);
  const pendingLeaves = leaves.filter((l) => l.status === "Pending");

  // FR-FAC-03: Class advisors see pending fees COUNT ONLY — NEVER amounts! (FR-FAC-06)
  const pendingFeeCount = feeLedger.filter((f) => Number(f.balance_inr) > 0).length;
  const shortageCount = visibleAtt.filter(
    (a) => calcAttendancePct(Number(a.attended), Number(a.conducted)) < settings.attendanceThresholdPct,
  ).length;

  const handlePostAnnouncement = (e: FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim()) return;
    postAnnouncement(annTitle.trim(), annAudience);
    setAnnTitle("");
    setAnnSaved(true);
    setTimeout(() => setAnnSaved(false), 2000);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-on-surface">Faculty Workspace</h1>
        <p className="text-xs text-on-surface-variant">
          {user.full_name} ({user.linked_id}) · Assigned Subjects:{" "}
          {assignedSubjects.map((s) => s.subject_code).join(", ") || "None"} · DEMO
        </p>
      </div>

      {/* Advisee Summary KPIs (no fee amounts exposed per FR-FAC-03 / FR-FAC-06) */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-md border border-outline-variant bg-surface-container p-4">
          <p className="text-xs text-on-surface-variant">Attendance Shortages</p>
          <p className="mt-1 font-mono text-2xl font-bold text-warning tabular-nums">
            {shortageCount}
          </p>
          <p className="mt-1 text-[11px] text-on-surface-variant">Below {settings.attendanceThresholdPct}%</p>
        </div>
        <div className="rounded-md border border-outline-variant bg-surface-container p-4">
          <p className="text-xs text-on-surface-variant">Pending Fees (Count Only)</p>
          <p className="mt-1 font-mono text-2xl font-bold text-on-surface tabular-nums">
            {pendingFeeCount}
          </p>
          <p className="mt-1 text-[11px] text-on-surface-variant">Amounts hidden per FR-FAC-06</p>
        </div>
        <div className="rounded-md border border-outline-variant bg-surface-container p-4">
          <p className="text-xs text-on-surface-variant">Open Leave Requests</p>
          <p className="mt-1 font-mono text-2xl font-bold text-primary tabular-nums">
            {pendingLeaves.length}
          </p>
          <p className="mt-1 text-[11px] text-on-surface-variant">Awaiting approval</p>
        </div>
      </div>

      {/* Attendance Marking Grid (every change writes to audit_logs) */}
      <section className="rounded-md border border-outline-variant bg-surface-container p-5">
        <h2 className="text-base font-semibold text-on-surface">
          Period Attendance Marking (Assigned Subjects)
        </h2>
        <p className="mt-0.5 text-xs text-on-surface-variant">
          Every update automatically recalculates percentage and appends an entry to the Audit Log.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-container-high text-on-surface-variant">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Student</th>
                <th className="px-3 py-2.5 font-semibold">Subject</th>
                <th className="px-3 py-2.5 font-semibold">Ratio</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 font-semibold text-right">Mark Period</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {visibleAtt.map((row) => {
                const st = demoData.students.find((s) => s.reg_no === row.reg_no);
                const pct = calcAttendancePct(Number(row.attended), Number(row.conducted));
                const isLow = pct < settings.attendanceThresholdPct;
                return (
                  <tr key={`${row.reg_no}-${row.subject_code}`}>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-on-surface">{st?.name ?? row.reg_no}</p>
                      <p className="font-mono text-[11px] text-on-surface-variant">{row.reg_no}</p>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-tertiary">{row.subject_code}</td>
                    <td className="px-3 py-2.5 font-mono tabular-nums">
                      {row.attended}/{row.conducted} ({pct}%)
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge variant={isLow ? "warning" : "success"} label={isLow ? "Shortage" : "On Track"} />
                    </td>
                    <td className="px-3 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => markAttendance(row.reg_no, row.subject_code, true)}
                        className="inline-flex items-center gap-1 rounded bg-success-container px-2 py-1 text-[11px] font-semibold text-on-success-container"
                      >
                        <Check className="h-3 w-3" /> P
                      </button>
                      <button
                        type="button"
                        onClick={() => markAttendance(row.reg_no, row.subject_code, false)}
                        className="inline-flex items-center gap-1 rounded bg-error-container px-2 py-1 text-[11px] font-semibold text-on-error-container"
                      >
                        <X className="h-3 w-3" /> A
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Marks Entry (0-50) */}
      <section className="rounded-md border border-outline-variant bg-surface-container p-5">
        <h2 className="text-base font-semibold text-on-surface">
          Internal Marks Entry (0–{settings.internalMaxMarks})
        </h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {marks
            .filter((m) => assignedSubjects.some((s) => s.subject_code === m.subject_code))
            .map((m) => {
              const st = demoData.students.find((s) => s.reg_no === m.reg_no);
              return (
                <div
                  key={`${m.reg_no}-${m.subject_code}-${m.test_name}`}
                  className="flex items-center justify-between gap-2 rounded border border-outline-variant bg-surface-container-low p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-on-surface">{st?.name ?? m.reg_no}</p>
                    <p className="font-mono text-[11px] text-tertiary">
                      {m.subject_code} · {m.test_name}
                    </p>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={settings.internalMaxMarks}
                    value={m.score}
                    aria-label={`Mark for ${m.reg_no} ${m.subject_code}`}
                    onChange={(e) =>
                      updateInternalMark(m.reg_no, m.subject_code, m.test_name, Number(e.target.value))
                    }
                    className="w-16 rounded border border-outline-variant bg-surface-container-lowest px-2 py-1 text-right font-mono font-bold text-on-surface"
                  />
                </div>
              );
            })}
        </div>
      </section>

      {/* Leave Approvals & Announcements */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-md border border-outline-variant bg-surface-container p-5">
          <h2 className="text-sm font-semibold text-on-surface">Leave Requests</h2>
          <div className="mt-3 space-y-2.5">
            {leaves.map((l) => {
              const st = demoData.students.find((s) => s.reg_no === l.reg_no);
              return (
                <div
                  key={l.leave_id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-outline-variant bg-surface-container-low p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-on-surface">
                      {st?.name ?? l.reg_no} · {l.leave_type} ({l.days}d)
                    </p>
                    <p className="font-mono text-on-surface-variant">
                      {l.from_date} → {l.to_date}
                    </p>
                  </div>
                  {l.status === "Pending" ? (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateLeaveStatus(l.leave_id, "Approved")}
                        className="rounded bg-success-container px-2.5 py-1 font-semibold text-on-success-container"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => updateLeaveStatus(l.leave_id, "Rejected")}
                        className="rounded bg-error-container px-2.5 py-1 font-semibold text-on-error-container"
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    <StatusBadge
                      variant={l.status === "Approved" ? "success" : "error"}
                      label={l.status}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-md border border-outline-variant bg-surface-container p-5">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-on-surface">Post Class Announcement</h2>
          </div>
          <form onSubmit={handlePostAnnouncement} className="mt-3 space-y-3 text-xs">
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="e.g., DBMS Lab batch B rescheduled to Friday"
              className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface"
            />
            <select
              value={annAudience}
              onChange={(e) => setAnnAudience(e.target.value)}
              className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface"
            >
              <option value="III CSE-A">III CSE-A</option>
              <option value="All CSE">All CSE</option>
              <option value="All Students">All Students</option>
            </select>
            {annSaved && <p className="text-success font-medium">Announcement posted.</p>}
            <button
              type="submit"
              className="rounded-md bg-primary-container px-4 py-2 font-semibold text-on-primary-container hover:opacity-90"
            >
              Publish Announcement
            </button>
          </form>
        </section>
      </div>
      {/* Knowledge Management Portal (Faculty Uploads -> HOD Approval -> AI Sync) */}
      <KnowledgeManagementPanel mode="faculty" />
    </div>
  );
}
