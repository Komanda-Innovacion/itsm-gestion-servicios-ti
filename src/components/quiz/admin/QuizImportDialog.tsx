import React, { useCallback, useRef, useState } from "react";
import {
  Upload,
  FileText,
  X,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Loader2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { parseQuizFile, SUPPORTED_FORMATS } from "@/services/quizImportService";
import type { QuizQuestionInput } from "@/types/quiz";

interface QuizImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImport: (questions: QuizQuestionInput[]) => void;
}

const KAHOOT_COLORS = [
  { bg: "bg-[#e21b3c]", text: "text-[#e21b3c]" },
  { bg: "bg-[#1368ce]", text: "text-[#1368ce]" },
  { bg: "bg-[#d89e00]", text: "text-[#d89e00]" },
  { bg: "bg-[#26890c]", text: "text-[#26890c]" },
];

export const QuizImportDialog: React.FC<QuizImportDialogProps> = ({
  open,
  onOpenChange,
  onImport,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [result, setResult] = useState<{ questions: QuizQuestionInput[]; errors: string[] } | null>(
    null,
  );
  const [selectedIndexes, setSelectedIndexes] = useState<Set<number>>(new Set());
  const [expandedQuestions, setExpandedQuestions] = useState<Set<number>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isDragging = useRef(false);

  const handleFile = useCallback(async (f: File) => {
    setFile(f);
    setParsing(true);
    setResult(null);
    setSelectedIndexes(new Set());
    setExpandedQuestions(new Set());

    const importResult = await parseQuizFile(f);
    setResult(importResult);
    setSelectedIndexes(new Set(importResult.questions.map((_, i) => i)));
    setParsing(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      isDragging.current = false;
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile) void handleFile(droppedFile);
    },
    [handleFile],
  );

  const handleReset = () => {
    setFile(null);
    setResult(null);
    setSelectedIndexes(new Set());
    setExpandedQuestions(new Set());
  };

  const toggleQuestion = (idx: number) => {
    setSelectedIndexes((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const toggleExpand = (idx: number) => {
    setExpandedQuestions((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleImport = () => {
    if (!result) return;
    const toImport = result.questions.filter((_, i) => selectedIndexes.has(i));
    onImport(toImport);
    handleReset();
    onOpenChange(false);
  };

  const handleClose = (val: boolean) => {
    if (!val) handleReset();
    onOpenChange(val);
  };

  const selectedCount = selectedIndexes.size;
  const importedCount = result?.questions.length ?? 0;
  const errorCount = result?.errors.length ?? 0;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e21b3c] text-white shadow-sm">
              <Upload className="h-5 w-5" />
            </span>
            Importar preguntas
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4 flex-1 overflow-hidden">
          {!result && (
            <>
              <div
                className={cn(
                  "relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition-colors cursor-pointer",
                  "border-muted-foreground/30 hover:border-[#e21b3c]/50 hover:bg-[#e21b3c]/5",
                  "focus-within:border-[#e21b3c] focus-within:bg-[#e21b3c]/5",
                )}
                onDragOver={(e) => {
                  e.preventDefault();
                  isDragging.current = true;
                }}
                onDragLeave={() => {
                  isDragging.current = false;
                }}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.xlsx,.xls,.docx,.md,.txt,.doc"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFile(f);
                    e.target.value = "";
                  }}
                />
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#e21b3c]/10">
                  <Upload className="h-8 w-8 text-[#e21b3c]" />
                </div>
                <p className="font-semibold text-muted-foreground">
                  Arrastra un archivo o haz clic para seleccionar
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  CSV · Excel · Word · Markdown · TXT
                </p>
              </div>

              <div className="rounded-xl border bg-muted/30 p-4">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Formatos soportados
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {SUPPORTED_FORMATS.map((fmt) => (
                    <div key={fmt.ext} className="flex items-start gap-2">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#1368ce]/10 text-[10px] font-extrabold text-[#1368ce]">
                        {fmt.ext.slice(0, 3).toUpperCase()}
                      </span>
                      <div>
                        <p className="text-xs font-semibold">{fmt.label}</p>
                        <p className="text-[10px] text-muted-foreground">{fmt.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {parsing && (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Loader2 className="h-10 w-10 animate-spin text-[#e21b3c]" />
              <p className="mt-3 font-semibold text-muted-foreground">Procesando archivo…</p>
              <p className="text-xs text-muted-foreground">Extrayendo preguntas de {file?.name}</p>
            </div>
          )}

          {result && !parsing && (
            <div className="flex flex-col flex-1 overflow-hidden gap-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-[#1368ce]" />
                  <span className="font-semibold text-sm">{file?.name}</span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-bold",
                      selectedCount === importedCount
                        ? "bg-emerald-500/15 text-emerald-700"
                        : "bg-[#d89e00]/15 text-[#d89e00]",
                    )}
                  >
                    {selectedCount}/{importedCount} seleccionadas
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleReset}
                  className="text-muted-foreground"
                >
                  Cambiar archivo
                </Button>
              </div>

              {errorCount > 0 && (
                <div className="rounded-xl border border-[#e21b3c]/30 bg-[#e21b3c]/5 p-3">
                  <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#e21b3c]">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {errorCount} problema{errorCount === 1 ? "" : "s"} encontrado
                    {errorCount === 1 ? "" : "s"}
                  </p>
                  {result.errors.slice(0, 5).map((err, i) => (
                    <p key={i} className="text-xs text-muted-foreground">
                      • {err}
                    </p>
                  ))}
                  {errorCount > 5 && (
                    <p className="mt-1 text-xs text-muted-foreground">…y {errorCount - 5} más</p>
                  )}
                </div>
              )}

              <ScrollArea className="flex-1 rounded-xl border">
                <div className="p-3 space-y-2">
                  {result.questions.map((q, idx) => {
                    const isSelected = selectedIndexes.has(idx);
                    const isExpanded = expandedQuestions.has(idx);
                    const palette = KAHOOT_COLORS[idx % KAHOOT_COLORS.length];
                    return (
                      <div
                        key={idx}
                        className={cn(
                          "rounded-xl border transition-colors",
                          isSelected
                            ? "border-[#1368ce]/40 bg-[#1368ce]/5"
                            : "border-border bg-card opacity-60",
                        )}
                      >
                        <div className="flex items-center gap-2 p-3">
                          <button
                            onClick={() => toggleQuestion(idx)}
                            className={cn(
                              "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold text-white transition-transform hover:scale-110",
                              isSelected ? palette.bg : "bg-muted",
                            )}
                          >
                            {isSelected ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                          </button>
                          <button
                            onClick={() => toggleExpand(idx)}
                            className="flex-1 truncate text-left text-sm font-semibold"
                          >
                            {q.question_text}
                          </button>
                          <span className={cn("shrink-0 text-xs font-medium", palette.text)}>
                            {q.options.length} opc.
                          </span>
                          <button
                            onClick={() => toggleExpand(idx)}
                            className="shrink-0 text-muted-foreground hover:text-foreground"
                          >
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                        {isExpanded && (
                          <div className="border-t px-3 py-2 space-y-1.5">
                            {q.options.map((opt, oi) => (
                              <div key={oi} className="flex items-center gap-2 text-xs">
                                <span
                                  className={cn(
                                    "h-4 w-4 rounded-full border-2 border-current",
                                    opt.is_correct
                                      ? "bg-emerald-500 border-emerald-500"
                                      : "border-muted-foreground/40",
                                  )}
                                />
                                <span
                                  className={cn(opt.is_correct && "font-bold text-emerald-700")}
                                >
                                  {opt.option_text || (
                                    <span className="italic text-muted-foreground">(vacía)</span>
                                  )}
                                </span>
                                {opt.is_correct && (
                                  <span className="ml-auto text-[10px] font-bold text-emerald-600">
                                    ✓ correcta
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>

              {importedCount === 0 && (
                <p className="text-center text-sm text-muted-foreground py-4">
                  No se encontraron preguntas válidas en el archivo.
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          {result && !parsing && (
            <div className="flex items-center gap-2 mr-auto text-xs text-muted-foreground">
              {importedCount > 0 && (
                <span>
                  Se importarán <strong>{selectedCount}</strong> pregunta
                  {selectedCount === 1 ? "" : "s"}
                </span>
              )}
            </div>
          )}
          <Button variant="outline" onClick={() => handleClose(false)}>
            Cancelar
          </Button>
          <Button
            onClick={handleImport}
            disabled={!result || selectedCount === 0 || parsing}
            className="bg-gradient-to-r from-[#e21b3c] to-[#ff4d6d] font-bold shadow-md hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0"
          >
            Importar{" "}
            {selectedCount > 0 ? `${selectedCount} pregunta${selectedCount === 1 ? "" : "s"}` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
