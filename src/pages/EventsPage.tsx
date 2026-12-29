import { Award, Calendar, MapPin } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { demoData } from "@/lib/demoDb";
import { StatusBadge } from "@/components/ui/StatusBadge";

export function EventsPage() {
  const { events, announcements } = useAppStore();

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-on-surface">Events &amp; Campus History</h1>
        <p className="text-xs text-on-surface-variant">
          Public timeline, announcements, and student achievements · SHA College (DEMO)
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {events.map((ev) => (
          <div
            key={ev.event_id}
            className="rounded-md border border-outline-variant bg-surface-container p-4 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold text-tertiary">{ev.event_type}</span>
              <StatusBadge
                variant={
                  ev.status.toLowerCase() === "completed"
                    ? "success"
                    : ev.status.toLowerCase() === "upcoming"
                      ? "info"
                      : "neutral"
                }
                label={ev.status}
              />
            </div>
            <h2 className="text-sm font-semibold text-on-surface">{ev.title}</h2>
            <p className="flex items-center gap-1.5 text-xs text-on-surface-variant">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              {ev.start_date} {ev.end_date !== ev.start_date ? `→ ${ev.end_date}` : ""}
            </p>
            <p className="flex items-center gap-1.5 text-xs text-on-surface-variant">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              {ev.venue} · {ev.organizer}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-md border border-outline-variant bg-surface-container p-5">
          <h2 className="text-sm font-semibold text-on-surface">Recent Announcements</h2>
          <div className="mt-3 space-y-2.5">
            {announcements.map((a) => (
              <div
                key={a.announcement_id}
                className="rounded border border-outline-variant bg-surface-container-low p-3 text-xs"
              >
                <p className="font-semibold text-on-surface">{a.title}</p>
                <p className="mt-0.5 text-on-surface-variant">
                  {a.posted_on} · {a.audience} · {a.posted_by}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-md border border-outline-variant bg-surface-container p-5">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-on-surface">Student Achievements</h2>
          </div>
          <div className="mt-3 space-y-2.5">
            {demoData.achievements.map((ac) => {
              const st = demoData.students.find((s) => s.reg_no === ac.reg_no);
              return (
                <div
                  key={ac.achievement_id}
                  className="rounded border border-outline-variant bg-surface-container-low p-3 text-xs"
                >
                  <p className="font-semibold text-on-surface">{ac.achievement}</p>
                  <p className="mt-0.5 text-on-surface-variant">
                    {st?.name ?? ac.reg_no} · Rank {ac.rank_position} · {ac.achieved_on}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
