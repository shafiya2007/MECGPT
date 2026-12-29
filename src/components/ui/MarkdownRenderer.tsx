import type { ReactNode } from "react";

function renderInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-on-surface">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic text-on-surface">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-surface-container-high px-1.5 py-0.5 font-mono text-[12px] text-tertiary"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function isTableSeparator(line: string): boolean {
  return /^\|?[\s:-]+\|[\s|:-]+\|?$/.test(line.trim());
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

interface MarkdownRendererProps {
  content: string;
  isTamil?: boolean;
}

export function MarkdownRenderer({ content, isTamil = false }: MarkdownRendererProps) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    // Empty line
    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1; // skip closing fence
      blocks.push(
        <div
          key={`code-${i}`}
          className="overflow-x-auto rounded-md border border-outline-variant bg-surface-container-lowest p-3"
        >
          {lang && (
            <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wide text-on-surface-variant">
              {lang}
            </div>
          )}
          <pre className="font-mono text-xs leading-relaxed text-on-surface">
            <code>{codeLines.join("\n")}</code>
          </pre>
        </div>,
      );
      continue;
    }

    // Markdown table
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim() !== "") {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <div
          key={`tbl-${i}`}
          className="overflow-x-auto rounded-md border border-outline-variant bg-surface-container-low"
        >
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-surface-container-high text-on-surface">
              <tr>
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    className="border-b border-outline-variant px-3 py-2 font-semibold whitespace-nowrap"
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60">
              {rows.map((row, ri) => (
                <tr key={ri} className="hover:bg-surface-container/60">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-3 py-2 text-on-surface align-top">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const cls =
        level === 1
          ? "text-base font-bold text-on-surface pt-1"
          : level === 2
            ? "text-[15px] font-semibold text-primary pt-1"
            : "text-sm font-semibold text-on-surface pt-0.5";
      blocks.push(
        <h3 key={`h-${i}`} className={cls}>
          {renderInline(text)}
        </h3>,
      );
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="border-outline-variant/70 my-1" />);
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`q-${i}`}
          className="border-l-2 border-primary bg-primary-container/10 px-3 py-2 text-xs text-on-surface-variant rounded-r"
        >
          {quoteLines.map((ql, qi) => (
            <p key={qi} className={qi > 0 ? "mt-1" : ""}>
              {renderInline(ql)}
            </p>
          ))}
        </blockquote>,
      );
      continue;
    }

    // Unordered list (-, *, •)
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="list-disc space-y-1.5 pl-5 text-on-surface">
          {items.map((it, ii) => (
            <li key={ii} className="leading-relaxed">
              {renderInline(it)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list (1., 2., ...)
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="list-decimal space-y-1.5 pl-5 text-on-surface">
          {items.map((it, ii) => (
            <li key={ii} className="leading-relaxed">
              {renderInline(it)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    // Regular paragraph (merge consecutive plain lines cleanly)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#{1,3}\s|[-*•]\s|\d+[.)]\s|>|```|(-{3,}|\*{3,})$)/.test(lines[i].trim()) &&
      !(lines[i].trim().includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push(
      <p key={`p-${i}`} className="leading-relaxed text-on-surface">
        {paraLines.map((pl, pi) => (
          <span key={pi}>
            {pi > 0 && <br />}
            {renderInline(pl)}
          </span>
        ))}
      </p>,
    );
  }

  return (
    <div
      className={`space-y-2.5 text-sm break-words ${
        isTamil ? "font-tamil leading-[1.75]" : "leading-relaxed"
      }`}
    >
      {blocks}
    </div>
  );
}
