import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  PlayCircle,
  CheckCircle2,
  Clock,
  Sparkles,
  Triangle,
  Diamond,
  Circle,
  Square,
  Zap,
  Trophy,
} from "lucide-react";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMyQuizzes } from "@/hooks/useQuizQueries";
import { cn } from "@/lib/utils";

const KAHOOT_COLORS = [
  { gradient: "from-[#e21b3c] to-[#ff4d6d]", text: "text-[#e21b3c]", shape: Triangle },
  { gradient: "from-[#1368ce] to-[#3b82f6]", text: "text-[#1368ce]", shape: Diamond },
  { gradient: "from-[#d89e00] to-[#fbbf24]", text: "text-[#d89e00]", shape: Circle },
  { gradient: "from-[#26890c] to-[#4ade80]", text: "text-[#26890c]", shape: Square },
];

export default function MyQuizzes() {
  const { data: games = [], isLoading } = useMyQuizzes();

  const available = games.filter((g) => g.status === "published");
  const finished = games.filter((g) => g.myAttempt?.completedAt || g.status === "closed");

  return (
    <div className="container mx-auto max-w-5xl space-y-8 py-6">
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1368ce] via-[#1e88e5] to-[#e91e63] px-8 py-10 text-white shadow-xl"
      >
        <div
          className="absolute inset-0 -z-0 opacity-20 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:20px_20px]"
          aria-hidden
        />
        <div className="relative flex flex-col items-center text-center sm:items-start sm:text-left">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 shadow-lg backdrop-blur-sm">
            <Trophy className="h-8 w-8 text-yellow-300" />
          </div>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Trivias y Encuestas</h1>
          <p className="mt-2 max-w-lg text-white/90">
            Participa en las actividades activas de la organización. ¡Elige una y demuestra lo que
            sabes!
          </p>
          {available.length > 0 && (
            <div className="mt-5 flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold">
              <Zap className="h-4 w-4 text-yellow-300" />
              {available.length} actividad{available.length === 1 ? "" : "es"} disponible
              {available.length === 1 ? "" : "s"}
            </div>
          )}
        </div>
      </motion.div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-48 rounded-2xl" />
          ))}
        </div>
      ) : (
        <>
          <section className="space-y-4">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Sparkles className="h-5 w-5 text-[#e21b3c]" />
              Disponibles
            </h2>
            {available.length === 0 ? (
              <div className="relative overflow-hidden rounded-2xl border-2 border-dashed border-muted bg-muted/20 py-16 text-center">
                <div className="text-5xl">
                  <span role="img" aria-hidden>
                    🎉
                  </span>
                </div>
                <p className="mt-3 font-semibold text-muted-foreground">
                  No hay actividades activas por ahora
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Vuelve pronto, seguro hay algo nuevo en camino.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {available.map((game, i) => {
                  const alreadyDone = !!game.myAttempt?.completedAt;
                  const colorIdx = i % KAHOOT_COLORS.length;
                  const color = KAHOOT_COLORS[colorIdx];
                  const Shape = color.shape;
                  return (
                    <motion.div
                      key={game.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.45,
                        delay: i * 0.06,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                    >
                      <Card className="group relative overflow-hidden border-0 shadow-md transition-shadow hover:shadow-lg">
                        <div
                          className={cn(
                            "flex items-center gap-3 bg-gradient-to-br px-5 py-4 text-white",
                            color.gradient,
                          )}
                        >
                          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/20 shadow-sm backdrop-blur-sm">
                            <Shape className="h-6 w-6" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <CardTitle className="truncate text-base font-bold leading-tight text-white">
                              {game.title}
                            </CardTitle>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2 py-0.5 text-[11px] font-semibold backdrop-blur-sm">
                                <Clock className="h-3 w-3" />
                                {game.time_per_question}s
                              </span>
                            </div>
                          </div>
                        </div>
                        <CardContent className="bg-card pb-3 pt-3">
                          <p className="line-clamp-2 text-sm text-muted-foreground">
                            {game.description ?? "Sin descripción."}
                          </p>
                        </CardContent>
                        <CardFooter className="bg-card pt-0">
                          {alreadyDone ? (
                            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-600">
                              <CheckCircle2 className="h-4 w-4" />
                              Completada · {game.myAttempt?.score} pts
                            </div>
                          ) : (
                            <Button
                              asChild
                              className={cn(
                                "w-full font-bold shadow-md transition-transform hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0",
                                color.gradient,
                              )}
                            >
                              <Link to={`/trivias/${game.id}/jugar`}>
                                <PlayCircle className="mr-2 h-4 w-4" />
                                ¡Participar!
                              </Link>
                            </Button>
                          )}
                        </CardFooter>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </section>

          {finished.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-lg font-bold text-muted-foreground">
                <CheckCircle2 className="h-5 w-5" />
                Historial
              </h2>
              <div className="space-y-2">
                {finished.map((game) => {
                  const isTrivia = game.game_type === "trivia";
                  const color = KAHOOT_COLORS[0];
                  return (
                    <Card key={game.id} className="overflow-hidden">
                      <CardContent className="flex items-center gap-3 py-3">
                        <span
                          className={cn(
                            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm",
                            isTrivia ? "bg-[#e21b3c]" : "bg-[#1368ce]",
                          )}
                        >
                          {isTrivia ? (
                            <Trophy className="h-5 w-5" />
                          ) : (
                            <CheckCircle2 className="h-5 w-5" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{game.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {isTrivia ? "Trivia" : "Encuesta"}
                            {game.status === "closed" ? " · Cerrada" : ""}
                            {game.myAttempt?.completedAt &&
                              ` · ${new Date(game.myAttempt.completedAt).toLocaleDateString("es-MX")}`}
                          </p>
                        </div>
                        {isTrivia && game.myAttempt?.completedAt && (
                          <span
                            className={cn(
                              "shrink-0 rounded-full px-3 py-1 text-sm font-extrabold text-white",
                              color.gradient,
                            )}
                          >
                            {game.myAttempt.score} pts
                          </span>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
