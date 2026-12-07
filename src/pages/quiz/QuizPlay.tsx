import { useCallback, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Clock, PlayCircle, Users, Zap } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { QuestionTimer } from "@/components/quiz/QuestionTimer";
import { QuizOptionButton } from "@/components/quiz/QuizOptionButton";
import { QuizResultsView } from "@/components/quiz/QuizResultsView";
import { cn } from "@/lib/utils";
import {
  useCompleteQuizAttempt,
  usePlayableQuiz,
  useQuizLeaderboard,
  useStartQuizAttempt,
} from "@/hooks/useQuizQueries";
import type { QuizAnswerSubmission, QuizAttemptResult, PlayableQuestion } from "@/types/quiz";

type Phase = "intro" | "playing" | "finished";

function shuffle<T>(array: T[]): T[] {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface SharedPlayState {
  answers: QuizAnswerSubmission[];
}

export default function QuizPlay() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: payload, isLoading, isError, error } = usePlayableQuiz(id);
  const startAttemptMutation = useStartQuizAttempt();
  const completeAttemptMutation = useCompleteQuizAttempt();

  const [phase, setPhase] = useState<Phase>("intro");
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [result, setResult] = useState<QuizAttemptResult | null>(null);
  const stateRef = useRef<SharedPlayState>({ answers: [] });
  const questionStartRef = useRef<number>(0);

  const game = payload?.game;
  const questions: PlayableQuestion[] = useMemo(() => {
    if (!payload) return [];
    const list = [...payload.questions];
    return game?.randomize_questions ? shuffle(list) : list;
  }, [payload, game?.randomize_questions]);

  const currentQuestion = questions[questionIndex];
  const limitSeconds = currentQuestion?.timeLimit ?? game?.time_per_question ?? 20;

  const finishGame = useCallback(
    async (answers: QuizAnswerSubmission[]) => {
      try {
        const finalResult = await completeAttemptMutation.mutateAsync({
          attemptId: attemptId!,
          answers,
        });
        setResult(finalResult);
        setPhase("finished");
      } catch {
        /* toast mostrado por el hook */
      }
    },
    [attemptId, completeAttemptMutation],
  );

  const advance = useCallback(() => {
    setSelectedOptionId(null);
    if (questionIndex + 1 >= questions.length) {
      void finishGame(stateRef.current.answers);
    } else {
      setQuestionIndex((i) => i + 1);
    }
  }, [questionIndex, questions.length, finishGame]);

  const handleSelectOption = (optionId: string) => {
    if (selectedOptionId || !currentQuestion) return;
    setSelectedOptionId(optionId);
    const responseMs = Date.now() - questionStartRef.current;
    stateRef.current.answers.push({
      questionId: currentQuestion.id,
      optionId,
      responseMs,
    });
    setTimeout(advance, 350);
  };

  const handleTimeout = () => {
    if (selectedOptionId || phase !== "playing" || !currentQuestion) return;
    setTimeout(advance, 300);
  };

  const handleStart = async () => {
    if (!id || !payload) return;
    try {
      const newAttemptId = await startAttemptMutation.mutateAsync(id);
      setAttemptId(newAttemptId);
      stateRef.current = { answers: [] };
      setQuestionIndex(0);
      questionStartRef.current = Date.now();
      setPhase("playing");
    } catch (startError) {
      const message = startError instanceof Error ? startError.message : "";
      if (message.includes("Ya participaste")) {
        navigate("/trivias");
      }
    }
  };

  const leaderboardQuery = useQuizLeaderboard(id, {
    enabled: phase === "finished" && !!result?.showLeaderboard,
  });

  if (isLoading) {
    return (
      <div className="container mx-auto max-w-3xl space-y-4 py-6">
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !payload || !game) {
    return (
      <div className="container mx-auto max-w-xl py-16 text-center">
        <p className="text-muted-foreground">
          {error instanceof Error ? error.message : "No se pudo cargar la actividad."}
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/trivias">Volver a trivias</Link>
        </Button>
      </div>
    );
  }

  // ---------------- Intro ----------------
  if (phase === "intro") {
    const isTrivia = game.game_type === "trivia";
    return (
      <div className="container mx-auto max-w-xl py-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        >
          <Card className="overflow-hidden shadow-xl">
            <div className="relative overflow-hidden bg-gradient-to-br from-[#1368ce] via-[#1e88e5] to-[#e91e63] px-6 py-12 text-center text-white">
              <div
                className="absolute inset-0 -z-0 opacity-20 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:18px_18px]"
                aria-hidden
              />
              <Badge
                className={cn(
                  "mb-3 font-bold shadow-sm",
                  isTrivia ? "bg-[#e21b3c] text-white" : "bg-[#26890c] text-white",
                )}
              >
                {isTrivia ? "Trivia" : "Encuesta"}
              </Badge>
              <h1 className="relative text-3xl font-black tracking-tight sm:text-4xl">
                {game.title}
              </h1>
              {game.description && (
                <p className="relative mx-auto mt-2 max-w-md text-sm opacity-90">
                  {game.description}
                </p>
              )}
            </div>
            <CardContent className="space-y-6 py-8">
              <div className="flex flex-wrap justify-center gap-4 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#e21b3c]/10 text-[#e21b3c]">
                    <PlayCircle className="h-4 w-4" />
                  </span>
                  {questions.length} pregunta{questions.length === 1 ? "" : "s"}
                </span>
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1368ce]/10 text-[#1368ce]">
                    <Clock className="h-4 w-4" />
                  </span>
                  {limitSeconds}s por pregunta
                </span>
                {game.show_leaderboard && isTrivia && (
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#d89e00]/10 text-[#d89e00]">
                      <Users className="h-4 w-4" />
                    </span>
                    Con leaderboard
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
                <Button
                  size="lg"
                  onClick={handleStart}
                  disabled={startAttemptMutation.isPending}
                  className="bg-gradient-to-r from-[#e21b3c] to-[#ff4d6d] font-black shadow-lg hover:shadow-xl hover:-translate-y-0.5 active:translate-y-0"
                >
                  {startAttemptMutation.isPending ? (
                    "Iniciando…"
                  ) : (
                    <>
                      <Zap className="mr-2 h-5 w-5" />
                      ¡Comenzar!
                    </>
                  )}
                </Button>
                <Button size="lg" variant="outline" asChild className="font-semibold">
                  <Link to="/trivias">Después</Link>
                </Button>
              </div>
              {isTrivia && (
                <p className="text-center text-xs font-medium text-muted-foreground">
                  Responde rápido: mientras menos tiempo tardes, más puntos ganas.
                </p>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>
    );
  }

  // ---------------- Finished ----------------
  if (phase === "finished" && result) {
    return (
      <div className="container mx-auto max-w-3xl py-6">
        <div className="mb-4 flex items-center gap-3">
          <Button asChild size="icon" variant="ghost" aria-label="Volver">
            <Link to="/trivias">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <h2 className="text-lg font-semibold">Resultados</h2>
        </div>
        <QuizResultsView
          result={result}
          gameType={game.game_type}
          leaderboard={leaderboardQuery.data}
          isLoadingLeaderboard={leaderboardQuery.isLoading}
        />
      </div>
    );
  }

  // ---------------- Playing ----------------
  if (!currentQuestion) return null;
  const progressPct = ((questionIndex + 1) / questions.length) * 100;

  return (
    <div className="container mx-auto max-w-3xl space-y-5 py-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#e21b3c] to-[#ff4d6d] text-sm font-black text-white shadow-sm"
            aria-hidden
          >
            {questionIndex + 1}
          </span>
          <Badge variant="secondary" className="font-semibold">
            Pregunta {questionIndex + 1} de {questions.length}
          </Badge>
        </div>
        <QuestionTimer
          key={currentQuestion.id}
          limitSeconds={limitSeconds}
          running={!selectedOptionId}
          onTimeout={handleTimeout}
        />
      </div>

      <div className="relative h-2 overflow-hidden rounded-full bg-muted">
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#e21b3c] to-[#1368ce]"
          initial={{ width: 0 }}
          animate={{ width: `${progressPct}%` }}
          transition={{ duration: 0.4, ease: "linear" }}
        />
      </div>

      <Card className="overflow-hidden border-[3px] border-[#1368ce]/20 shadow-lg">
        <CardContent className="px-6 py-8 text-center">
          {currentQuestion.imageUrl && (
            <img
              src={currentQuestion.imageUrl}
              alt=""
              loading="lazy"
              className="mx-auto mb-4 max-h-56 w-auto rounded-lg object-contain sm:max-h-64"
            />
          )}
          <h2 className="text-xl font-black leading-snug sm:text-2xl">
            {currentQuestion.questionText}
          </h2>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2">
        {currentQuestion.options.map((option, index) => (
          <QuizOptionButton
            key={option.id}
            index={index}
            text={option.optionText}
            disabled={!!selectedOptionId}
            selected={selectedOptionId === option.id}
            onClick={() => handleSelectOption(option.id)}
          />
        ))}
      </div>

      {completeAttemptMutation.isPending && (
        <p className="text-center text-sm text-muted-foreground">Calculando resultados…</p>
      )}
    </div>
  );
}
