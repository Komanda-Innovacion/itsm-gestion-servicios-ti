// Tipos del módulo de Trivias y Encuestas
// Nota: database.ts es generado por Supabase y no debe editarse manualmente;
// este módulo define sus propios tipos siguiendo el patrón de features recientes.

export type QuizGameType = "trivia" | "encuesta";
export type QuizGameStatus = "draft" | "published" | "closed";
export type QuizAudience = "all" | "internal" | "clients";
export type QuizQuestionType = "multiple_choice" | "true_false";

export interface QuizGame {
  id: string;
  title: string;
  description: string | null;
  game_type: QuizGameType;
  status: QuizGameStatus;
  audience: QuizAudience;
  time_per_question: number;
  randomize_questions: boolean;
  show_leaderboard: boolean;
  enable_generic_link: boolean;
  access_code: string | null;
  closes_at: string | null;
  created_by: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuizQuestionInput {
  id?: string;
  question_text: string;
  question_type: QuizQuestionType;
  image_url: string | null;
  order_index: number;
  points: number;
  time_limit: number | null;
  options: QuizOptionInput[];
}

export interface QuizOptionInput {
  id?: string;
  option_text: string;
  is_correct: boolean;
  order_index: number;
}

export interface QuizGameWithQuestions extends QuizGame {
  questions: QuizQuestionInput[];
}

// Payload jugable (sin is_correct)
export interface PlayableOption {
  id: string;
  optionText: string;
}

export interface PlayableQuestion {
  id: string;
  questionText: string;
  questionType: QuizQuestionType;
  imageUrl?: string | null;
  points: number;
  timeLimit: number | null;
  options: PlayableOption[];
}

export interface QuizPlayablePayload {
  game: QuizGame;
  questions: PlayableQuestion[];
}

export interface QuizAnswerSubmission {
  questionId: string;
  optionId: string;
  responseMs: number;
}

export interface QuizReviewItem {
  questionId: string;
  questionText: string;
  imageUrl?: string | null;
  selectedOptionId: string;
  correctOptionId: string | null;
  isCorrect: boolean | null;
  earnedPoints: number;
  options: (PlayableOption & { isCorrect: boolean })[];
}

export interface QuizAttemptResult {
  score: number;
  correctCount: number;
  totalQuestions: number;
  rank: number;
  totalParticipants: number;
  showLeaderboard: boolean;
  review: QuizReviewItem[];
}

export interface QuizLeaderboardEntry {
  name: string | null;
  score: number;
  completed_at: string;
}

export interface QuizLeaderboardPayload {
  enabled: boolean;
  entries: QuizLeaderboardEntry[];
  totalParticipants: number;
}

export interface PublicQuizInvitationPayload {
  alreadyCompleted: boolean;
  invitationId?: string;
  participantName?: string | null;
  game?: QuizGame;
  questions?: PlayableQuestion[];
}

export interface PublicQuizGenericPayload {
  game: QuizGame;
  questions: PlayableQuestion[];
}

export interface QuizInvitation {
  invitationId: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  token: string;
  emailedAt: string | null;
  completedAt: string | null;
}

export interface QuizQuestionStats {
  questionId: string;
  order: number;
  questionText: string;
  points: number;
  answeredCount: number;
  correctCount: number;
  avgResponseMs: number | null;
  options: {
    optionId: string;
    optionText: string;
    isCorrect: boolean;
    selections: number;
  }[];
}

export interface QuizAttemptRow {
  id: string;
  score: number;
  correct_count: number;
  started_at: string;
  completed_at: string | null;
  participant_name: string | null;
  participant_email: string | null;
  identity: "usuario" | "cliente" | "externo";
}

export interface QuizAdminResults {
  game: QuizGame;
  attempts: QuizAttemptRow[];
  questionStats: QuizQuestionStats[];
  invitations: QuizInvitation[];
}

// Formularios / UI

export const QUIZ_AUDIENCE_LABELS: Record<QuizAudience, string> = {
  all: "Todos (internos y clientes)",
  internal: "Solo personal interno",
  clients: "Solo clientes",
};

export const QUIZ_STATUS_LABELS: Record<QuizGameStatus, string> = {
  draft: "Borrador",
  published: "Publicada",
  closed: "Cerrada",
};

export const QUIZ_TYPE_LABELS: Record<QuizGameType, string> = {
  trivia: "Trivia",
  encuesta: "Encuesta",
};

// Colores/formas estilo Kahoot para las opciones
export const QUIZ_OPTION_STYLES = [
  { shape: "triangle", color: "bg-red-500 hover:bg-red-600", label: "Triángulo rojo" },
  { shape: "diamond", color: "bg-blue-500 hover:bg-blue-600", label: "Rombo azul" },
  { shape: "circle", color: "bg-amber-500 hover:bg-amber-600", label: "Círculo amarillo" },
  { shape: "square", color: "bg-emerald-500 hover:bg-emerald-600", label: "Cuadrado verde" },
] as const;

/** Puntaje estimado de una respuesta correcta (espejo de la fórmula del RPC). */
export function computeEarnedPoints(
  questionPoints: number,
  responseMs: number,
  limitMs: number,
): number {
  if (limitMs <= 0) return Math.round(questionPoints * 0.5);
  const capped = Math.max(0, Math.min(responseMs, limitMs));
  return Math.round(questionPoints * (0.5 + 0.5 * (1 - capped / limitMs)));
}
