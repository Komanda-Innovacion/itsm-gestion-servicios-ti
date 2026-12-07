import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { QuestionTimer } from "@/components/quiz/QuestionTimer";
import AppFooter from "@/components/common/AppFooter";
import { QuizOptionButton } from "@/components/quiz/QuizOptionButton";
import { QuizResultsView } from "@/components/quiz/QuizResultsView";
import {
  usePublicGenericQuiz,
  usePublicInvitation,
  usePublicLeaderboard,
  useSubmitGenericAttempt,
  useSubmitInvitationAttempt,
} from "@/hooks/useQuizQueries";
import type { QuizAnswerSubmission, QuizAttemptResult, PlayableQuestion } from "@/types/quiz";

type Phase = "gate" | "playing" | "finished";

function shuffle<T>(array: T[]): T[] {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function PublicQuiz() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("t");
  const code = searchParams.get("c");

  const isInvitation = !!token;

  const invitationQuery = usePublicInvitation(token);
  const genericQuery = usePublicGenericQuiz(code);

  const isLoading = isInvitation ? invitationQuery.isLoading : genericQuery.isLoading;
  const error = isInvitation ? invitationQuery.error : genericQuery.error;
  const game = isInvitation ? invitationQuery.data?.game : genericQuery.data?.game;
  const questions: PlayableQuestion[] = useMemo(() => {
    const list = isInvitation ? invitationQuery.data?.questions : genericQuery.data?.questions;
    if (!list) return [];
    return game?.randomize_questions ? shuffle([...list]) : [...list];
  }, [isInvitation, invitationQuery.data, genericQuery.data, game?.randomize_questions]);

  const submitInvitationMutation = useSubmitInvitationAttempt();
  const submitGenericMutation = useSubmitGenericAttempt();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [gateError, setGateError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("gate");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [result, setResult] = useState<QuizAttemptResult | null>(null);
  const answersRef = useRef<QuizAnswerSubmission[]>([]);
  const questionStartRef = useRef(0);

  const leaderboardQuery = usePublicLeaderboard(game?.id, {
    enabled: phase === "finished" && !!result?.showLeaderboard,
  });

  // ---------------- Estados de carga y error ----------------

  if (isLoading) {
    return (
      <Shell>
        <Skeleton className="h-64 w-full rounded-xl" />
      </Shell>
    );
  }

  if (error) {
    return (
      <Shell>
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">
              {error instanceof Error ? error.message : "Enlace inválido."}
            </p>
          </CardContent>
        </Card>
      </Shell>
    );
  }

  if (game === undefined || (!isInvitation && !genericQuery.data)) {
    return (
      <Shell>
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Enlace inválido.
          </CardContent>
        </Card>
      </Shell>
    );
  }

  if (isInvitation && invitationQuery.data?.alreadyCompleted) {
    return (
      <Shell>
        <Card>
          <CardContent className="space-y-3 py-12 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
            <p className="font-medium">Ya completaste esta actividad</p>
            <p className="text-sm text-muted-foreground">
              Gracias por participar. No se permiten respuestas duplicadas.
            </p>
          </CardContent>
        </Card>
      </Shell>
    );
  }

  if (questions.length === 0) {
    return (
      <Shell>
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Esta actividad no tiene preguntas.
          </CardContent>
        </Card>
      </Shell>
    );
  }

  const currentQuestion = questions[questionIndex];
  const limitSeconds = currentQuestion?.timeLimit ?? game!.time_per_question ?? 20;

  const finishGame = async () => {
    try {
      let finalResult: QuizAttemptResult;
      if (isInvitation) {
        finalResult = await submitInvitationMutation.mutateAsync({
          token: token!,
          answers: answersRef.current,
        });
      } else {
        finalResult = await submitGenericMutation.mutateAsync({
          code: code!,
          name,
          email: email.trim() ? email.trim() : null,
          answers: answersRef.current,
        });
      }
      setResult(finalResult);
      setPhase("finished");
    } catch {
      /* el hook muestra el toast */
    }
  };

  const advance = () => {
    setSelectedOptionId(null);
    if (questionIndex + 1 >= questions.length) {
      void finishGame();
    } else {
      setQuestionIndex((i) => i + 1);
    }
  };

  const handleSelectOption = (optionId: string) => {
    if (selectedOptionId || !currentQuestion) return;
    setSelectedOptionId(optionId);
    answersRef.current.push({
      questionId: currentQuestion.id,
      optionId,
      responseMs: Date.now() - questionStartRef.current,
    });
    setTimeout(advance, 350);
  };

  const handleTimeout = () => {
    if (selectedOptionId || phase !== "playing") return;
    setTimeout(advance, 300);
  };

  const startPlaying = () => {
    if (!isInvitation) {
      const trimmedName = name.trim();
      if (trimmedName.length < 2) {
        setGateError("Ingresa tu nombre completo.");
        return;
      }
    }
    setGateError(null);
    answersRef.current = [];
    questionStartRef.current = Date.now();
    setQuestionIndex(0);
    setPhase("playing");
  };

  // ---------------- Gate (solo link genérico) ----------------

  if (!isInvitation && phase === "gate") {
    return (
      <Shell>
        <GameCover
          title={game!.title}
          description={game!.description}
          badge="Encuesta"
          footer={
            <>
              <div className="space-y-3 text-left">
                <div className="space-y-1.5">
                  <Label htmlFor="pub-name">Tu nombre *</Label>
                  <Input
                    id="pub-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nombre completo"
                    maxLength={80}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pub-email">Correo (opcional)</Label>
                  <Input
                    id="pub-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="correo@empresa.com"
                    maxLength={120}
                  />
                </div>
                {gateError && <p className="text-sm text-destructive">{gateError}</p>}
              </div>
              <Button size="lg" className="w-full" onClick={startPlaying}>
                Comenzar
              </Button>
            </>
          }
        />
      </Shell>
    );
  }

  // ---------------- Portada de invitación ----------------

  if (isInvitation && phase === "gate") {
    return (
      <Shell>
        <GameCover
          title={game!.title}
          description={game!.description ?? null}
          badge={game!.game_type === "trivia" ? "Trivia" : "Encuesta"}
          footer={
            <>
              <p className="text-center text-sm text-muted-foreground">
                {questions.length} pregunta{questions.length === 1 ? "" : "s"} · {limitSeconds}s por
                pregunta
              </p>
              <Button size="lg" className="w-full" onClick={startPlaying}>
                Comenzar
              </Button>
            </>
          }
        />
      </Shell>
    );
  }

  // ---------------- Jugando ----------------

  if (phase === "playing" && currentQuestion) {
    const progressPct = ((questionIndex + 1) / questions.length) * 100;
    return (
      <Shell>
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <Badge variant="secondary">
              Pregunta {questionIndex + 1} de {questions.length}
            </Badge>
            <QuestionTimer
              key={currentQuestion.id}
              limitSeconds={limitSeconds}
              running={!selectedOptionId}
              onTimeout={handleTimeout}
            />
          </div>
          <Progress value={progressPct} className="h-1.5" />
          <Card>
            <CardContent className="px-6 py-8 text-center">
              {currentQuestion.imageUrl && (
                <img
                  src={currentQuestion.imageUrl}
                  alt=""
                  loading="lazy"
                  className="mx-auto mb-4 max-h-56 w-auto rounded-lg object-contain"
                />
              )}
              <h2 className="text-xl font-bold leading-snug sm:text-2xl">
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
        </div>
      </Shell>
    );
  }

  // ---------------- Terminado ----------------

  if (phase === "finished" && result) {
    return (
      <Shell>
        <QuizResultsView
          result={result}
          gameType={game!.game_type}
          leaderboard={leaderboardQuery.data}
          isLoadingLeaderboard={leaderboardQuery.isLoading}
        />
      </Shell>
    );
  }

  return null;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-8 dark:bg-slate-950">
      <div className="w-full max-w-xl flex-1 flex flex-col justify-center">{children}</div>
      <AppFooter variant="public" />
    </div>
  );
}

function GameCover({
  title,
  description,
  badge,
  stats,
  footer,
}: {
  title: string;
  description: string | null;
  badge?: string;
  stats?: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 px-6 py-10 text-center text-white">
        {badge && (
          <Badge variant="secondary" className="mb-3">
            {badge}
          </Badge>
        )}
        <h1 className="text-2xl font-extrabold">{title}</h1>
        {description && <p className="mx-auto mt-2 max-w-md text-sm opacity-90">{description}</p>}
        {stats}
      </div>
      <CardContent className="space-y-5 py-6">{footer}</CardContent>
    </Card>
  );
}
