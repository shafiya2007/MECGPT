import { Link } from "react-router-dom";
import { Bell, Calendar, ClipboardList, MessageSquare, Wallet } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import {
  calcAttendancePct,
  demoData,
  formatINR,
  getVisibleAttendance,
  getVisibleFeeLedger,
} from "@/lib/demoDb";
import { AttendanceRing } from "@/components/ui/AttendanceRing";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, PermissionLock } from "@/components/ui/StateCards";

export function StudentDashboardPage() {
  const { user, attendance, feeLedger, notifications, settings, markNotificationRead } =
    useAppStore();

  if (!user || user.role !== "student") {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <PermissionLock message="The Student Dashboard is only available to signed-in students." />
      </div>
    );
  }

  const myAttendance = getVisibleAttendance(user, attendance, demoData.subjects, demoData.students);
  const myLedger = getVisibleFeeLedger(user, feeLedger, demoData.students)[0];
  const myNotifs = notifications.filter(
    (n) => n.recipient_id === user.linked_id || n.recipient_type === "all",
  );

  const avgPct =
    myAttendance.length > 0
      ? (
          myAttendance.reduce(
            (sum, r) => sum + calcAttendancePct(Number(r.attended), Number(r.conducted)),
            0,
          ) / myAttendance.length
        ).toFixed(1)
      : "—";

  const shortageCount = myAttendance.filter(
    (r) => calcAttendancePct(Number(r.attended), Number(r.conducted)) < settings.attendanceThresholdPct,
  ).length;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface">Welcome, {user.full_name}</h1>
          <p className="font-mono text-xs text-on-surface-variant">
            {user.linked_id} · III CSE-A · Semester 5 · DEMO
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-md bg-primary-container px-4 py-2 text-xs font-semibold text-on-primary-container hover:opacity-90"
        >
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          Ask AI about Attendance
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-md border border-outline-variant bg-surface-container p-4">
          <p className="text-xs text-on-surface-variant">Overall Attendance</p>
          <p className="mt-1 font-mono text-2xl font-bold text-on-surface tabular-nums">{avgPct}%</p>
          <div className="mt-2">
            <StatusBadge
              variant={shortageCount > 0 ? "warning" : "success"}
              label={shortageCount > 0 ? `${shortageCount} Shortage` : "All On Track"}
            />
          </div>
        </div>

        <div className="rounded-md border border-outline-variant bg-surface-container p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-on-surface-variant">Fee Balance</p>
            <Wallet className="h-4 w-4 text-tertiary" aria-hidden="true" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-on-surface tabular-nums">
            {myLedger ? formatINR(myLedger.balance_inr) : "—"}
          </p>
          <div className="mt-2">
            <StatusBadge
              variant={myLedger?.status === "Paid" ? "success" : "warning"}
              label={myLedger?.status ?? "Unknown"}
            />
          </div>
        </div>

        <div className="rounded-md border border-outline-variant bg-surface-container p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-on-surface-variant">Upcoming Exams</p>
            <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-on-surface">
            {demoData.exam_schedules.length}
          </p>
          <p className="mt-2 text-xs text-on-surface-variant">
            Next: {demoData.exam_schedules[1]?.exam_name ?? "Internal Test 2"}
          </p>
        </div>

        <div className="rounded-md border border-outline-variant bg-surface-container p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-on-surface-variant">Assignments</p>
            <ClipboardList className="h-4 w-4 text-secondary" aria-hidden="true" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-on-surface">
            {demoData.assignments.length}
          </p>
          <p className="mt-2 text-xs text-on-surface-variant">Active in Semester 5</p>
        </div>
      </div>

      {/* Attendance Rings */}
      <section>
        <h2 className="mb-3 text-base font-semibold text-on-surface">Subject Attendance</h2>
        {myAttendance.length === 0 ? (
          <EmptyState
            title="No attendance recorded yet"
            description="Once faculty marks attendance for your section, it will appear here."
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {myAttendance.map((row) => {
              const sub = demoData.subjects.find((s) => s.subject_code === row.subject_code);
              const pct = calcAttendancePct(Number(row.attended), Number(row.conducted));
              return (
                <AttendanceRing
                  key={row.subject_code}
                  subjectCode={row.subject_code}
                  subjectName={sub?.name ?? row.subject_code}
                  attended={Number(row.attended)}
                  conducted={Number(row.conducted)}
                  percentage={pct}
                  threshold={settings.attendanceThresholdPct}
                />
              );
            })}
          </div>
        )}
      </section>

      {/* Exams & Notifications */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-md border border-outline-variant bg-surface-container p-4">
          <h2 className="text-sm font-semibold text-on-surface">Exam Schedule</h2>
          <div className="mt-3 space-y-2.5">
            {demoData.exam_schedules.map((ex) => (
              <div
                key={ex.exam_id}
                className="rounded-md border border-outline-variant bg-surface-container-low p-3"
              >
                <p className="text-sm font-semibold text-on-surface">{ex.exam_name}</p>
                <p className="mt-0.5 font-mono text-xs text-tertiary">
                  {ex.start_date} to {ex.end_date} · {ex.daily_time}
                </p>
                <p className="text-xs text-on-surface-variant">
                  {ex.venue} · {ex.applies_to}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-md border border-outline-variant bg-surface-container p-4">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-on-surface">Notifications</h2>
          </div>
          <div className="mt-3 space-y-2.5">
            {myNotifs.length === 0 ? (
              <p className="text-xs text-on-surface-variant">No alerts right now.</p>
            ) : (
              myNotifs.map((n) => (
                <div
                  key={n.notification_id}
                  className={`flex items-start justify-between gap-2 rounded-md border p-3 text-xs ${
                    n.read
                      ? "border-outline-variant bg-surface-container-low opacity-75"
                      : "border-primary/50 bg-primary-container/10"
                  }`}
                >
                  <div>
                    <p className="font-semibold text-on-surface">{n.trigger}</p>
                    <p className="mt-0.5 text-on-surface-variant">{n.message}</p>
                  </div>
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => markNotificationRead(n.notification_id)}
                      className="shrink-0 rounded bg-surface-container-high px-2 py-1 text-[10px] font-semibold text-on-surface"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
