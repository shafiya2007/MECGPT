import { useState } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  Edit3,
  Eye,
  FileDown,
} from "lucide-react";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import { RichTextEditor } from "@/components/ui/RichTextEditor";

type TextAlign = "left" | "center" | "justify";

interface EditableAnswerViewProps {
  content: string;
  isTamil?: boolean;
  onContentChange?: (next: string) => void;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Converts clean Markdown answer into print/Word-compatible HTML for .doc export */
function markdownToExportHtml(md: string): string {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inList: "ul" | "ol" | null = null;

  const closeList = () => {
    if (inList) {
      out.push(`</${inList}>`);
      inList = null;
    }
  };

  const inline = (t: string) =>
    escapeHtml(t)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      closeList();
      continue;
    }
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      closeList();
      out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
      continue;
    }
    if (/^[-*•]\s+/.test(line)) {
      if (inList !== "ul") {
        closeList();
        out.push("<ul>");
        inList = "ul";
      }
      out.push(`<li>${inline(line.replace(/^[-*•]\s+/, ""))}</li>`);
      continue;
    }
    if (/^\d+[.)]\s+/.test(line)) {
      if (inList !== "ol") {
        closeList();
        out.push("<ol>");
        inList = "ol";
      }
      out.push(`<li>${inline(line.replace(/^\d+[.)]\s+/, ""))}</li>`);
      continue;
    }
    if (line.startsWith(">")) {
      closeList();
      out.push(`<blockquote>${inline(line.replace(/^>\s?/, ""))}</blockquote>`);
      continue;
    }
    closeList();
    out.push(`<p>${inline(line)}</p>`);
  }
  closeList();
  return out.join("\n");
}

export function EditableAnswerView({
  content,
  isTamil = false,
  onContentChange,
}: EditableAnswerViewProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(content);
  const [align, setAlign] = useState<TextAlign>("left");

  const handleToggleEdit = () => {
    if (editing) {
      onContentChange?.(draft);
      setEditing(false);
    } else {
      setDraft(content);
      setEditing(true);
    }
  };

  const handleExportDoc = () => {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>CampusGPT Answer</title>
<style>
  body { font-family: "Plus Jakarta Sans", Arial, sans-serif; color: #1c192c; line-height: 1.6; max-width: 780px; margin: 28px auto; text-align: ${align}; }
  h1, h2, h3 { color: #630ed4; margin-top: 16px; }
  ul, ol { padding-left: 22px; }
  blockquote { border-left: 3px solid #7c3aed; padding: 6px 12px; background: #f7f1ff; }
  code { background: #f1ebff; padding: 1px 4px; border-radius: 3px; font-family: monospace; }
</style></head><body>${markdownToExportHtml(editing ? draft : content)}</body></html>`;

    const blob = new Blob([html], { type: "application/msword;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "campusgpt-answer.doc";
    a.click();
    URL.revokeObjectURL(url);
  };

  const alignClass =
    align === "center" ? "text-center" : align === "justify" ? "text-justify" : "text-left";

  return (
    <div className="space-y-2">
      {/* Compact CKEditor-style Answer Formatting Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-outline-variant/60 bg-surface-container-low px-2.5 py-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleToggleEdit}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
              editing
                ? "bg-primary-container text-on-primary-container"
                : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
            }`}
          >
            {editing ? <Eye className="h-3 w-3" /> : <Edit3 className="h-3 w-3" />}
            <span>{editing ? "Preview Formatted" : "Edit in CK Editor"}</span>
          </button>

          <span className="mx-1 h-3.5 w-px bg-outline-variant/70" aria-hidden="true" />

          {(
            [
              { id: "left" as const, icon: AlignLeft, label: "Align left" },
              { id: "center" as const, icon: AlignCenter, label: "Align center" },
              { id: "justify" as const, icon: AlignJustify, label: "Justify text" },
            ] as const
          ).map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.id}
                type="button"
                aria-label={btn.label}
                title={btn.label}
                onClick={() => setAlign(btn.id)}
                className={`rounded p-1 transition-colors ${
                  align === btn.id
                    ? "bg-primary-container/20 text-primary"
                    : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleExportDoc}
          title="Download formatted answer as Word document (.doc)"
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
        >
          <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Export .DOC</span>
        </button>
      </div>

      {/* Rendered or Editable Body */}
      {editing ? (
        <RichTextEditor
          rows={8}
          value={draft}
          onChange={(val) => {
            setDraft(val);
            onContentChange?.(val);
          }}
          ariaLabel="Edit AI answer in rich text editor"
        />
      ) : (
        <div className={alignClass}>
          <MarkdownRenderer content={draft !== content ? draft : content} isTamil={isTamil} />
        </div>
      )}
    </div>
  );
}
