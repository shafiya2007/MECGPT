import { useState } from "react";
import { BookOpen, Calendar, ClipboardList, FileText, Award } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { demoData, getVisibleMarks } from "@/lib/demoDb";
import { PermissionLock } from "@/components/ui/StateCards";

type Tab = "timetable" | "syllabus" | "notes" | "marks" | "assignments";

export function StudentAcademicsPage() {
  const { user, marks } = useAppStore();
  const [tab, setTab] = useState<Tab>("timetable");

  if (!user || user.role !== "student") {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <PermissionLock message="Student Academics is scoped to enrolled students." />
      </div>
    );
  }

  const myMarks = getVisibleMarks(user, marks, demoData.subjects, demoData.students);

  const tabs: Array<{ id: Tab; label: string; icon: typeof Calendar }> = [
    { id: "timetable", label: "Timetable", icon: Calendar },
    { id: "syllabus", label: "Syllabus", icon: BookOpen },
    { id: "notes", label: "Notes & Papers", icon: FileText },
    { id: "marks", label: "Internal Marks", icon: Award },
    { id: "assignments", label: "Assignments", icon: ClipboardList },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-on-surface">Academics</h1>
        <p className="text-xs text-on-surface-variant">III CSE-A · Semester 5 · SHA College (DEMO)</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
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

      {tab === "timetable" && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {demoData.timetable_slots.map((slot, idx) => {
            const sub = demoData.subjects.find((s) => s.subject_code === slot.subject_code);
            return (
              <div
                key={`${slot.day}-${slot.period_no}-${idx}`}
                className="rounded-md border border-outline-variant bg-surface-container p-3.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-primary">{slot.day}</span>
                  <span className="font-mono text-on-surface-variant">
                    P{slot.period_no} · {slot.start_time.slice(0, 5)}–{slot.end_time.slice(0, 5)}
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-on-surface">
                  {sub?.name ?? slot.activity ?? slot.subject_code}
                </p>
                <p className="text-xs text-on-surface-variant">
                  {slot.subject_code} {slot.room ? `· Room ${slot.room}` : ""}
                  {slot.batch ? ` · Batch ${slot.batch}` : ""}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {tab === "syllabus" && (
        <div className="space-y-3">
          {demoData.syllabus_units.map((u) => {
            const sub = demoData.subjects.find((s) => s.subject_code === u.subject_code);
            return (
              <div
                key={`${u.subject_code}-${u.unit_no}`}
                className="rounded-md border border-outline-variant bg-surface-container p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-tertiary">
                    {u.subject_code} · Unit {u.unit_no}
                  </span>
                  <span className="font-mono text-xs text-on-surface-variant">{u.hours} hrs</span>
                </div>
                <h3 className="mt-1 text-sm font-semibold text-on-surface">
                  {sub?.name ? `${sub.name} — ` : ""}
                  {u.title}
                </h3>
                <p className="mt-1 text-xs text-on-surface-variant">{u.topics}</p>
              </div>
            );
          })}
        </div>
      )}

      {tab === "notes" && (
        <div className="grid gap-3 md:grid-cols-2">
          {demoData.notes.map((n) => (
            <div
              key={n.item_id}
              className="rounded-md border border-outline-variant bg-surface-container p-4"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono font-semibold text-tertiary">{n.item_id}</span>
                <span className="rounded-full bg-surface-container-high px-2 py-0.5 text-[10px] font-semibold">
                  {n.item_type}
                </span>
              </div>
              <h3 className="mt-1.5 text-sm font-semibold text-on-surface">{n.title}</h3>
              <p className="mt-1 text-xs text-on-surface-variant">
                {n.subject_code} · {n.uploaded_by} · {n.uploaded_on}
              </p>
              <p className="mt-1 font-mono text-[11px] text-primary">{n.file_name}</p>
            </div>
          ))}
        </div>
      )}

      {tab === "marks" && (
        <div className="rounded-md border border-outline-variant bg-surface-container overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-container-high text-on-surface-variant">
              <tr>
                <th className="px-4 py-3 font-semibold">Subject</th>
                <th className="px-4 py-3 font-semibold">Test</th>
                <th className="px-4 py-3 font-semibold text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {myMarks.map((m) => {
                const sub = demoData.subjects.find((s) => s.subject_code === m.subject_code);
                return (
                  <tr key={`${m.subject_code}-${m.test_name}`}>
                    <td className="px-4 py-3">
                      <span className="font-mono text-tertiary">{m.subject_code}</span>{" "}
                      <span className="font-medium text-on-surface">{sub?.name}</span>
                    </td>
                    <td className="px-4 py-3 text-on-surface-variant">{m.test_name}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-on-surface tabular-nums">
                      {m.score} / {m.max_marks}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === "assignments" && (
        <div className="grid gap-3 md:grid-cols-2">
          {demoData.assignments.map((a) => (
            <div
              key={a.assignment_code}
              className="rounded-md border border-outline-variant bg-surface-container p-4"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono font-semibold text-primary">{a.assignment_code}</span>
                <span className="font-mono text-warning">Due {a.deadline}</span>
              </div>
              <h3 className="mt-1.5 text-sm font-semibold text-on-surface">{a.title}</h3>
              <p className="mt-1 text-xs text-on-surface-variant">
                {a.subject_code} · Submissions: {a.submissions}/{a.total_students}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
