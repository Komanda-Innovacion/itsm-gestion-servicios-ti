import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Pencil,
  Trash2,
  BarChart3,
  Mail,
  Copy,
  CheckCircle2,
  Lock,
  Sparkles,
  Trophy,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  useQuizGames,
  useDeleteQuizGame,
  usePublishQuizGame,
  useCloseQuizGame,
} from "@/hooks/useQuizQueries";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { QUIZ_STATUS_LABELS, QUIZ_TYPE_LABELS, QuizGameStatus } from "@/types/quiz";

const STATUS_COLORS: Record<QuizGameStatus, string> = {
  draft: "bg-slate-400/15 text-slate-600 border-slate-300",
  published: "bg-[#26890c]/15 text-[#26890c] border-[#26890c]/30",
  closed: "bg-[#d89e00]/15 text-[#d89e00] border-[#d89e00]/30",
};

const TYPE_COLORS: Record<string, string> = {
  trivia: "bg-[#e21b3c]/10 text-[#e21b3c] border-[#e21b3c]/20",
  encuesta: "bg-[#1368ce]/10 text-[#1368ce] border-[#1368ce]/20",
};

export default function QuizGamesAdmin() {
  const { data: games = [], isLoading } = useQuizGames();
  const deleteMutation = useDeleteQuizGame();
  const publishMutation = usePublishQuizGame();
  const closeMutation = useCloseQuizGame();
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const handleCopyLink = async (code: string | null) => {
    if (!code) return;
    const url = `${window.location.origin}/trivia-publica?c=${code}`;
    await navigator.clipboard.writeText(url);
    toast.success("Link copiado al portapapeles");
  };

  return (
    <div className="container mx-auto max-w-6xl space-y-8 py-6">
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1368ce] via-[#1e88e5] to-[#e91e63] px-8 py-8 text-white shadow-xl"
      >
        <div
          className="absolute inset-0 -z-0 opacity-20 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:20px_20px]"
          aria-hidden
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 shadow-lg backdrop-blur-sm">
              <Trophy className="h-7 w-7 text-yellow-300" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight">Gestión de Trivias</h1>
              <p className="mt-0.5 text-white/80 text-sm">
                Crea y administra actividades para el personal y los clientes.
              </p>
            </div>
          </div>
          <Button
            asChild
            className="shrink-0 bg-white font-bold text-[#e91e63] shadow-lg hover:bg-white/90 hover:text-[#e91e63]"
          >
            <Link to="/gestion/trivias/nueva">
              <Sparkles className="mr-2 h-4 w-4" />
              Nueva actividad
            </Link>
          </Button>
        </div>
      </motion.div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <p className="py-12 text-center text-sm text-muted-foreground">Cargando…</p>
          ) : games.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No hay actividades todavía. Crea la primera.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Actividad</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Preguntas</TableHead>
                  <TableHead>Participantes</TableHead>
                  <TableHead>Promedio</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {games.map((game) => (
                  <TableRow key={game.id}>
                    <TableCell>
                      <p className="font-medium">{game.title}</p>
                      <p className="text-xs text-muted-foreground">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold",
                            TYPE_COLORS[game.game_type],
                          )}
                        >
                          {QUIZ_TYPE_LABELS[game.game_type]}
                        </span>
                        {game.access_code && (
                          <>
                            {" · Código: "}
                            <span className="font-mono">{game.access_code}</span>
                          </>
                        )}
                      </p>
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold",
                          STATUS_COLORS[game.status],
                        )}
                      >
                        {QUIZ_STATUS_LABELS[game.status]}
                      </span>
                    </TableCell>
                    <TableCell className="tabular-nums">{game.questionCount}</TableCell>
                    <TableCell className="tabular-nums">{game.participantCount}</TableCell>
                    <TableCell className="tabular-nums">
                      {game.avgScore !== null ? `${game.avgScore} pts` : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {game.status === "draft" && (
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Publicar"
                            disabled={publishMutation.isPending}
                            onClick={() => publishMutation.mutate(game.id)}
                          >
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          </Button>
                        )}
                        {game.status === "published" && (
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Cerrar actividad"
                            disabled={closeMutation.isPending}
                            onClick={() => closeMutation.mutate(game.id)}
                          >
                            <Lock className="h-4 w-4 text-amber-600" />
                          </Button>
                        )}
                        {game.enable_generic_link && game.access_code && (
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Copiar link genérico"
                            onClick={() => handleCopyLink(game.access_code)}
                          >
                            <Copy className="h-4 w-4" />
                          </Button>
                        )}
                        {game.audience !== "internal" && (
                          <Button
                            asChild
                            size="icon"
                            variant="ghost"
                            title="Invitar clientes por correo"
                          >
                            <Link to={`/gestion/trivias/${game.id}/resultados?invitar=1`}>
                              <Mail className="h-4 w-4" />
                            </Link>
                          </Button>
                        )}
                        <Button asChild size="icon" variant="ghost" title="Resultados">
                          <Link to={`/gestion/trivias/${game.id}/resultados`}>
                            <BarChart3 className="h-4 w-4" />
                          </Link>
                        </Button>
                        <Button asChild size="icon" variant="ghost" title="Editar">
                          <Link to={`/gestion/trivias/${game.id}/editar`}>
                            <Pencil className="h-4 w-4" />
                          </Link>
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Eliminar"
                          onClick={() => setDeleteId(game.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar esta actividad?</AlertDialogTitle>
            <AlertDialogDescription>
              Se borrarán sus preguntas, respuestas e invitaciones. Esta acción no se puede
              deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (deleteId) deleteMutation.mutate(deleteId);
                setDeleteId(null);
              }}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
