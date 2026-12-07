import React from "react";
import { Trophy, Medal } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { QuizLeaderboardPayload } from "@/types/quiz";

interface QuizLeaderboardProps {
  data: QuizLeaderboardPayload | undefined;
  isLoading?: boolean;
  title?: string;
  compact?: boolean;
}

const PODIUM_STYLES = [
  "h-24 bg-gradient-to-t from-amber-400 to-amber-300 text-amber-950",
  "h-16 bg-gradient-to-t from-slate-300 to-slate-200 text-slate-700",
  "h-12 bg-gradient-to-t from-orange-400 to-orange-300 text-orange-950",
];

const PodiumIcon = ({ position }: { position: number }) => {
  if (position === 1) return <Trophy className="mb-1 h-6 w-6" />;
  if (position <= 3) return <Medal className="mb-1 h-5 w-5" />;
  return <span className="text-sm font-bold">{position}</span>;
};

export const QuizLeaderboard: React.FC<QuizLeaderboardProps> = ({
  data,
  isLoading,
  title = "Leaderboard",
  compact = false,
}) => {
  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-muted-foreground">
          Cargando leaderboard…
        </CardContent>
      </Card>
    );
  }

  if (!data || !data.enabled) return null;

  const top3 = data.entries.slice(0, 3);
  const rest = data.entries.slice(3);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Trophy className="h-5 w-5 text-amber-500" />
          {title}
          <span className="ml-auto text-sm font-normal text-muted-foreground">
            {data.totalParticipants} participante{data.totalParticipants === 1 ? "" : "s"}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {data.entries.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground">Aún no hay participantes.</p>
        ) : (
          <>
            {!compact && (
              <div className="flex items-end justify-center gap-2 pt-2">
                {[top3[1], top3[0], top3[2]].map((entry, i) => {
                  const position = i === 1 ? 0 : i === 0 ? 1 : 2;
                  return (
                    <div key={position} className="flex w-28 flex-col items-center">
                      <PodiumIcon position={position + 1} />
                      <p className="max-w-full truncate text-center text-sm font-semibold">
                        {entry?.name ?? "—"}
                      </p>
                      <p className="text-xs text-muted-foreground">{entry?.score ?? ""} pts</p>
                      <div
                        className={cn("mt-1 w-full rounded-t-lg", PODIUM_STYLES[position])}
                        aria-hidden
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {(rest.length > 0 || (compact && data.entries.length > 0)) && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-14">#</TableHead>
                    <TableHead>Participante</TableHead>
                    <TableHead className="text-right">Puntos</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(compact ? data.entries.slice(0, 10) : rest).map((entry, i) => {
                    const position = compact ? i + 1 : i + 4;
                    return (
                      <TableRow key={`${entry.name}-${position}`}>
                        <TableCell className="font-medium">{position}</TableCell>
                        <TableCell>{entry.name ?? "—"}</TableCell>
                        <TableCell className="text-right tabular-nums">{entry.score}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};
