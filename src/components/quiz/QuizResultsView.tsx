import React from "react";
import { CheckCircle2, XCircle, Award } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { QuizOptionButton } from "./QuizOptionButton";
import { QuizLeaderboard } from "./QuizLeaderboard";
import type { QuizAttemptResult, QuizLeaderboardPayload, QuizGameType } from "@/types/quiz";

interface QuizResultsViewProps {
  result: QuizAttemptResult;
  gameType: QuizGameType;
  leaderboard?: QuizLeaderboardPayload;
  isLoadingLeaderboard?: boolean;
}

export const QuizResultsView: React.FC<QuizResultsViewProps> = ({
  result,
  gameType,
  leaderboard,
  isLoadingLeaderboard,
}) => {
  const isTrivia = gameType === "trivia";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-8 text-center text-white">
          <Award className="mx-auto mb-2 h-10 w-10" />
          <p className="text-sm uppercase tracking-wide opacity-90">
            {isTrivia ? "Tu puntaje" : "¡Respuestas enviadas!"}
          </p>
          {isTrivia && <p className="text-5xl font-extrabold tabular-nums">{result.score}</p>}
          {isTrivia && (
            <p className="mt-1 text-sm opacity-90">
              {result.correctCount} de {result.totalQuestions} correctas
            </p>
          )}
          {result.showLeaderboard && isTrivia && (
            <Badge variant="secondary" className="mt-3">
              Posición {result.rank} de {result.totalParticipants}
            </Badge>
          )}
        </div>
      </Card>

      {leaderboard && (
        <QuizLeaderboard data={leaderboard} isLoading={isLoadingLeaderboard} compact />
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Revisión de respuestas</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {result.review.map((item, index) => (
            <div key={item.questionId}>
              <div className="mb-3 flex items-start gap-2">
                {gameType === "encuesta" ? (
                  <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-primary" />
                ) : item.isCorrect ? (
                  <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-emerald-500" />
                ) : (
                  <XCircle className="mt-1 h-5 w-5 shrink-0 text-red-500" />
                )}
                <div>
                  <p className="font-medium">
                    {index + 1}. {item.questionText}
                  </p>
                  {item.imageUrl && (
                    <img
                      src={item.imageUrl}
                      alt=""
                      loading="lazy"
                      className="mt-1.5 h-16 w-24 rounded-md border object-contain"
                    />
                  )}
                  {item.isCorrect !== null && (
                    <p className="text-sm text-muted-foreground">
                      {item.isCorrect ? `Correcta · +${item.earnedPoints} pts` : "Incorrecta"}
                    </p>
                  )}
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {item.options.map((option, optionIndex) => (
                  <QuizOptionButton
                    key={option.id}
                    index={optionIndex}
                    text={option.optionText}
                    disabled
                    showState={gameType === "trivia"}
                    correct={gameType === "trivia" && option.id === item.correctOptionId}
                    incorrect={
                      gameType === "trivia" &&
                      option.id === item.selectedOptionId &&
                      option.id !== item.correctOptionId
                    }
                    selected={option.id === item.selectedOptionId}
                  />
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
};
