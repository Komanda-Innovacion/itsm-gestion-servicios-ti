import { useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bold, Code, Eye, Heading, Italic, Link as LinkIcon, List, PenLine } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { TICKET_TEXTAREA } from "./ticketModalStyles";

interface MarkdownEditorProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Acciones visibles en la barra; por defecto muestra todas. */
  actions?: FormatAction[];
}

export type FormatAction = "bold" | "italic" | "heading" | "list" | "code" | "link";

const TOOLBAR_ACTIONS: {
  action: FormatAction;
  label: string;
  icon: typeof Bold;
}[] = [
  { action: "bold", label: "Negrita", icon: Bold },
  { action: "italic", label: "Cursiva", icon: Italic },
  { action: "heading", label: "Encabezado", icon: Heading },
  { action: "list", label: "Lista", icon: List },
  { action: "code", label: "Bloque de código", icon: Code },
  { action: "link", label: "Enlace", icon: LinkIcon },
];

/**
 * Editor Markdown ligero: barra de formato con inserción sobre la selección
 * actual y alternancia entre escritura y vista previa renderizada.
 */
export function MarkdownEditor({
  id,
  value,
  onChange,
  placeholder,
  actions,
}: MarkdownEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [mode, setMode] = useState<"write" | "preview">("write");
  const visibleActions = actions
    ? TOOLBAR_ACTIONS.filter(({ action }) => actions.includes(action))
    : TOOLBAR_ACTIONS;

  const applyFormat = (action: FormatAction) => {
    const el = textareaRef.current;
    if (!el) return;

    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end);

    let nextValue = value;
    let nextStart = start;
    let nextEnd = end;

    if (action === "bold") {
      const text = selected || "texto";
      nextValue = `${value.slice(0, start)}**${text}**${value.slice(end)}`;
      nextStart = start + 2;
      nextEnd = nextStart + text.length;
    } else if (action === "italic") {
      const text = selected || "texto";
      nextValue = `${value.slice(0, start)}*${text}*${value.slice(end)}`;
      nextStart = start + 1;
      nextEnd = nextStart + text.length;
    } else if (action === "heading" || action === "list") {
      const prefix = action === "heading" ? "## " : "- ";
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      const lineBreak = value.indexOf("\n", lineStart);
      const line = value.slice(lineStart, lineBreak === -1 ? value.length : lineBreak);
      if (line.startsWith(prefix)) {
        nextValue = value.slice(0, lineStart) + value.slice(lineStart + prefix.length);
        nextStart = Math.max(lineStart, start - prefix.length);
        nextEnd = Math.max(lineStart, end - prefix.length);
      } else {
        nextValue = value.slice(0, lineStart) + prefix + value.slice(lineStart);
        nextStart = start + prefix.length;
        nextEnd = end + prefix.length;
      }
    } else if (action === "code") {
      const block = "```\n" + (selected || "código") + "\n```";
      nextValue = `${value.slice(0, start)}${block}${value.slice(end)}`;
      nextStart = start + 4;
      nextEnd = nextStart + (selected || "código").length;
    } else if (action === "link") {
      const text = selected || "texto";
      const rendered = `[${text}](url)`;
      nextValue = `${value.slice(0, start)}${rendered}${value.slice(end)}`;
      nextStart = start + text.length + 3;
      nextEnd = nextStart + 3;
    }

    onChange(nextValue);
    requestAnimationFrame(() => {
      const current = textareaRef.current;
      if (!current) return;
      current.focus();
      current.setSelectionRange(nextStart, nextEnd);
    });
  };

  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0B0E14] focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20">
      <div className="flex items-center justify-between gap-2 rounded-t-xl border-b border-white/[0.08] bg-white/[0.03] px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto">
          {visibleActions.map(({ action, label, icon: Icon }) => (
            <button
              key={action}
              type="button"
              title={label}
              aria-label={label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyFormat(action)}
              disabled={mode === "preview"}
              className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-slate-100 disabled:pointer-events-none disabled:opacity-40"
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div
          role="tablist"
          aria-label="Modo del editor"
          className="inline-flex h-7 shrink-0 items-center rounded-md border border-white/[0.08] bg-white/[0.03] p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "write"}
            onClick={() => setMode("write")}
            className={cn(
              "inline-flex h-6 items-center gap-1 whitespace-nowrap rounded px-2 text-[11px] font-medium transition-colors",
              mode === "write"
                ? "bg-white/[0.08] text-slate-50"
                : "text-slate-400 hover:text-slate-200",
            )}
          >
            <PenLine className="h-3 w-3" aria-hidden="true" />
            Escribir
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "preview"}
            onClick={() => setMode("preview")}
            className={cn(
              "inline-flex h-6 items-center gap-1 whitespace-nowrap rounded px-2 text-[11px] font-medium transition-colors",
              mode === "preview"
                ? "bg-white/[0.08] text-slate-50"
                : "text-slate-400 hover:text-slate-200",
            )}
          >
            <Eye className="h-3 w-3" aria-hidden="true" />
            Vista previa
          </button>
        </div>
      </div>

      {mode === "write" ? (
        <Textarea
          ref={textareaRef}
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={6}
          className={cn(
            TICKET_TEXTAREA,
            "min-h-[140px] resize-y rounded-t-none border-0 border-t-0 bg-transparent focus:ring-0 focus-visible:ring-0",
          )}
        />
      ) : (
        <div className="min-h-[140px] px-3 py-2 text-sm text-slate-200">
          {value.trim() ? (
            <div className="prose prose-sm prose-invert max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{value}</ReactMarkdown>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Sin contenido para previsualizar.</p>
          )}
        </div>
      )}
    </div>
  );
}
