import { useRef } from "react";
import {
  Bold,
  Code,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Quote,
  RemoveFormatting,
  Table,
} from "lucide-react";

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  compact?: boolean;
  onSubmitShortcut?: () => void;
  rightSlot?: React.ReactNode;
  ariaLabel?: string;
}

/**
 * Lightweight CKEditor-style rich-text formatting toolbar backed by clean Markdown.
 * Works offline, respects strict CSP (script-src 'self'), supports EN/TA, dark/light themes,
 * and ensures consistent aligned output in CampusGPT.
 */
export function RichTextEditor({
  value,
  onChange,
  placeholder = "Type your formatted text...",
  rows = 3,
  compact = false,
  onSubmitShortcut,
  rightSlot,
  ariaLabel = "Rich text editor",
}: RichTextEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const applyWrap = (before: string, after: string, fallback: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end) || fallback;
    const next = value.slice(0, start) + before + selected + after + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const applyLinePrefix = (prefix: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const lineEndIdx = value.indexOf("\n", end);
    const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
    const block = value.slice(lineStart, lineEnd);
    const transformed = block
      .split("\n")
      .map((line, i) => (prefix === "1. " ? `${i + 1}. ${line}` : `${prefix}${line}`))
      .join("\n");
    const next = value.slice(0, lineStart) + transformed + value.slice(lineEnd);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(lineStart, lineStart + transformed.length);
    });
  };

  const insertTable = () => {
    const snippet = "\n| Topic | Details |\n| --- | --- |\n| Item 1 | Value |\n";
    const el = textareaRef.current;
    const pos = el ? el.selectionStart : value.length;
    const next = value.slice(0, pos) + snippet + value.slice(pos);
    onChange(next);
    requestAnimationFrame(() => el?.focus());
  };

  const clearFormatting = () => {
    const stripped = value
      .replace(/(\*\*|\*|`|~~)/g, "")
      .replace(/^#{1,3}\s+/gm, "")
      .replace(/^>\s?/gm, "");
    onChange(stripped);
  };

  const wordCount = value.trim() ? value.trim().split(/\s+/).length : 0;

  const tools = [
    { label: "Bold", icon: Bold, onClick: () => applyWrap("**", "**", "bold text") },
    { label: "Italic", icon: Italic, onClick: () => applyWrap("*", "*", "italic text") },
    { label: "Heading", icon: Heading2, onClick: () => applyLinePrefix("## ") },
    { label: "Bullet list", icon: List, onClick: () => applyLinePrefix("- ") },
    { label: "Numbered list", icon: ListOrdered, onClick: () => applyLinePrefix("1. ") },
    { label: "Quote", icon: Quote, onClick: () => applyLinePrefix("> ") },
    { label: "Inline code", icon: Code, onClick: () => applyWrap("`", "`", "code") },
    { label: "Insert table", icon: Table, onClick: insertTable },
    { label: "Clear formatting", icon: RemoveFormatting, onClick: clearFormatting },
  ];

  return (
    <div className="w-full rounded-lg border border-outline-variant bg-surface-container focus-within:border-primary transition-colors overflow-hidden">
      {/* CKEditor-style Toolbar */}
      <div
        role="toolbar"
        aria-label="Formatting toolbar"
        className="flex flex-wrap items-center justify-between gap-1 border-b border-outline-variant bg-surface-container-low px-2 py-1.5"
      >
        <div className="flex flex-wrap items-center gap-0.5">
          {tools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.label}
                type="button"
                title={tool.label}
                aria-label={tool.label}
                onClick={tool.onClick}
                className="rounded p-1.5 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors"
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <span className="hidden sm:inline font-mono text-[10px] text-on-surface-variant px-1.5">
          {wordCount} words · {value.length} chars
        </span>
      </div>

      {/* Editor Canvas */}
      <div className="flex items-end gap-2 px-3 py-2">
        <textarea
          ref={textareaRef}
          rows={compact ? 2 : rows}
          value={value}
          aria-label={ariaLabel}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (onSubmitShortcut && e.key === "Enter" && !e.shiftKey && compact) {
              e.preventDefault();
              onSubmitShortcut();
            }
          }}
          placeholder={placeholder}
          className="flex-1 resize-y bg-transparent text-sm leading-relaxed text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none min-h-[42px]"
        />
        {rightSlot}
      </div>
    </div>
  );
}
