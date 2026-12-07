import React, { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { QUIZ_AUDIENCE_LABELS, QUIZ_TYPE_LABELS, QuizAudience, QuizGameType } from "@/types/quiz";

const quizGameSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "El título debe tener al menos 3 caracteres")
    .max(200, "Máximo 200 caracteres"),
  description: z.string().trim().max(1000, "Máximo 1000 caracteres").optional(),
  game_type: z.enum(["trivia", "encuesta"]),
  audience: z.enum(["all", "internal", "clients"]),
  time_per_question: z.coerce
    .number({ invalid_type_error: "Ingresa segundos válidos" })
    .int("Debe ser un número entero")
    .min(5, "Mínimo 5 segundos")
    .max(120, "Máximo 120 segundos"),
  randomize_questions: z.boolean(),
  show_leaderboard: z.boolean(),
  enable_generic_link: z.boolean(),
  closes_at: z.string().optional(),
});

export type QuizGameFormValues = z.infer<typeof quizGameSchema>;

interface QuizGameFormProps {
  defaultValues?: Partial<QuizGameFormValues>;
  onSubmit: (values: QuizGameFormValues) => void;
  onValuesChange?: (values: QuizGameFormValues) => void;
  isSubmitting?: boolean;
}

export const QuizGameForm: React.FC<QuizGameFormProps> = ({
  defaultValues,
  onSubmit,
  onValuesChange,
  isSubmitting,
}) => {
  const form = useForm<QuizGameFormValues>({
    resolver: zodResolver(quizGameSchema),
    defaultValues: {
      title: "",
      description: "",
      game_type: "trivia",
      audience: "all",
      time_per_question: 20,
      randomize_questions: false,
      show_leaderboard: true,
      enable_generic_link: false,
      closes_at: "",
      ...defaultValues,
    },
  });

  const onValuesChangeRef = useRef(onValuesChange);
  onValuesChangeRef.current = onValuesChange;

  // Notifica al padre cada cambio (autoguardado del borrador)
  useEffect(() => {
    onValuesChangeRef.current?.(form.getValues());
    const subscription = form.watch((values) => {
      onValuesChangeRef.current?.(values as QuizGameFormValues);
    });
    return () => subscription.unsubscribe();
  }, [form]);

  const gameType = form.watch("game_type");
  const audience = form.watch("audience");

  return (
    <div className="overflow-hidden rounded-2xl border shadow-sm">
      <div className="bg-gradient-to-r from-[#1368ce] to-[#1e88e5] px-6 py-4">
        <h2 className="text-base font-bold text-white">Datos generales</h2>
        <p className="mt-0.5 text-xs text-white/70">
          Configura el título, tipo y audiencia de tu actividad.
        </p>
      </div>
      <CardContent className="bg-card px-6 py-5">
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="quiz-title" className="font-semibold">
              Título *
            </Label>
            <Input
              id="quiz-title"
              placeholder="Ej. Trivia de seguridad de la información"
              className="font-medium"
              {...form.register("title")}
            />
            {form.formState.errors.title && (
              <p className="text-sm text-destructive">{form.formState.errors.title.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="quiz-description" className="font-semibold">
              Descripción
            </Label>
            <Textarea
              id="quiz-description"
              rows={3}
              placeholder="Instrucciones o contexto para los participantes…"
              {...form.register("description")}
            />
            {form.formState.errors.description && (
              <p className="text-sm text-destructive">
                {form.formState.errors.description.message}
              </p>
            )}
          </div>

          <div className="grid gap-5 sm:grid-cols-3">
            <div className="space-y-2">
              <Label className="font-semibold">Tipo</Label>
              <Select
                value={gameType}
                onValueChange={(value) => form.setValue("game_type", value as QuizGameType)}
              >
                <SelectTrigger aria-label="Tipo de actividad" className="font-medium">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="trivia">
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-[#e21b3c]" />
                      {QUIZ_TYPE_LABELS.trivia}
                    </span>
                  </SelectItem>
                  <SelectItem value="encuesta">
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-[#1368ce]" />
                      {QUIZ_TYPE_LABELS.encuesta}
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="font-semibold">Audiencia</Label>
              <Select
                value={audience}
                onValueChange={(value) => form.setValue("audience", value as QuizAudience)}
              >
                <SelectTrigger aria-label="Audiencia" className="font-medium">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(QUIZ_AUDIENCE_LABELS) as QuizAudience[]).map((key) => (
                    <SelectItem key={key} value={key}>
                      {QUIZ_AUDIENCE_LABELS[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="quiz-time" className="font-semibold">
                Segundos por pregunta
              </Label>
              <Input
                id="quiz-time"
                type="number"
                min={5}
                max={120}
                className="font-medium"
                {...form.register("time_per_question")}
              />
              {form.formState.errors.time_per_question && (
                <p className="text-sm text-destructive">
                  {form.formState.errors.time_per_question.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label
              className={cn(
                "flex items-center justify-between rounded-xl border-2 p-3 transition-colors",
                form.watch("randomize_questions")
                  ? "border-[#1368ce]/40 bg-[#1368ce]/5"
                  : "border-border hover:border-[#1368ce]/30",
              )}
            >
              <span className="text-sm font-semibold">Aleatorizar preguntas</span>
              <Switch
                checked={form.watch("randomize_questions")}
                onCheckedChange={(checked) => form.setValue("randomize_questions", checked)}
              />
            </label>
            <label
              className={cn(
                "flex items-center justify-between rounded-xl border-2 p-3 transition-colors",
                form.watch("show_leaderboard")
                  ? "border-[#d89e00]/40 bg-[#d89e00]/5"
                  : "border-border hover:border-[#d89e00]/30",
              )}
            >
              <span className="text-sm font-semibold">Mostrar leaderboard</span>
              <Switch
                checked={form.watch("show_leaderboard")}
                onCheckedChange={(checked) => form.setValue("show_leaderboard", checked)}
              />
            </label>
          </div>

          {audience !== "internal" && (
            <>
              <label
                className={cn(
                  "flex items-center justify-between rounded-xl border-2 p-3 transition-colors",
                  form.watch("enable_generic_link")
                    ? "border-[#26890c]/40 bg-[#26890c]/5"
                    : "border-border hover:border-[#26890c]/30",
                )}
              >
                <span className="text-sm font-semibold">
                  Link genérico compartible
                  <span className="block text-xs font-normal text-muted-foreground">
                    Permite participar con un código de 6 caracteres registrando nombre.
                  </span>
                </span>
                <Switch
                  checked={form.watch("enable_generic_link")}
                  onCheckedChange={(checked) => form.setValue("enable_generic_link", checked)}
                />
              </label>
              <div className="space-y-2">
                <Label htmlFor="quiz-closes" className="font-semibold">
                  Fecha de cierre (opcional)
                </Label>
                <Input
                  id="quiz-closes"
                  type="datetime-local"
                  className="font-medium"
                  {...form.register("closes_at")}
                />
              </div>
            </>
          )}

          <Button
            type="submit"
            disabled={isSubmitting}
            className="bg-gradient-to-r from-[#e21b3c] to-[#ff4d6d] font-bold shadow-md hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0"
          >
            {isSubmitting ? "Guardando…" : "Guardar actividad"}
          </Button>
        </form>
      </CardContent>
    </div>
  );
};
