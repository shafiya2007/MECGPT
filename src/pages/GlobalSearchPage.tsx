import { useState } from "react";
import { Search } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { demoData, getVisibleStudents } from "@/lib/demoDb";
import { EmptyState } from "@/components/ui/StateCards";

export function GlobalSearchPage() {
  const { user, events, announcements, knowledgeBase } = useAppStore();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const visibleStudents = user
    ? getVisibleStudents(user, demoData.students, demoData.faculty)
    : [];

  const matchedStudents = q
    ? visibleStudents.filter(
        (s) => s.name.toLowerCase().includes(q) || s.reg_no.toLowerCase().includes(q),
      )
    : [];
  const matchedFaculty = q
    ? demoData.faculty.filter(
        (f) => f.name.toLowerCase().includes(q) || f.designation.toLowerCase().includes(q),
      )
    : [];
  const matchedDocs = q
    ? knowledgeBase.filter(
        (d) => d.title.toLowerCase().includes(q) || d.content.toLowerCase().includes(q),
      )
    : [];
  const matchedNotes = q
    ? demoData.notes.filter(
        (n) => n.title.toLowerCase().includes(q) || n.subject_code.toLowerCase().includes(q),
      )
    : [];
  const matchedEvents = q
    ? events.filter((e) => e.title.toLowerCase().includes(q) || e.venue.toLowerCase().includes(q))
    : [];
  const matchedAnnouncements = q
    ? announcements.filter((a) => a.title.toLowerCase().includes(q))
    : [];

  const total =
    matchedStudents.length +
    matchedFaculty.length +
    matchedDocs.length +
    matchedNotes.length +
    matchedEvents.length +
    matchedAnnouncements.length;

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-on-surface">Global Search</h1>
        <p className="text-xs text-on-surface-variant">
          Permission-filtered search across English &amp; Tamil college content (FR-SRC-01..03)
        </p>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-outline-variant bg-surface-container px-4 py-3 focus-within:border-primary">
        <Search className="h-4 w-4 text-on-surface-variant" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search DBMS, hostel, Meenakshi, hackathon, வருகை..."
          className="flex-1 bg-transparent text-sm text-on-surface focus:outline-none"
        />
      </div>

      {!q ? (
        <EmptyState
          title="Start typing to search"
          description="Search matches documents, notes, announcements, events, faculty, and students within your permissions."
        />
      ) : total === 0 ? (
        <EmptyState
          title="No matching records"
          description={`No authorized results found for "${query}" in English or Tamil.`}
        />
      ) : (
        <div className="space-y-4">
          {matchedDocs.length > 0 && (
            <section className="rounded-md border border-outline-variant bg-surface-container p-4 space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-tertiary">
                Knowledge Documents ({matchedDocs.length})
              </h2>
              {matchedDocs.map((d) => (
                <div key={d.id} className="text-xs">
                  <p className="font-semibold text-on-surface">{d.title}</p>
                  <p className="font-mono text-on-surface-variant">{d.source_path}</p>
                </div>
              ))}
            </section>
          )}
          {matchedNotes.length > 0 && (
            <section className="rounded-md border border-outline-variant bg-surface-container p-4 space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-primary">
                Notes &amp; Papers ({matchedNotes.length})
              </h2>
              {matchedNotes.map((n) => (
                <div key={n.item_id} className="text-xs">
                  <p className="font-semibold text-on-surface">{n.title}</p>
                  <p className="font-mono text-on-surface-variant">{n.item_id} · {n.subject_code}</p>
                </div>
              ))}
            </section>
          )}
          {matchedFaculty.length > 0 && (
            <section className="rounded-md border border-outline-variant bg-surface-container p-4 space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-secondary">
                Faculty ({matchedFaculty.length})
              </h2>
              {matchedFaculty.map((f) => (
                <div key={f.faculty_id} className="text-xs">
                  <p className="font-semibold text-on-surface">{f.name}</p>
                  <p className="text-on-surface-variant">{f.designation} · {f.email}</p>
                </div>
              ))}
            </section>
          )}
          {matchedStudents.length > 0 && (
            <section className="rounded-md border border-outline-variant bg-surface-container p-4 space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-success">
                Students (Within Your Permissions: {matchedStudents.length})
              </h2>
              {matchedStudents.map((s) => (
                <div key={s.reg_no} className="text-xs">
                  <p className="font-semibold text-on-surface">{s.name}</p>
                  <p className="font-mono text-on-surface-variant">{s.reg_no} · {s.section}</p>
                </div>
              ))}
            </section>
          )}
          {matchedEvents.length > 0 && (
            <section className="rounded-md border border-outline-variant bg-surface-container p-4 space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-warning">
                Events ({matchedEvents.length})
              </h2>
              {matchedEvents.map((e) => (
                <div key={e.event_id} className="text-xs">
                  <p className="font-semibold text-on-surface">{e.title}</p>
                  <p className="text-on-surface-variant">{e.start_date} · {e.venue}</p>
                </div>
              ))}
            </section>
          )}
          {matchedAnnouncements.length > 0 && (
            <section className="rounded-md border border-outline-variant bg-surface-container p-4 space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                Announcements ({matchedAnnouncements.length})
              </h2>
              {matchedAnnouncements.map((a) => (
                <div key={a.announcement_id} className="text-xs">
                  <p className="font-semibold text-on-surface">{a.title}</p>
                  <p className="text-on-surface-variant">{a.posted_on}</p>
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
