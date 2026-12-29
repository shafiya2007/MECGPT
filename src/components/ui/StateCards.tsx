import { AlertTriangle, Inbox, Lock, RefreshCw } from "lucide-react";

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-outline-variant bg-surface-container-low p-8 text-center">
      <Inbox className="h-8 w-8 text-on-surface-variant" aria-hidden="true" />
      <h3 className="mt-3 text-sm font-semibold text-on-surface">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-on-surface-variant">{description}</p>
    </div>
  );
}

export function NotFoundCard({ message, contact }: { message: string; contact?: string }) {
  return (
    <div className="rounded-md border border-warning bg-warning-container/20 p-4">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
        <div className="space-y-1 text-sm">
          <p className="font-semibold text-on-surface">Not found in college records</p>
          <p className="text-xs text-on-surface-variant">{message}</p>
          {contact && (
            <p className="text-xs font-medium text-warning">Suggested contact: {contact}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export function PermissionLock({
  title = "Access Restricted",
  message,
}: {
  title?: string;
  message: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-md border border-error bg-error-container/20 p-4">
      <Lock className="mt-0.5 h-5 w-5 shrink-0 text-error" aria-hidden="true" />
      <div>
        <h3 className="text-sm font-semibold text-on-surface">{title}</h3>
        <p className="mt-1 text-xs text-on-surface-variant">{message}</p>
      </div>
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-error bg-error-container/20 px-4 py-3">
      <span className="text-xs font-medium text-error">{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1 rounded-md bg-surface-container-high px-3 py-1.5 text-xs font-semibold text-on-surface hover:opacity-90"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  );
}
