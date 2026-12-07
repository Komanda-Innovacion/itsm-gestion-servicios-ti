import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CloudUpload, Loader2, Save, Sparkles, Pencil } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { QuizGameForm, QuizGameFormValues } from "@/components/quiz/admin/QuizGameForm";
import { QuizQuestionsEditor } from "@/components/quiz/admin/QuizQuestionsEditor";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateQuizGame,
  useQuizGame,
  useReplaceQuizQuestions,
  useUpdateQuizGame,
} from "@/hooks/useQuizQueries";
import { quizService, sanitizeQuestions, SaveQuizGamePayload } from "@/services/quizService";
import type { QuizQuestionInput } from "@/types/quiz";

const AUTO_SAVE_INTERVAL_MS = 3 * 60 * 1000;
const DEFAULT_DRAFT_TITLE = "Borrador sin título";

const NEW_GAME_DEFAULTS: SaveQuizGamePayload = {
  title: DEFAULT_DRAFT_TITLE,
  description: null,
  game_type: "trivia",
  audience: "all",
  time_per_question: 20,
  randomize_questions: false,
  show_leaderboard: true,
  enable_generic_link: false,
  closes_at: null,
};

function toLocalInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function buildPayload(values: QuizGameFormValues | null): SaveQuizGamePayload | null {
  if (!values) return null;
  return {
    title: values.title.trim() || DEFAULT_DRAFT_TITLE,
    description: values.description?.trim() ? values.description.trim() : null,
    game_type: values.game_type,
    audience: values.audience,
    time_per_question: Number(values.time_per_question) || 20,
    randomize_questions: values.randomize_questions,
    show_leaderboard: values.show_leaderboard,
    enable_generic_link: values.enable_generic_link,
    closes_at: values.closes_at ? new Date(values.closes_at).toISOString() : null,
  };
}

function snapshotOf(values: QuizGameFormValues | null, questions: QuizQuestionInput[]): string {
  return JSON.stringify([buildPayload(values), questions]);
}

function isEffectivelyEmpty(
  values: QuizGameFormValues | null,
  questions: QuizQuestionInput[],
): boolean {
  return (
    sanitizeQuestions(questions).ready.length === 0 &&
    (!values ||
      (values.title.trim() === DEFAULT_DRAFT_TITLE &&
        !values.description?.trim() &&
        !values.closes_at))
  );
}

export default function QuizBuilder() {
  const { id } = useParams<{ id?: string }>();
  const isNew = !id;
  const navigate = useNavigate();

  const createMutation = useCreateQuizGame();
  const updateMutation = useUpdateQuizGame();
  const replaceQuestionsMutation = useReplaceQuizQuestions();
  const queryClient = useQueryClient();

  // Toda actividad nueva se crea como borrador en BD al entrar, para poder
  // capturar preguntas de inmediato y que el autoguardado persista el avance.
  const bootstrappedRef = useRef(false);
  const autoCreatedRef = useRef(false);

  useEffect(() => {
    if (!isNew || bootstrappedRef.current) return;
    bootstrappedRef.current = true;
    autoCreatedRef.current = true;
    createMutation.mutate(NEW_GAME_DEFAULTS, {
      onSuccess: (created) => {
        navigate(`/gestion/trivias/${created.id}/editar`, { replace: true });
      },
      onError: () => {
        bootstrappedRef.current = false;
        autoCreatedRef.current = false;
      },
    });
  }, [isNew]);

  const { data: game, isLoading } = useQuizGame(id);
  const isBootstrapping = isNew && createMutation.isPending;
  const isSaving = updateMutation.isPending || replaceQuestionsMutation.isPending;

  const [questions, setQuestions] = useState<QuizQuestionInput[]>([]);
  const [formValues, setFormValuesState] = useState<QuizGameFormValues | null>(null);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  const formValuesRef = useRef<QuizGameFormValues | null>(null);
  const questionsRef = useRef<QuizQuestionInput[]>([]);
  const baselineRef = useRef<string>("[]");
  const savingRef = useRef(false);
  const loadedIdRef = useRef<string | null>(null);
  const effectiveIdRef = useRef<string | undefined>(undefined);

  effectiveIdRef.current = id;
  questionsRef.current = questions;
  formValuesRef.current = formValues;

  const setFormValues = (values: QuizGameFormValues | null) => {
    formValuesRef.current = values;
    setFormValuesState(values);
  };

  // Carga inicial: fija preguntas y línea base del autoguardado
  useEffect(() => {
    if (!game || loadedIdRef.current === game.id) return;
    loadedIdRef.current = game.id;
    // Normaliza lo cargado (trim) para que la línea base coincida con lo que
    // el autoguardado persiste (sanitizado).
    const { ready: loadedQuestions } = sanitizeQuestions(game.questions);
    setQuestions(loadedQuestions);
    const values: QuizGameFormValues = {
      title: game.title,
      description: game.description ?? "",
      game_type: game.game_type,
      audience: game.audience,
      time_per_question: game.time_per_question,
      randomize_questions: game.randomize_questions,
      show_leaderboard: game.show_leaderboard,
      enable_generic_link: game.enable_generic_link,
      closes_at: toLocalInputValue(game.closes_at),
    };
    setFormValues(values);
    baselineRef.current = snapshotOf(values, loadedQuestions);
    setLastSavedAt(new Date(game.updated_at));
  }, [game]);

  const persistDraftRef = useRef<() => Promise<boolean>>(async () => false);
  const skippedRef = useRef(0);

  const persistDraft = async (): Promise<boolean> => {
    const gameId = effectiveIdRef.current;
    const values = formValuesRef.current;
    if (!gameId || !values || savingRef.current) return false;
    // Título de 1-2 caracteres viola el CHECK de BD; se espera a que sea válido
    // (vacío usa el título por defecto del borrador, ≥3 siempre pasa).
    const titleLength = values.title.trim().length;
    if (titleLength >= 1 && titleLength < 3) return false;

    // Solo se persisten preguntas completas; las que están en captura (texto
    // corto u opciones vacías) violarían los CHECK de BD y quedan pendientes.
    const { ready, skipped } = sanitizeQuestions(questionsRef.current);
    if (snapshotOf(values, ready) === baselineRef.current) return true;
    skippedRef.current = skipped;

    savingRef.current = true;
    setIsAutoSaving(true);
    try {
      const payload = buildPayload(values);
      if (payload) {
        await updateMutation.mutateAsync({ gameId, payload });
      }
      await replaceQuestionsMutation.mutateAsync({
        gameId,
        questions: ready,
      });
      baselineRef.current = snapshotOf(values, ready);
      setLastSavedAt(new Date());
      return true;
    } catch {
      return false;
    } finally {
      savingRef.current = false;
      setIsAutoSaving(false);
    }
  };
  persistDraftRef.current = persistDraft;

  // Autoguardado periódico + al ocultar la pestaña (solo borradores)
  useEffect(() => {
    if (!id || game?.status !== "draft") return;
    const intervalId = setInterval(() => {
      void persistDraftRef.current();
    }, AUTO_SAVE_INTERVAL_MS);
    const handleVisibility = () => {
      if (document.hidden) void persistDraftRef.current();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [id, game?.status]);

  // Al salir de la pantalla: guarda avance; descarta el borrador vacío
  useEffect(
    () => () => {
      const gameId = effectiveIdRef.current;
      if (!gameId) return;
      if (
        autoCreatedRef.current &&
        isEffectivelyEmpty(formValuesRef.current, questionsRef.current)
      ) {
        void quizService
          .deleteGame(gameId)
          .then(() => queryClient.invalidateQueries({ queryKey: ["quiz-games"] }))
          .catch(() => undefined);
        return;
      }
      void persistDraftRef.current();
    },
    [],
  );

  const notifySkipped = () => {
    if (skippedRef.current > 0) {
      toast.info(
        "Las preguntas incompletas se guardarán cuando tengan texto y al menos 2 opciones.",
      );
      skippedRef.current = 0;
    }
  };

  const handleSubmit = async (values: QuizGameFormValues) => {
    setFormValues(values);
    if (await persistDraftRef.current()) {
      toast.success("Actividad guardada");
      notifySkipped();
    }
  };

  const handleExplicitSave = async () => {
    if (await persistDraftRef.current()) {
      toast.success("Cambios guardados");
      notifySkipped();
      window.scrollTo({ top: 0 });
    }
  };

  const autoSaveEnabled = game?.status === "draft";

  return (
    <div className="container mx-auto max-w-4xl space-y-6 py-6">
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1368ce] via-[#1e88e5] to-[#e91e63] px-8 py-7 text-white shadow-xl"
      >
        <div
          className="absolute inset-0 -z-0 opacity-20 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:20px_20px]"
          aria-hidden
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Button
              asChild
              size="icon"
              variant="ghost"
              className="shrink-0 text-white hover:bg-white/20"
              aria-label="Volver"
            >
              <Link to="/gestion/trivias">
                <ArrowLeft className="h-5 w-5" />
              </Link>
            </Button>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 shadow-sm backdrop-blur-sm">
              <Pencil className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-white sm:text-2xl">
                {game ? "Editar actividad" : "Nueva actividad"}
              </h1>
              <p className="text-xs text-white/70 sm:text-sm">
                {game?.access_code
                  ? `Código genérico: ${game.access_code}`
                  : "Crea preguntas, configura ajustes y publica cuando estés listo."}
              </p>
            </div>
          </div>
          {game && (
            <Button
              asChild
              className="shrink-0 bg-white font-bold text-[#e91e63] shadow-sm hover:bg-white/90"
            >
              <Link to={`/gestion/trivias/${id}/resultados`}>
                <Sparkles className="mr-2 h-4 w-4" />
                Ver resultados
              </Link>
            </Button>
          )}
        </div>
      </motion.div>

      {isBootstrapping || isLoading ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : !game ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          No se pudo cargar la actividad.
        </p>
      ) : (
        <>
          {autoSaveEnabled && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {isAutoSaving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Guardando borrador…
                </>
              ) : (
                <>
                  <CloudUpload className="h-3.5 w-3.5" />
                  <span>
                    Autoguardado cada 3 minutos mientras editas.
                    {lastSavedAt &&
                      ` Último guardado: ${lastSavedAt.toLocaleTimeString("es-MX", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}.`}
                  </span>
                </>
              )}
            </div>
          )}

          <QuizGameForm
            key={game.id}
            isSubmitting={isSaving}
            defaultValues={{
              title: game.title,
              description: game.description ?? "",
              game_type: game.game_type,
              audience: game.audience,
              time_per_question: game.time_per_question,
              randomize_questions: game.randomize_questions,
              show_leaderboard: game.show_leaderboard,
              enable_generic_link: game.enable_generic_link,
              closes_at: toLocalInputValue(game.closes_at),
            }}
            onValuesChange={setFormValues}
            onSubmit={handleSubmit}
          />

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm text-muted-foreground">
                {autoSaveEnabled
                  ? "Tus avances se conservan aunque cierres la ventana."
                  : "Autoguardado desactivado: la actividad ya fue publicada."}
              </p>
              {autoSaveEnabled && (
                <Button onClick={() => void handleExplicitSave()} disabled={isSaving}>
                  <Save className="mr-2 h-4 w-4" />
                  {isSaving ? "Guardando…" : "Guardar cambios"}
                </Button>
              )}
            </div>

            <QuizQuestionsEditor
              questions={questions}
              onChange={setQuestions}
              gameType={game.game_type}
            />
          </div>
        </>
      )}
    </div>
  );
}
