import { FileText, X } from "lucide-react";
import type { ChatSource } from "@/types/domain";

interface SourceViewerDrawerProps {
  source: ChatSource | null;
  onClose: () => void;
}

export function SourceViewerDrawer({ source, onClose }: SourceViewerDrawerProps) {
  if (!source) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={source.title}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-outline-variant bg-surface-container-low">
        <div className="flex items-center justify-between border-b border-outline-variant px-5 py-4">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="h-4 w-4 shrink-0 text-tertiary" aria-hidden="true" />
            <h2 className="truncate text-sm font-semibold text-on-surface">{source.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close source viewer"
            className="rounded-md p-1 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3 rounded-md border border-outline-variant bg-surface-container p-3 text-xs">
            <div>
              <span className="text-on-surface-variant">Source ID</span>
              <p className="mt-0.5 font-mono font-semibold text-on-surface">{source.id}</p>
            </div>
            <div>
              <span className="text-on-surface-variant">Updated</span>
              <p className="mt-0.5 font-mono font-semibold text-on-surface">{source.updated_at}</p>
            </div>
            <div>
              <span className="text-on-surface-variant">Type</span>
              <p className="mt-0.5 capitalize font-medium text-tertiary">{source.type}</p>
            </div>
            <div>
              <span className="text-on-surface-variant">Data Status</span>
              <p className="mt-0.5 font-semibold text-warning">DEMO (verified pack)</p>
            </div>
          </div>

          <div className="rounded-md border border-outline-variant bg-surface-container p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              Retrieved Context
            </h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-on-surface">
              {source.snippet ??
                "This citation references a verified structured record retrieved under your role-based Row Level Security permissions."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
