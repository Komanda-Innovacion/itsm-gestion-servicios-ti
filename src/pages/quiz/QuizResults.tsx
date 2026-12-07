import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Mail,
  Trophy,
  Target,
  Zap,
  Users,
  Clock,
  Sparkles,
  Crown,
  Medal,
  Triangle,
  Diamond,
  Circle,
  Square,
  type LucideIcon,
} from "lucide-react";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { QuizInvitationsDialog } from "@/components/quiz/admin/QuizInvitationsDialog";
import { useQuizAdminResults } from "@/hooks/useQuizQueries";
import { QUIZ_STATUS_LABELS, QUIZ_TYPE_LABELS } from "@/types/quiz";
import type { QuizAttemptRow, QuizQuestionStats } from "@/types/quiz";

// Paleta Kahoot: rojo / azul / amarillo / verde. Los acentos de podio usan dorado / plata / bronce.
const KAHOOT_PALETTE = [
  {
    bg: "bg-[#e21b3c]",
    soft: "bg-[#e21b3c]/15",
    text: "text-[#e21b3c]",
    border: "border-[#e21b3c]/30",
    hex: "#e21b3c",
  },
  {
    bg: "bg-[#1368ce]",
    soft: "bg-[#1368ce]/15",
    text: "text-[#1368ce]",
    border: "border-[#1368ce]/30",
    hex: "#1368ce",
  },
  {
    bg: "bg-[#d89e00]",
    soft: "bg-[#d89e00]/15",
    text: "text-[#d89e00]",
    border: "border-[#d89e00]/30",
    hex: "#d89e00",
  },
  {
    bg: "bg-[#26890c]",
    soft: "bg-[#26890c]/15",
    text: "text-[#26890c]",
    border: "border-[#26890c]/30",
    hex: "#26890c",
  },
];

const SHAPE_ICONS: LucideIcon[] = [Triangle, Diamond, Circle, Square];
const SHAPE_LABELS = ["Triángulo", "Rombo", "Círculo", "Cuadrado"];

const PODIUM_COLORS = [
  {
    bar: "bg-gradient-to-t from-[#d89e00] to-[#facc15]",
    text: "text-amber-900",
    ring: "ring-[#facc15]",
  },
  {
    bar: "bg-gradient-to-t from-[#64748b] to-[#cbd5e1]",
    text: "text-slate-900",
    ring: "ring-[#cbd5e1]",
  },
  {
    bar: "bg-gradient-to-t from-[#c2410c] to-[#fb923c]",
    text: "text-orange-900",
    ring: "ring-[#fb923c]",
  },
];

export default function QuizResults() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: results, isLoading } = useQuizAdminResults(id);
  const [inviteOpen, setInviteOpen] = useState(searchParams.get("invitar") === "1");

  const completedAttempts = useMemo(
    () => (results?.attempts ?? []).filter((a) => a.completed_at !== null),
    [results],
  );

  const triviaStats = useMemo(() => {
    if (!results || results.game.game_type !== "trivia") return null;
    const totalResponses = completedAttempts.length;
    const totalCorrect = completedAttempts.reduce((sum, a) => sum + a.correct_count, 0);
    const totalQuestions = results.questionStats.length;
    const possibleAnswers = totalQuestions * totalResponses;
    const accuracy = possibleAnswers > 0 ? Math.round((totalCorrect / possibleAnswers) * 100) : 0;
    const totalPoints = completedAttempts.reduce((sum, a) => sum + a.score, 0);
    const avgScore = totalResponses > 0 ? Math.round(totalPoints / totalResponses) : 0;
    const maxScore =
      results.questionStats.reduce((sum, q) => sum + q.points, 0) || totalQuestions * 1000;
    const fastestMs = results.questionStats
      .map((q) => q.avgResponseMs)
      .filter((v): v is number => v !== null);
    const avgResponseSec =
      fastestMs.length > 0
        ? (fastestMs.reduce((s, v) => s + v, 0) / fastestMs.length / 1000).toFixed(1)
        : "—";
    return { accuracy, avgScore, maxScore, totalResponses, totalQuestions, avgResponseSec };
  }, [results, completedAttempts]);

  if (isLoading || !results) {
    return (
      <div className="container mx-auto max-w-6xl space-y-4 py-6">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }

  const isTrivia = results.game.game_type === "trivia";
  const invitedCount = results.invitations.length;
  const respondedInvitations = results.invitations.filter((i) => i.completedAt).length;
  const rankedAttempts = [...results.attempts]
    .filter((a) => a.completed_at !== null)
    .sort((a, b) => b.score - a.score);

  const closeInvite = () => {
    setInviteOpen(false);
    if (searchParams.get("invitar")) {
      searchParams.delete("invitar");
      setSearchParams(searchParams, { replace: true });
    }
  };

  return (
    <div className="container mx-auto max-w-6xl space-y-8 py-6">
      <div className="flex items-start gap-3">
        <Button asChild size="icon" variant="ghost" aria-label="Volver">
          <Link to="/gestion/trivias">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-2xl font-bold tracking-tight">{results.game.title}</h1>
            <Badge variant="outline">{QUIZ_TYPE_LABELS[results.game.game_type]}</Badge>
            <Badge>{QUIZ_STATUS_LABELS[results.game.status]}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {completedAttempts.length} participante{completedAttempts.length === 1 ? "" : "s"}
            {invitedCount > 0 &&
              ` · ${respondedInvitations}/${invitedCount} clientes invitados respondieron`}
          </p>
        </div>
        {results.game.audience !== "internal" && (
          <Button onClick={() => setInviteOpen(true)} variant="outline">
            <Mail className="mr-2 h-4 w-4" /> Invitar clientes
          </Button>
        )}
      </div>

      {isTrivia && triviaStats && (
        <KahootHeroStrip
          accuracy={triviaStats.accuracy}
          avgScore={triviaStats.avgScore}
          maxScore={triviaStats.maxScore}
          totalResponses={triviaStats.totalResponses}
          avgResponseSec={triviaStats.avgResponseSec}
          hasResponses={triviaStats.totalResponses > 0}
        />
      )}

      {isTrivia && rankedAttempts.length >= 3 && (
        <PodiumSection entries={rankedAttempts.slice(0, 3)} />
      )}

      <Tabs defaultValue={isTrivia ? "preguntas" : "respuestas"}>
        <TabsList>
          <TabsTrigger value="preguntas">Por pregunta</TabsTrigger>
          <TabsTrigger value="participantes">Participantes</TabsTrigger>
        </TabsList>

        <TabsContent value="preguntas" className="space-y-6">
          {results.questionStats.map((stat, qIndex) => (
            <QuestionCard
              key={stat.questionId}
              stat={stat}
              index={qIndex}
              isTrivia={isTrivia}
              hasResponses={completedAttempts.length > 0}
            />
          ))}
          {results.questionStats.length === 0 && (
            <Card>
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                Esta trivia aún no tiene preguntas.
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="participantes">
          <ParticipantsRanking attempts={rankedAttempts} isTrivia={isTrivia} />
        </TabsContent>
      </Tabs>

      {inviteOpen && (
        <QuizInvitationsDialog
          gameId={id ?? null}
          existingInvitations={results.invitations.map((i) => ({
            invitationId: i.invitationId,
            clientId: i.clientId,
            clientName: i.clientName,
            clientEmail: i.clientEmail,
            emailedAt: i.emailedAt,
            completedAt: i.completedAt,
          }))}
          onClose={closeInvite}
        />
      )}
    </div>
  );
}

// ─── Hero stats strip ────────────────────────────────────────────────────────

interface KahootHeroStripProps {
  accuracy: number;
  avgScore: number;
  maxScore: number;
  totalResponses: number;
  avgResponseSec: string;
  hasResponses: boolean;
}

function KahootHeroStrip({
  accuracy,
  avgScore,
  maxScore,
  totalResponses,
  avgResponseSec,
  hasResponses,
}: KahootHeroStripProps) {
  const tiles = [
    {
      label: "Aciertos",
      value: hasResponses ? `${accuracy}%` : "—",
      sub: hasResponses ? "promedio general" : "sin respuestas",
      icon: Target,
      gradient: "from-[#e21b3c] to-[#ff4d6d]",
      shadow: "shadow-[0_10px_30px_-12px_rgba(226,27,60,0.5)]",
    },
    {
      label: "Puntaje promedio",
      value: hasResponses ? avgScore.toLocaleString("es-MX") : "—",
      sub: hasResponses ? `de ${maxScore.toLocaleString("es-MX")} posibles` : "sin respuestas",
      icon: Zap,
      gradient: "from-[#1368ce] to-[#3b82f6]",
      shadow: "shadow-[0_10px_30px_-12px_rgba(19,104,206,0.5)]",
    },
    {
      label: "Participantes",
      value: totalResponses.toLocaleString("es-MX"),
      sub: totalResponses === 1 ? "persona jugadora" : "personas jugadoras",
      icon: Users,
      gradient: "from-[#d89e00] to-[#fbbf24]",
      shadow: "shadow-[0_10px_30px_-12px_rgba(216,158,0,0.5)]",
    },
    {
      label: "Tiempo medio",
      value: avgResponseSec === "—" ? "—" : `${avgResponseSec}s`,
      sub: "por pregunta",
      icon: Clock,
      gradient: "from-[#26890c] to-[#4ade80]",
      shadow: "shadow-[0_10px_30px_-12px_rgba(38,137,12,0.5)]",
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {tiles.map((tile, i) => {
        const Icon = tile.icon;
        return (
          <motion.div
            key={tile.label}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: i * 0.06, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              "relative overflow-hidden rounded-2xl bg-gradient-to-br p-5 text-white",
              tile.gradient,
              tile.shadow,
            )}
          >
            <div className="absolute -right-4 -top-4 h-24 w-24 rounded-full bg-white/10 blur-2xl" />
            <div className="relative flex items-start justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider opacity-90">
                {tile.label}
              </p>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20">
                <Icon className="h-5 w-5" />
              </span>
            </div>
            <p className="relative mt-3 text-4xl font-extrabold leading-none tabular-nums tracking-tight">
              {tile.value}
            </p>
            <p className="relative mt-2 text-xs font-medium opacity-90">{tile.sub}</p>
          </motion.div>
        );
      })}
    </motion.div>
  );
}

// ─── Podio top 3 ─────────────────────────────────────────────────────────────

function PodiumSection({ entries }: { entries: QuizAttemptRow[] }) {
  const order = [entries[1], entries[0], entries[2]]; // 2°, 1°, 3°
  const heights = ["h-20", "h-28", "h-14"];

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
      className="relative overflow-hidden rounded-3xl border bg-gradient-to-br from-[#1368ce] via-[#1e88e5] to-[#e91e63] p-6 text-white shadow-lg"
    >
      <div className="absolute inset-0 -z-0 opacity-20 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:18px_18px]" />
      <div className="relative flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="h-6 w-6 text-yellow-300" />
          <h2 className="text-lg font-bold">Top 3 del podio</h2>
        </div>
        <Sparkles className="h-5 w-5 text-yellow-200" />
      </div>
      <div className="relative mt-6 flex items-end justify-center gap-3 sm:gap-6">
        {order.map((entry, i) => {
          const position = i === 1 ? 0 : i === 0 ? 1 : 2;
          if (!entry) return <div key={position} className="w-28 sm:w-36" />;
          const podium = PODIUM_COLORS[position];
          return (
            <motion.div
              key={entry.id}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.45,
                delay: 0.2 + position * 0.08,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="flex w-28 flex-col items-center sm:w-36"
            >
              <div className="mb-2 flex flex-col items-center">
                {position === 0 ? (
                  <Crown className="mb-1 h-7 w-7 text-yellow-300 drop-shadow" />
                ) : (
                  <Medal
                    className={cn(
                      "mb-1 h-6 w-6",
                      position === 1 ? "text-slate-200" : "text-orange-300",
                    )}
                  />
                )}
                <p
                  className="max-w-full truncate text-center text-sm font-bold"
                  title={entry.participant_name ?? "—"}
                >
                  {entry.participant_name ?? "—"}
                </p>
                <p className="text-xs font-semibold tabular-nums opacity-90">
                  {entry.score.toLocaleString("es-MX")} pts
                </p>
              </div>
              <div
                className={cn(
                  "flex w-full items-end justify-center rounded-t-xl pb-2 ring-2 ring-white/40",
                  heights[position],
                  podium.bar,
                  podium.text,
                )}
              >
                <span className="text-2xl font-black">{position + 1}</span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </motion.section>
  );
}

// ─── Question card ───────────────────────────────────────────────────────────

interface QuestionCardProps {
  stat: QuizQuestionStats;
  index: number;
  isTrivia: boolean;
  hasResponses: boolean;
}

function QuestionCard({ stat, index, isTrivia, hasResponses }: QuestionCardProps) {
  const totalSelections = stat.options.reduce((sum, o) => sum + o.selections, 0) || 1;
  const correctIdx = stat.options.findIndex((o) => o.isCorrect);
  const correctPct = hasResponses
    ? Math.round((stat.correctCount / Math.max(stat.answeredCount, 1)) * 100)
    : 0;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b bg-muted/30 pb-3">
        <div className="flex flex-wrap items-start gap-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1368ce] to-[#e91e63] text-sm font-extrabold text-white shadow-sm"
            aria-hidden
          >
            {index + 1}
          </span>
          <div className="min-w-0 flex-1">
            <CardTitle className="text-base font-semibold leading-snug">
              {stat.questionText}
            </CardTitle>
            {isTrivia && (
              <p className="mt-1 text-xs text-muted-foreground">
                {stat.correctCount}/{stat.answeredCount} correctas
                {stat.avgResponseMs !== null &&
                  ` · ${(stat.avgResponseMs / 1000).toFixed(1)}s promedio`}
              </p>
            )}
          </div>
          {isTrivia && hasResponses && (
            <div
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold",
                correctIdx >= 0 ? KAHOOT_PALETTE[correctIdx].soft : "bg-muted",
                correctIdx >= 0 ? KAHOOT_PALETTE[correctIdx].text : "text-muted-foreground",
              )}
            >
              <Target className="h-3.5 w-3.5" />
              {correctPct}% acierto
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-2.5 pt-4">
        {stat.options.map((option, i) => {
          const palette = KAHOOT_PALETTE[i % KAHOOT_PALETTE.length];
          const Shape = SHAPE_ICONS[i % SHAPE_ICONS.length];
          const pct = Math.round((option.selections / totalSelections) * 100);
          const isCorrect = option.isCorrect;
          return (
            <div
              key={option.optionId}
              className={cn(
                "relative overflow-hidden rounded-xl border bg-card transition-colors",
                isCorrect ? palette.border : "border-border",
              )}
            >
              <div className="flex items-center gap-3 p-3">
                <span
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white shadow-sm",
                    palette.bg,
                  )}
                  aria-label={SHAPE_LABELS[i % SHAPE_LABELS.length]}
                  title={SHAPE_LABELS[i % SHAPE_LABELS.length]}
                >
                  <Shape className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium leading-snug">{option.optionText}</p>
                    {isCorrect && (
                      <Badge
                        variant="secondary"
                        className="shrink-0 bg-emerald-500/15 text-emerald-700"
                      >
                        Correcta
                      </Badge>
                    )}
                  </div>
                  <div className="relative mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.05 * i }}
                      className={cn("h-full rounded-full", palette.bg)}
                    />
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p
                    className={cn(
                      "text-base font-extrabold tabular-nums leading-none",
                      palette.text,
                    )}
                  >
                    {pct}%
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {option.selections} voto{option.selections === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

// ─── Participants ranking ────────────────────────────────────────────────────

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function ParticipantsRanking({
  attempts,
  isTrivia,
}: {
  attempts: QuizAttemptRow[];
  isTrivia: boolean;
}) {
  if (attempts.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          Aún no hay participantes.
        </CardContent>
      </Card>
    );
  }

  const maxScore = Math.max(...attempts.map((a) => a.score), 1);

  return (
    <Card>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">#</TableHead>
              <TableHead>Participante</TableHead>
              <TableHead>Tipo</TableHead>
              {isTrivia && <TableHead className="min-w-[180px]">Puntos</TableHead>}
              {isTrivia && <TableHead className="w-24 text-right">Correctas</TableHead>}
              <TableHead className="w-44 text-right">Completado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {attempts.map((attempt, index) => {
              const rank = index + 1;
              const scorePct = isTrivia ? (attempt.score / maxScore) * 100 : 0;
              const rankBadge =
                rank === 1
                  ? "bg-gradient-to-br from-[#d89e00] to-[#facc15] text-amber-900"
                  : rank === 2
                    ? "bg-gradient-to-br from-[#64748b] to-[#cbd5e1] text-slate-900"
                    : rank === 3
                      ? "bg-gradient-to-br from-[#c2410c] to-[#fb923c] text-orange-900"
                      : "bg-muted text-muted-foreground";
              return (
                <TableRow key={attempt.id}>
                  <TableCell>
                    <span
                      className={cn(
                        "inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-extrabold shadow-sm",
                        rankBadge,
                      )}
                    >
                      {rank}
                    </span>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium leading-tight">{attempt.participant_name ?? "—"}</p>
                    {attempt.participant_email && (
                      <p className="text-xs text-muted-foreground">{attempt.participant_email}</p>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{attempt.identity}</Badge>
                  </TableCell>
                  {isTrivia && (
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold tabular-nums">
                          {attempt.score.toLocaleString("es-MX")}
                        </span>
                        <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${scorePct}%` }}
                            transition={{
                              duration: 0.6,
                              delay: index * 0.04,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            className={cn(
                              "h-full rounded-full",
                              rank === 1
                                ? "bg-gradient-to-r from-[#d89e00] to-[#facc15]"
                                : rank === 2
                                  ? "bg-gradient-to-r from-[#64748b] to-[#cbd5e1]"
                                  : rank === 3
                                    ? "bg-gradient-to-r from-[#c2410c] to-[#fb923c]"
                                    : "bg-gradient-to-r from-[#1368ce] to-[#3b82f6]",
                            )}
                          />
                        </div>
                      </div>
                    </TableCell>
                  )}
                  {isTrivia && (
                    <TableCell className="text-right tabular-nums text-sm font-semibold">
                      {attempt.correct_count}
                    </TableCell>
                  )}
                  <TableCell className="text-right text-xs text-muted-foreground">
                    {attempt.completed_at
                      ? new Date(attempt.completed_at).toLocaleString("es-MX")
                      : "En progreso"}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
