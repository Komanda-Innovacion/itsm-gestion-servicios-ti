import React, { useState } from "react";
import { Plus, Trash2, GripVertical, ImagePlus, Loader2, X, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { QuizOptionButton } from "@/components/quiz/QuizOptionButton";
import { QuizImportDialog } from "@/components/quiz/admin/QuizImportDialog";
import { cn } from "@/lib/utils";
import { quizService, validateQuizImage } from "@/services/quizService";
import type { QuizQuestionInput, QuizQuestionType } from "@/types/quiz";

interface QuizQuestionsEditorProps {
  questions: QuizQuestionInput[];
  onChange: (questions: QuizQuestionInput[]) => void;
  gameType: "trivia" | "encuesta";
}

function createTrueFalseOptions(correctIndex: number) {
  return [
    { option_text: "Verdadero", is_correct: correctIndex === 0, order_index: 0 },
    { option_text: "Falso", is_correct: correctIndex === 1, order_index: 1 },
  ];
}

export const QuizQuestionsEditor: React.FC<QuizQuestionsEditorProps> = ({
  questions,
  onChange,
  gameType,
}) => {
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const handleImport = (imported: QuizQuestionInput[]) => {
    const startIndex = questions.length;
    const withIndex = imported.map((q, i) => ({ ...q, order_index: startIndex + i }));
    onChange([...questions, ...withIndex]);
    toast.success(
      `${imported.length} pregunta${imported.length === 1 ? "" : "s"} importada${imported.length === 1 ? "" : "s"}`,
    );
  };

  const addQuestion = (type: QuizQuestionType = "multiple_choice") => {
    if (type === "true_false") {
      onChange([
        ...questions,
        {
          question_text: "",
          question_type: type,
          image_url: null,
          order_index: questions.length,
          points: 1000,
          time_limit: null,
          options: createTrueFalseOptions(0),
        },
      ]);
    } else {
      onChange([
        ...questions,
        {
          question_text: "",
          question_type: type,
          image_url: null,
          order_index: questions.length,
          points: 1000,
          time_limit: null,
          options: [
            { option_text: "", is_correct: true, order_index: 0 },
            { option_text: "", is_correct: false, order_index: 1 },
          ],
        },
      ]);
    }
  };

  const handleImageSelect = async (index: number, file: File | undefined) => {
    if (!file) return;
    const validationError = validateQuizImage(file);
    if (validationError) {
      toast.error(validationError);
      return;
    }
    setUploadingIndex(index);
    try {
      const url = await quizService.uploadQuestionImage(file);
      updateQuestion(index, { image_url: url });
    } catch (uploadError) {
      toast.error(
        uploadError instanceof Error ? uploadError.message : "No se pudo subir la imagen.",
      );
    } finally {
      setUploadingIndex(null);
    }
  };

  const updateQuestion = (index: number, patch: Partial<QuizQuestionInput>) => {
    const next = [...questions];
    next[index] = { ...next[index], ...patch };
    onChange(next);
  };

  const removeQuestion = (index: number) => {
    onChange(questions.filter((_, i) => i !== index));
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;
    const next = [...questions];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  return (
    <div className="overflow-hidden rounded-2xl border shadow-sm">
      <div className="bg-gradient-to-r from-[#e21b3c] to-[#ff4d6d] px-6 py-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-white">Preguntas ({questions.length})</h2>
            <p className="text-xs text-white/70">
              {questions.length === 0
                ? "Agrega tu primera pregunta para empezar."
                : "Edita, reordena o elimina preguntas existentes."}
            </p>
          </div>
          <div className="flex gap-2 pt-2 sm:pt-0">
            <Button
              type="button"
              size="sm"
              className="bg-white/20 font-bold text-white shadow-sm backdrop-blur-sm hover:bg-white/30"
              onClick={() => addQuestion("multiple_choice")}
            >
              <Plus className="mr-1 h-4 w-4" /> Opción múltiple
            </Button>
            <Button
              type="button"
              size="sm"
              className="bg-white/20 font-bold text-white shadow-sm backdrop-blur-sm hover:bg-white/30"
              onClick={() => addQuestion("true_false")}
            >
              <Plus className="mr-1 h-4 w-4" /> V/F
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="font-bold"
              onClick={() => setImportOpen(true)}
            >
              <Upload className="mr-1 h-4 w-4" /> Importar
            </Button>
          </div>
        </div>
      </div>
      <CardContent className="bg-card space-y-6 px-6 py-5">
        {questions.length === 0 && (
          <div className="relative overflow-hidden rounded-xl border-2 border-dashed border-muted bg-muted/20 py-16 text-center">
            <div className="mb-3 flex justify-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e21b3c]/10">
                <Plus className="h-7 w-7 text-[#e21b3c]" />
              </div>
            </div>
            <p className="font-semibold text-muted-foreground">
              Agrega tu primera pregunta para empezar
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Usa los botones de arriba para añadir opción múltiple o verdadero/falso.
            </p>
          </div>
        )}

        {questions.map((question, qIndex) => (
          <div key={qIndex} className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <GripVertical className="h-5 w-5 shrink-0 text-muted-foreground" />
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold text-white shadow-sm",
                  qIndex % 4 === 0 && "bg-[#e21b3c]",
                  qIndex % 4 === 1 && "bg-[#1368ce]",
                  qIndex % 4 === 2 && "bg-[#d89e00]",
                  qIndex % 4 === 3 && "bg-[#26890c]",
                )}
                aria-hidden
              >
                {qIndex + 1}
              </span>
              <Select
                value={question.question_type}
                onValueChange={(value: QuizQuestionType) => {
                  updateQuestion(qIndex, {
                    question_type: value,
                    options:
                      value === "true_false"
                        ? createTrueFalseOptions(
                            question.options.findIndex((o) => o.is_correct) >= 0 ? 0 : 0,
                          )
                        : question.options.filter(
                            (o) => o.option_text !== "Verdadero" && o.option_text !== "Falso",
                          ),
                  });
                }}
              >
                <SelectTrigger className="w-44" aria-label={`Tipo de pregunta ${qIndex + 1}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="multiple_choice">Opción múltiple</SelectItem>
                  <SelectItem value="true_false">Verdadero/Falso</SelectItem>
                </SelectContent>
              </Select>
              <div className="ml-auto flex gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Subir pregunta"
                  disabled={qIndex === 0}
                  onClick={() => moveQuestion(qIndex, -1)}
                >
                  ↑
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Bajar pregunta"
                  disabled={qIndex === questions.length - 1}
                  onClick={() => moveQuestion(qIndex, 1)}
                >
                  ↓
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Eliminar pregunta"
                  onClick={() => removeQuestion(qIndex)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </div>

            <div className="space-y-3">
              <Textarea
                rows={2}
                placeholder="Escribe la pregunta…"
                value={question.question_text}
                onChange={(e) => updateQuestion(qIndex, { question_text: e.target.value })}
              />

              <div className="space-y-1.5">
                <Label>Imagen de la pregunta (opcional)</Label>
                {question.image_url ? (
                  <div className="relative inline-block">
                    <img
                      src={question.image_url}
                      alt={`Imagen de la pregunta ${qIndex + 1}`}
                      loading="lazy"
                      className="h-32 rounded-lg border object-contain"
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="destructive"
                      className="absolute -right-2 -top-2 h-6 w-6 rounded-full"
                      aria-label={`Quitar imagen de la pregunta ${qIndex + 1}`}
                      onClick={() => updateQuestion(qIndex, { image_url: null })}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <label
                    className={cn(
                      "flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed p-4 text-sm text-muted-foreground transition-colors hover:bg-muted/50",
                      uploadingIndex === qIndex && "pointer-events-none opacity-60",
                    )}
                  >
                    {uploadingIndex === qIndex ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Subiendo…
                      </>
                    ) : (
                      <>
                        <ImagePlus className="h-4 w-4" /> Clic para agregar imagen (JPG, PNG, WEBP o
                        GIF · máx. 5 MB)
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        void handleImageSelect(qIndex, e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Puntos</Label>
                  <Input
                    type="number"
                    min={100}
                    max={2000}
                    step={100}
                    value={question.points}
                    onChange={(e) =>
                      updateQuestion(qIndex, { points: Number(e.target.value) || 1000 })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Timer propio (segundos)</Label>
                  <Input
                    type="number"
                    min={5}
                    max={120}
                    placeholder={`Default del juego`}
                    value={question.time_limit ?? ""}
                    onChange={(e) =>
                      updateQuestion(qIndex, {
                        time_limit: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <Label>Opciones</Label>
                  {gameType === "trivia" && (
                    <span className="text-xs text-muted-foreground">
                      Marca el círculo de la respuesta correcta
                    </span>
                  )}
                </div>
                <div className="space-y-2">
                  {question.options.map((option, oIndex) => (
                    <div key={oIndex} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`correct-${qIndex}`}
                        checked={option.is_correct}
                        onChange={() =>
                          updateQuestion(qIndex, {
                            options: question.options.map((o, i) => ({
                              ...o,
                              is_correct: i === oIndex,
                            })),
                          })
                        }
                        aria-label={`Marcar opción ${oIndex + 1} como correcta`}
                        className="h-4 w-4 accent-emerald-600"
                      />
                      <Input
                        placeholder={`Opción ${oIndex + 1}`}
                        value={option.option_text}
                        onChange={(e) =>
                          updateQuestion(qIndex, {
                            options: question.options.map((o, i) =>
                              i === oIndex ? { ...o, option_text: e.target.value } : o,
                            ),
                          })
                        }
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Eliminar opción ${oIndex + 1}`}
                        disabled={
                          question.question_type === "true_false" || question.options.length <= 2
                        }
                        onClick={() =>
                          updateQuestion(qIndex, {
                            options: question.options
                              .filter((_, i) => i !== oIndex)
                              .map((o, i) => ({ ...o, order_index: i })),
                          })
                        }
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>
                  ))}

                  {question.question_type === "multiple_choice" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={question.options.length >= 4}
                      onClick={() =>
                        updateQuestion(qIndex, {
                          options: [
                            ...question.options,
                            {
                              option_text: "",
                              is_correct: false,
                              order_index: question.options.length,
                            },
                          ],
                        })
                      }
                    >
                      <Plus className="mr-1 h-4 w-4" /> Agregar opción ({question.options.length}/4)
                    </Button>
                  )}
                </div>

                {/* Vista previa estilo Kahoot */}
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {question.options.map((option, oIndex) => (
                    <QuizOptionButton
                      key={oIndex}
                      index={oIndex}
                      text={option.option_text || `Opción ${oIndex + 1}`}
                      disabled
                      showState={gameType === "trivia"}
                      correct={gameType === "trivia" && option.is_correct}
                      incorrect={false}
                      selected={false}
                      className={cn("pointer-events-none min-h-[48px] text-sm")}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        ))}
      </CardContent>

      <QuizImportDialog open={importOpen} onOpenChange={setImportOpen} onImport={handleImport} />
    </div>
  );
};
