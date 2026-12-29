import { useState, type FormEvent } from "react";
import { Award, Download, Wallet } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import {
  calcInclusiveDays,
  demoData,
  formatINR,
  getVisibleFeeLedger,
} from "@/lib/demoDb";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PermissionLock } from "@/components/ui/StateCards";

export function StudentProfilePage() {
  const { user, feeLedger, feePayments, leaves, settings, applyLeave } = useAppStore();
  const [leaveType, setLeaveType] = useState("Medical");
  const [fromDate, setFromDate] = useState("2027-01-04");
  const [toDate, setToDate] = useState("2027-01-05");
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  if (!user || user.role !== "student") {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <PermissionLock message="Student Profile & Fee Ledger are private to the owning student." />
      </div>
    );
  }

  const profile = demoData.students.find((s) => s.reg_no === user.linked_id);
  const myLedger = getVisibleFeeLedger(user, feeLedger, demoData.students)[0];
  const myPayments = feePayments.filter((p) => p.reg_no === user.linked_id);
  const myLeaves = leaves.filter((l) => l.reg_no === user.linked_id);
  const myAchievements = demoData.achievements.filter((a) => a.reg_no === user.linked_id);
  const days = calcInclusiveDays(fromDate, toDate);

  const handleLeaveSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (days <= 0) {
      setFeedback({ ok: false, msg: "End date must be on or after start date." });
      return;
    }
    const res = applyLeave({ leaveType, fromDate, toDate, days, reason });
    if (!res.ok) {
      setFeedback({ ok: false, msg: res.error ?? "Unable to submit leave." });
      return;
    }
    setReason("");
    setFeedback({ ok: true, msg: "Leave request submitted as Pending." });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      {/* Header Profile Card */}
      <div className="rounded-md border border-outline-variant bg-surface-container p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-on-surface">{profile?.name ?? user.full_name}</h1>
            <p className="font-mono text-xs text-tertiary">
              {profile?.reg_no} · {profile?.dept_code} · Batch {profile?.batch_year} · Section {profile?.section}
            </p>
          </div>
          <StatusBadge variant="success" label={profile?.status ?? "Active"} />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded bg-surface-container-low p-3">
            <span className="text-on-surface-variant">Hostel Block</span>
            <p className="mt-0.5 font-semibold text-on-surface">{profile?.hostel_block || "Day Scholar"}</p>
          </div>
          <div className="rounded bg-surface-container-low p-3">
            <span className="text-on-surface-variant">Transport Route</span>
            <p className="mt-0.5 font-semibold text-on-surface">{profile?.transport_route || "Not opted"}</p>
          </div>
          <div className="rounded bg-surface-container-low p-3">
            <span className="text-on-surface-variant">Semester</span>
            <p className="mt-0.5 font-semibold text-on-surface">Semester {profile?.semester}</p>
          </div>
        </div>
      </div>

      {/* Fee Ledger */}
      <section className="rounded-md border border-outline-variant bg-surface-container p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="text-base font-semibold text-on-surface">Fee Ledger &amp; Receipts</h2>
          </div>
          {myLedger && (
            <StatusBadge
              variant={myLedger.status === "Paid" ? "success" : "warning"}
              label={myLedger.status}
            />
          )}
        </div>

        {myLedger && (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded bg-surface-container-low p-3">
              <span className="text-xs text-on-surface-variant">Total Due</span>
              <p className="mt-1 font-mono text-lg font-bold text-on-surface tabular-nums">
                {formatINR(myLedger.total_due_inr)}
              </p>
            </div>
            <div className="rounded bg-surface-container-low p-3">
              <span className="text-xs text-on-surface-variant">Paid</span>
              <p className="mt-1 font-mono text-lg font-bold text-success tabular-nums">
                {formatINR(myLedger.paid_inr)}
              </p>
            </div>
            <div className="rounded bg-surface-container-low p-3">
              <span className="text-xs text-on-surface-variant">Balance</span>
              <p className="mt-1 font-mono text-lg font-bold text-warning tabular-nums">
                {formatINR(myLedger.balance_inr)}
              </p>
            </div>
          </div>
        )}
        {myLedger?.notes && (
          <p className="mt-3 text-xs text-primary">Scholarship / Note: {myLedger.notes}</p>
        )}

        <div className="mt-4 space-y-2">
          {myPayments.map((p) => (
            <div
              key={p.receipt_no}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-outline-variant bg-surface-container-low px-3 py-2 text-xs"
            >
              <div>
                <span className="font-mono font-semibold text-tertiary">{p.receipt_no}</span>
                <span className="ml-2 text-on-surface-variant">
                  {p.paid_on} · {p.mode}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono font-bold text-on-surface tabular-nums">
                  {formatINR(p.amount_inr)}
                </span>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded bg-surface-container-high px-2 py-1 text-[11px] font-semibold text-on-surface hover:opacity-90"
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  Receipt
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Leave Application & History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-md border border-outline-variant bg-surface-container p-5">
          <h2 className="text-base font-semibold text-on-surface">Apply for Leave</h2>
          <form onSubmit={handleLeaveSubmit} className="mt-3 space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-on-surface">Leave Type</label>
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value)}
                className="mt-1 w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface"
              >
                <option value="Medical">Medical</option>
                <option value="Personal">Personal</option>
                <option value="Event">Event</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-on-surface">From</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="mt-1 w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface"
                />
              </div>
              <div>
                <label className="block font-semibold text-on-surface">To</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="mt-1 w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface"
                />
              </div>
            </div>
            {leaveType === "Medical" && days > settings.medicalCertDays && (
              <p className="rounded border border-warning bg-warning-container/20 px-3 py-2 text-warning">
                BR-06: Medical leave longer than {settings.medicalCertDays} days requires a medical certificate.
              </p>
            )}
            <div>
              <label className="block font-semibold text-on-surface">Reason</label>
              <textarea
                rows={2}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-1 w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface"
              />
            </div>
            {feedback && (
              <p className={feedback.ok ? "text-success" : "text-error"}>{feedback.msg}</p>
            )}
            <button
              type="submit"
              className="rounded-md bg-primary-container px-4 py-2 font-semibold text-on-primary-container hover:opacity-90"
            >
              Submit Leave ({days} {days === 1 ? "day" : "days"})
            </button>
          </form>
        </section>

        <section className="rounded-md border border-outline-variant bg-surface-container p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-on-surface">My Leave Records</h2>
            <div className="mt-3 space-y-2">
              {myLeaves.map((l) => (
                <div
                  key={l.leave_id}
                  className="flex items-center justify-between rounded border border-outline-variant bg-surface-container-low p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-on-surface">
                      {l.leave_type} ({l.days}d)
                    </p>
                    <p className="font-mono text-on-surface-variant">
                      {l.from_date} → {l.to_date}
                    </p>
                  </div>
                  <StatusBadge
                    variant={
                      l.status === "Approved"
                        ? "success"
                        : l.status === "Rejected"
                          ? "error"
                          : "warning"
                    }
                    label={l.status}
                  />
                </div>
              ))}
            </div>
          </div>

          {myAchievements.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5">
                <Award className="h-4 w-4 text-primary" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-on-surface">Achievements</h3>
              </div>
              <div className="mt-2 space-y-2">
                {myAchievements.map((a) => (
                  <div
                    key={a.achievement_id}
                    className="rounded bg-surface-container-low p-2.5 text-xs"
                  >
                    <p className="font-semibold text-on-surface">{a.achievement}</p>
                    <p className="text-on-surface-variant">
                      Rank {a.rank_position} · {a.achieved_on}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
