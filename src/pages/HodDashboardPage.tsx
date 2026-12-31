import { useAppStore } from "@/store/useAppStore";
import { calcAttendancePct, demoData } from "@/lib/demoDb";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PermissionLock } from "@/components/ui/StateCards";
import { KnowledgeManagementPanel } from "@/components/ui/KnowledgeManagementPanel";

export function HodDashboardPage() {
  const { user, attendance, marks, leaves, settings, updateLeaveStatus } = useAppStore();

  if (!user || user.role !== "hod") {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <PermissionLock message="HOD Analytics is restricted to Heads of Department." />
      </div>
    );
  }

  const avgAttendance =
    attendance.length > 0
      ? (
          attendance.reduce(
            (sum, r) => sum + calcAttendancePct(Number(r.attended), Number(r.conducted)),
            0,
          ) / attendance.length
        ).toFixed(1)
      : "0.0";

  const passRate =
    marks.length > 0
      ? (
          (marks.filter((m) => Number(m.score) >= Number(m.max_marks) * 0.5).length / marks.length) *
          100
        ).toFixed(1)
      : "0.0";

  const shortages = attendance.filter(
    (r) => calcAttendancePct(Number(r.attended), Number(r.conducted)) < settings.attendanceThresholdPct,
  );

  const deptFaculty = demoData.faculty.filter((f) => f.dept_code === user.dept_code);
  const subjects5 = demoData.subjects.filter((s) => s.semester === "5");
  const activeStudents = demoData.students.filter((s) =>
    attendance.some((a) => a.reg_no === s.reg_no),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-on-surface">HOD Analytics — CSE Department</h1>
        <p className="text-xs text-on-surface-variant">
          {user.full_name} · Scoped strictly to {user.dept_code} department · DEMO
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-md border border-outline-variant bg-surface-container p-4">
          <p className="text-xs text-on-surface-variant">Dept Avg Attendance</p>
          <p className="mt-1 font-mono text-2xl font-bold text-on-surface tabular-nums">
            {avgAttendance}%
          </p>
        </div>
        <div className="rounded-md border border-outline-variant bg-surface-container p-4">
          <p className="text-xs text-on-surface-variant">Internal Pass Rate</p>
          <p className="mt-1 font-mono text-2xl font-bold text-success tabular-nums">{passRate}%</p>
        </div>
        <div className="rounded-md border border-outline-variant bg-surface-container p-4">
          <p className="text-xs text-on-surface-variant">Shortage Entries</p>
          <p className="mt-1 font-mono text-2xl font-bold text-warning tabular-nums">
            {shortages.length}
          </p>
        </div>
        <div className="rounded-md border border-outline-variant bg-surface-container p-4">
          <p className="text-xs text-on-surface-variant">Faculty Count</p>
          <p className="mt-1 font-mono text-2xl font-bold text-primary tabular-nums">
            {deptFaculty.length}
          </p>
        </div>
      </div>

      {/* Attendance Heatmap */}
      <section className="rounded-md border border-outline-variant bg-surface-container p-5">
        <h2 className="text-base font-semibold text-on-surface">
          Class Attendance Heatmap (III CSE-A)
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-on-surface-variant">
                <th className="px-3 py-2 font-semibold">Student</th>
                {subjects5.map((sub) => (
                  <th key={sub.subject_code} className="px-3 py-2 text-center font-mono">
                    {sub.subject_code}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {activeStudents.map((st) => (
                <tr key={st.reg_no}>
                  <td className="px-3 py-2.5 font-semibold text-on-surface">{st.name}</td>
                  {subjects5.map((sub) => {
                    const rec = attendance.find(
                      (a) => a.reg_no === st.reg_no && a.subject_code === sub.subject_code,
                    );
                    if (!rec) return <td key={sub.subject_code} className="px-2 py-2 text-center">—</td>;
                    const pct = calcAttendancePct(Number(rec.attended), Number(rec.conducted));
                    const cls =
                      pct >= 85
                        ? "bg-success-container text-on-success-container"
                        : pct >= 75
                          ? "bg-tertiary-container text-on-tertiary-container"
                          : pct >= 65
                            ? "bg-warning-container text-on-warning-container"
                            : "bg-error-container text-on-error-container";
                    return (
                      <td key={sub.subject_code} className="px-2 py-2 text-center">
                        <span className={`inline-block rounded px-2 py-1 font-mono font-bold tabular-nums ${cls}`}>
                          {pct.toFixed(1)}%
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Condonation & Faculty Workload */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-md border border-outline-variant bg-surface-container p-5">
          <h2 className="text-sm font-semibold text-on-surface">
            Condonation &amp; Event Leave Queue
          </h2>
          <div className="mt-3 space-y-2.5">
            {shortages.map((s) => {
              const st = demoData.students.find((x) => x.reg_no === s.reg_no);
              const pct = calcAttendancePct(Number(s.attended), Number(s.conducted));
              const eligible = pct >= settings.condonationMinPct;
              return (
                <div
                  key={`${s.reg_no}-${s.subject_code}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-outline-variant bg-surface-container-low p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-on-surface">
                      {st?.name ?? s.reg_no} · {s.subject_code}
                    </p>
                    <p className="font-mono text-on-surface-variant">
                      {s.attended}/{s.conducted} ({pct}%)
                    </p>
                  </div>
                  <StatusBadge
                    variant={eligible ? "warning" : "error"}
                    label={eligible ? "Eligible (65–74%)" : "Below 65%"}
                  />
                </div>
              );
            })}

            {leaves
              .filter((l) => l.status === "Pending")
              .map((l) => (
                <div
                  key={l.leave_id}
                  className="flex items-center justify-between rounded border border-primary/40 bg-primary-container/10 p-3 text-xs"
                >
                  <span>
                    {l.leave_id} · {l.leave_type} ({l.days}d)
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateLeaveStatus(l.leave_id, "Approved")}
                      className="rounded bg-success-container px-2 py-1 font-semibold text-on-success-container"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => updateLeaveStatus(l.leave_id, "Rejected")}
                      className="rounded bg-error-container px-2 py-1 font-semibold text-on-error-container"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </section>

        <section className="rounded-md border border-outline-variant bg-surface-container p-5">
          <h2 className="text-sm font-semibold text-on-surface">Faculty Workload</h2>
          <div className="mt-3 space-y-2">
            {deptFaculty.map((f) => {
              const count = demoData.subjects.filter((s) => s.faculty_id === f.faculty_id).length;
              return (
                <div
                  key={f.faculty_id}
                  className="flex items-center justify-between rounded border border-outline-variant bg-surface-container-low p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-on-surface">{f.name}</p>
                    <p className="text-on-surface-variant">{f.designation}</p>
                  </div>
                  <span className="rounded-full bg-surface-container-high px-2.5 py-1 font-mono font-semibold text-primary">
                    {count} {count === 1 ? "subject" : "subjects"}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      {/* Knowledge Management Portal (Department Approvals & Publishing) */}
      <KnowledgeManagementPanel mode="hod" />
    </div>
  );
}
