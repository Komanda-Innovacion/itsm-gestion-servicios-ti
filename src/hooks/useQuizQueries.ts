import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { quizService, SaveQuizGamePayload } from "@/services/quizService";
import { QuizAnswerSubmission, QuizQuestionInput } from "@/types/quiz";

// ---------------- Admin ----------------

export const useQuizGames = () =>
  useQuery({
    queryKey: ["quiz-games"],
    queryFn: () => quizService.listGames(),
  });

export const useQuizGame = (gameId: string | undefined) =>
  useQuery({
    queryKey: ["quiz-game", gameId],
    queryFn: () => quizService.getGameWithQuestions(gameId!),
    enabled: !!gameId,
  });

export const useQuizAdminResults = (gameId: string | undefined) =>
  useQuery({
    queryKey: ["quiz-results", gameId],
    queryFn: () => quizService.getAdminResults(gameId!),
    enabled: !!gameId,
  });

export const useCreateQuizGame = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SaveQuizGamePayload) => quizService.createGame(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["quiz-games"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
};

export const useUpdateQuizGame = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ gameId, payload }: { gameId: string; payload: Partial<SaveQuizGamePayload> }) =>
      quizService.updateGame(gameId, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["quiz-games"] });
      queryClient.invalidateQueries({ queryKey: ["quiz-game", variables.gameId] });
      queryClient.invalidateQueries({ queryKey: ["quiz-results", variables.gameId] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
};

export const useDeleteQuizGame = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (gameId: string) => quizService.deleteGame(gameId),
    onSuccess: () => {
      toast.success("Actividad eliminada");
      queryClient.invalidateQueries({ queryKey: ["quiz-games"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
};

export const useReplaceQuizQuestions = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ gameId, questions }: { gameId: string; questions: QuizQuestionInput[] }) =>
      quizService.replaceQuestions(gameId, questions),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["quiz-game", variables.gameId] });
      queryClient.invalidateQueries({ queryKey: ["quiz-games"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
};

export const usePublishQuizGame = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (gameId: string) => quizService.publishGame(gameId),
    onSuccess: () => {
      toast.success("Actividad publicada");
      queryClient.invalidateQueries({ queryKey: ["quiz-games"] });
      queryClient.invalidateQueries({ queryKey: ["quiz-game"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
};

export const useCloseQuizGame = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (gameId: string) => quizService.closeGame(gameId),
    onSuccess: () => {
      toast.success("Actividad cerrada");
      queryClient.invalidateQueries({ queryKey: ["quiz-games"] });
      queryClient.invalidateQueries({ queryKey: ["quiz-game"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
};

export const useSendQuizInvitations = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ gameId, clientIds }: { gameId: string; clientIds: string[] }) =>
      quizService
        .upsertInvitations(gameId, clientIds)
        .then(() => quizService.sendInvitationEmails(gameId)),
    onSuccess: (result) => {
      if (result.failed > 0) {
        toast.warning(`Enviados: ${result.sent}. Fallidos: ${result.failed}`);
      } else {
        toast.success(`Invitaciones enviadas: ${result.sent}`);
      }
      queryClient.invalidateQueries({ queryKey: ["quiz-results"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
};

// ---------------- Jugadores internos ----------------

export const useMyQuizzes = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-quizzes"],
    queryFn: () => quizService.listForCurrentUser(user!.id),
    enabled: !!user,
  });
};

export const usePlayableQuiz = (gameId: string | undefined) =>
  useQuery({
    queryKey: ["quiz-playable", gameId],
    queryFn: () => quizService.getPlayable(gameId!),
    enabled: !!gameId,
    staleTime: 0,
    gcTime: 0,
  });

export const useStartQuizAttempt = () =>
  useMutation({
    mutationFn: (gameId: string) => quizService.startAttempt(gameId),
    onError: (error: Error) => toast.error(error.message),
  });

export const useCompleteQuizAttempt = () =>
  useMutation({
    mutationFn: ({ attemptId, answers }: { attemptId: string; answers: QuizAnswerSubmission[] }) =>
      quizService.completeAttempt(attemptId, answers),
    onError: (error: Error) => toast.error(error.message),
  });

export const useQuizLeaderboard = (gameId: string | undefined, options?: { enabled?: boolean }) =>
  useQuery({
    queryKey: ["quiz-leaderboard", gameId],
    queryFn: () => quizService.getLeaderboard(gameId!),
    enabled: !!gameId && (options?.enabled ?? true),
  });

// ---------------- Público ----------------

export const usePublicInvitation = (token: string | null) =>
  useQuery({
    queryKey: ["quiz-public-invitation", token],
    queryFn: () => quizService.resolveInvitation(token!),
    enabled: !!token,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });

export const usePublicGenericQuiz = (code: string | null) =>
  useQuery({
    queryKey: ["quiz-public-generic", code],
    queryFn: () => quizService.resolveGeneric(code!),
    enabled: !!code,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });

export const useSubmitInvitationAttempt = () =>
  useMutation({
    mutationFn: ({ token, answers }: { token: string; answers: QuizAnswerSubmission[] }) =>
      quizService.submitInvitationAttempt(token, answers),
    onError: (error: Error) => toast.error(error.message),
  });

export const useSubmitGenericAttempt = () =>
  useMutation({
    mutationFn: ({
      code,
      name,
      email,
      answers,
    }: {
      code: string;
      name: string;
      email: string | null;
      answers: QuizAnswerSubmission[];
    }) => quizService.submitGenericAttempt(code, name, email, answers),
    onError: (error: Error) => toast.error(error.message),
  });

export const usePublicLeaderboard = (gameId: string | undefined, options?: { enabled?: boolean }) =>
  useQuery({
    queryKey: ["quiz-public-leaderboard", gameId],
    queryFn: () => quizService.getPublicLeaderboard(gameId!),
    enabled: !!gameId && (options?.enabled ?? true),
  });
