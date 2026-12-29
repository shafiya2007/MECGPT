import { AlertTriangle, CheckCircle2 } from "lucide-react";

interface AttendanceRingProps {
  subjectCode: string;
  subjectName: string;
  attended: number;
  conducted: number;
  percentage: number;
  threshold?: number;
}

export function AttendanceRing({
  subjectCode,
  subjectName,
  attended,
  conducted,
  percentage,
  threshold = 75,
}: AttendanceRingProps) {
  const isShortage = percentage < threshold;
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percentage));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex items-center gap-4 rounded-md border border-outline-variant bg-surface-container p-4 transition-colors hover:border-primary">
      <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
        <svg className="h-16 w-16 -rotate-90" viewBox="0 0 68 68" aria-hidden="true">
          <circle
            cx="34"
            cy="34"
            r={radius}
            fill="none"
            stroke="var(--color-surface-container-highest)"
            strokeWidth="6"
          />
          <circle
            cx="34"
            cy="34"
            r={radius}
            fill="none"
            stroke={isShortage ? "var(--color-warning)" : "var(--color-success)"}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
          />
        </svg>
        <span className="absolute font-mono text-xs font-semibold text-on-surface tabular-nums">
          {percentage.toFixed(1)}%
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-semibold text-tertiary">{subjectCode}</span>
          {isShortage ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-warning-container px-2 py-0.5 text-[11px] font-semibold text-on-warning-container">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              Shortage
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-success-container px-2 py-0.5 text-[11px] font-semibold text-on-success-container">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              On Track
            </span>
          )}
        </div>
        <p className="mt-1 truncate text-sm font-medium text-on-surface">{subjectName}</p>
        <p className="font-mono text-xs text-on-surface-variant tabular-nums">
          {attended} / {conducted} classes
        </p>
      </div>
    </div>
  );
}
