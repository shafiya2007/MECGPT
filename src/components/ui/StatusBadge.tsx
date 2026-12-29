import { AlertTriangle, CheckCircle2, Clock, XCircle } from "lucide-react";

interface StatusBadgeProps {
  variant: "success" | "warning" | "error" | "info" | "neutral";
  label: string;
}

export function StatusBadge({ variant, label }: StatusBadgeProps) {
  const styles: Record<StatusBadgeProps["variant"], string> = {
    success: "bg-success-container text-on-success-container",
    warning: "bg-warning-container text-on-warning-container",
    error: "bg-error-container text-on-error-container",
    info: "bg-tertiary-container text-on-tertiary-container",
    neutral: "bg-surface-container-high text-on-surface-variant",
  };

  const Icon =
    variant === "success"
      ? CheckCircle2
      : variant === "warning"
        ? AlertTriangle
        : variant === "error"
          ? XCircle
          : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${styles[variant]}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
