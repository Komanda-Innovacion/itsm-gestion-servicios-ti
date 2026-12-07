import { supabase } from "@/integrations/supabase/client";
import {
  QuizAdminResults,
  QuizAnswerSubmission,
  QuizAttemptResult,
  QuizGame,
  QuizGameType,
  QuizAudience,
  QuizGameWithQuestions,
  QuizLeaderboardPayload,
  QuizPlayablePayload,
  PublicQuizGenericPayload,
  PublicQuizInvitationPayload,
  QuizQuestionInput,
} from "@/types/quiz";

const ACCESS_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const QUIZ_IMAGES_BUCKET = "quiz-images";
export const QUIZ_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const QUIZ_IMAGE_ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/** Extrae el path en Storage de una URL pública del bucket quiz-images. */
function extractImagePath(url: string): string | null {
  const marker = `/storage/v1/object/public/${QUIZ_IMAGES_BUCKET}/`;
  const index = url.indexOf(marker);
  if (index === -1) return null;
  return url.slice(index + marker.length);
}

/** Valida tipo y tamaño de imagen de pregunta; devuelve mensaje de error o null. */
export function validateQuizImage(file: File): string | null {
  if (!QUIZ_IMAGE_ALLOWED_TYPES.includes(file.type)) {
    return "Formato no permitido. Usa JPG, PNG, WEBP o GIF.";
  }
  if (file.size > QUIZ_IMAGE_MAX_BYTES) {
    return "La imagen debe pesar menos de 5 MB.";
  }
  return null;
}

/**
 * Una pregunta puede persistirse solo si respeta los CHECK de BD:
 * texto de 3-500 caracteres y al menos 2 opciones con contenido.
 */
export function isQuestionComplete(q: QuizQuestionInput): boolean {
  if (q.question_text.trim().length < 3) return false;
  const filledOptions = q.options.filter((o) => o.option_text.trim().length > 0);
  return filledOptions.length >= 2;
}

/**
 * Filtra y limpia las preguntas listas para guardar. Las incompletas
 * (en captura) se omiten para no violar los constraints; permanecen
 * en el estado local hasta que el usuario las termine.
 */
export function sanitizeQuestions(questions: QuizQuestionInput[]): {
  ready: QuizQuestionInput[];
  skipped: number;
} {
  const ready = questions.filter(isQuestionComplete).map((q) => ({
    ...q,
    question_text: q.question_text.trim(),
    options: q.options
      .filter((o) => o.option_text.trim().length > 0)
      .map((o) => ({ ...o, option_text: o.option_text.trim() })),
  }));
  return { ready, skipped: questions.length - ready.length };
}

function generateAccessCode(): string {
  let code = "";
  const values = crypto.getRandomValues(new Uint32Array(6));
  for (let i = 0; i < 6; i++) {
    code += ACCESS_CODE_ALPHABET[values[i] % ACCESS_CODE_ALPHABET.length];
  }
  return code;
}

function translateError(error: { message?: string }): Error {
  const message = error?.message ?? "";
  if (message.includes("YA_PARTICIPASTE")) {
    return new Error("Ya participaste en esta actividad.");
  }
  if (message.includes("JUEGO_NO_DISPONIBLE")) {
    return new Error("Esta actividad ya no está disponible.");
  }
  if (message.includes("JUEGO_NO_ENCONTRADO") || message.includes("LINK_INVALIDO")) {
    return new Error("El enlace no es válido o la actividad ya no existe.");
  }
  if (message.includes("CODIGO_INVALIDO")) {
    return new Error("Código inválido. Verifica e intenta de nuevo.");
  }
  if (message.includes("NOMBRE_INVALIDO")) {
    return new Error("Ingresa un nombre válido (2 a 80 caracteres).");
  }
  if (message.includes("EMAIL_INVALIDO")) {
    return new Error("Ingresa un correo electrónico válido.");
  }
  if (message.includes("RESPUESTAS_INCOMPLETAS")) {
    return new Error("Faltan respuestas por enviar.");
  }
  if (message.includes("NO_AUTENTICADO")) {
    return new Error("Debes iniciar sesión para continuar.");
  }
  if (message.includes("NO_AUTORIZADO")) {
    return new Error("No tienes permisos para esta acción.");
  }
  return new Error(message || "Ocurrió un error inesperado.");
}

/** Llama a RPCs aún no presentes en los tipos generados de Supabase. */
async function callRpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  // Se castea el cliente (no el método) para conservar el binding de `this`;
  // extraer supabase.rpc a una variable suelta rompe `this.rest` interno.
  const client = supabase as unknown as {
    rpc: (
      name: string,
      params?: Record<string, unknown>,
    ) => PromiseLike<{ data: T | null; error: { message?: string } | null }>;
  };
  const { data, error } = await client.rpc(fn, args);
  if (error) throw translateError(error);
  return data as T;
}

export interface QuizGameListItem extends QuizGame {
  questionCount: number;
  participantCount: number;
  avgScore: number | null;
}

export interface MyQuizGameItem extends QuizGame {
  myAttempt: {
    id: string;
    score: number;
    completedAt: string | null;
  } | null;
}

export interface SaveQuizGamePayload {
  title: string;
  description: string | null;
  game_type: QuizGameType;
  audience: QuizAudience;
  time_per_question: number;
  randomize_questions: boolean;
  show_leaderboard: boolean;
  enable_generic_link: boolean;
  closes_at: string | null;
}

interface RawQuestionRow {
  id: string;
  question_text: string;
  question_type: QuizQuestionInput["question_type"];
  image_url: string | null;
  order_index: number;
  points: number;
  time_limit: number | null;
  quiz_options?: RawOptionRow[];
}

interface RawOptionRow {
  id: string;
  option_text: string;
  is_correct: boolean;
  order_index: number;
}

export const quizService = {
  // ---------------- Admin ----------------

  async listGames(): Promise<QuizGameListItem[]> {
    const { data, error } = await supabase
      .from("quiz_games" as any)
      .select(
        "*, quiz_questions(id), quiz_attempts(score, completed_at, user_id, client_id, participant_name)",
      )
      .order("created_at", { ascending: false });

    if (error) throw translateError(error);

    return ((data ?? []) as unknown as Record<string, unknown>[]).map((row) => {
      const attempts = (row.quiz_attempts ?? []) as {
        score: number;
        completed_at: string | null;
      }[];
      const questions = (row.quiz_questions ?? []) as unknown[];
      const completed = attempts.filter((a) => a.completed_at !== null);
      return {
        ...(row as unknown as QuizGame),
        questionCount: questions.length,
        participantCount: completed.length,
        avgScore:
          completed.length > 0
            ? Math.round(completed.reduce((sum, a) => sum + a.score, 0) / completed.length)
            : null,
        quiz_questions: undefined,
        quiz_attempts: undefined,
      } as QuizGameListItem & Record<string, unknown>;
    });
  },

  async getGameWithQuestions(gameId: string): Promise<QuizGameWithQuestions> {
    const { data: game, error: gameError } = await supabase
      .from("quiz_games" as any)
      .select("*")
      .eq("id", gameId)
      .single();
    if (gameError) throw translateError(gameError);

    const { data: questions, error: questionsError } = await supabase
      .from("quiz_questions" as any)
      .select("*, quiz_options(*)")
      .eq("game_id", gameId)
      .order("order_index");

    if (questionsError) throw translateError(questionsError);

    const rawQuestions = (questions ?? []) as unknown as RawQuestionRow[];

    return {
      ...(game as unknown as QuizGame),
      questions: rawQuestions.map((q) => ({
        id: q.id,
        question_text: q.question_text,
        question_type: q.question_type,
        image_url: q.image_url ?? null,
        order_index: q.order_index,
        points: q.points,
        time_limit: q.time_limit,
        options: (q.quiz_options ?? [])
          .slice()
          .sort((a, b) => a.order_index - b.order_index)
          .map((o) => ({
            id: o.id,
            option_text: o.option_text,
            is_correct: o.is_correct,
            order_index: o.order_index,
          })),
      })),
    };
  },

  async createGame(payload: SaveQuizGamePayload): Promise<QuizGame> {
    const { data: profileData } = await supabase.auth.getUser();

    for (let attempt = 0; attempt < 5; attempt++) {
      const { data, error } = await supabase
        .from("quiz_games" as any)
        .insert({
          ...payload,
          access_code: generateAccessCode(),
          created_by: profileData.user?.id ?? null,
        })
        .select("*")
        .single();

      if (!error) return data as unknown as QuizGame;
      if ((error as { code?: string }).code !== "23505") throw translateError(error);
    }
    throw new Error("No se pudo generar un código único, intenta de nuevo.");
  },

  async updateGame(gameId: string, payload: Partial<SaveQuizGamePayload>): Promise<void> {
    const { error } = await supabase
      .from("quiz_games" as any)
      .update(payload)
      .eq("id", gameId);
    if (error) throw translateError(error);
  },

  async deleteGame(gameId: string): Promise<void> {
    await this.cleanupOrphanImages(gameId, []);
    const { error } = await supabase
      .from("quiz_games" as any)
      .delete()
      .eq("id", gameId);
    if (error) throw translateError(error);
  },

  /** Sube la imagen de una pregunta y devuelve su URL pública. */
  async uploadQuestionImage(file: File): Promise<string> {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(QUIZ_IMAGES_BUCKET).upload(path, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type,
    });
    if (error) throw new Error(`No se pudo subir la imagen: ${error.message}`);
    return supabase.storage.from(QUIZ_IMAGES_BUCKET).getPublicUrl(path).data.publicUrl;
  },

  /** Elimina imágenes del bucket (best-effort, ignora errores). */
  async removeImagesByUrls(urls: string[]): Promise<void> {
    const paths = urls.map(extractImagePath).filter((p): p is string => p !== null);
    if (paths.length === 0) return;
    await supabase.storage.from(QUIZ_IMAGES_BUCKET).remove(paths);
  },

  /**
   * Elimina del bucket las imágenes de un juego que ya no están en
   * `keptUrls` (o todas si se pasa vacío). Best-effort.
   */
  async cleanupOrphanImages(gameId: string, keptUrls: string[]): Promise<void> {
    try {
      const { data } = await supabase
        .from("quiz_questions" as any)
        .select("image_url")
        .eq("game_id", gameId);
      const oldUrls = ((data ?? []) as unknown as { image_url: string | null }[])
        .map((r) => r.image_url)
        .filter((u): u is string => u !== null && !keptUrls.includes(u));
      await this.removeImagesByUrls(oldUrls);
    } catch {
      /* limpieza best-effort */
    }
  },

  async publishGame(gameId: string): Promise<void> {
    const game = await this.getGameWithQuestions(gameId);
    if (game.questions.length === 0) {
      throw new Error("Agrega al menos una pregunta antes de publicar.");
    }
    const hasInvalidTriviaQuestion =
      game.game_type === "trivia" &&
      game.questions.some((q) => q.options.filter((o) => o.is_correct).length !== 1);
    if (hasInvalidTriviaQuestion) {
      throw new Error("Cada pregunta debe tener exactamente una respuesta correcta.");
    }

    const { error } = await supabase
      .from("quiz_games" as any)
      .update({ status: "published", published_at: new Date().toISOString() })
      .eq("id", gameId);
    if (error) throw translateError(error);
  },

  async closeGame(gameId: string): Promise<void> {
    await this.updateGame(gameId, { status: "closed" });
  },

  /** Reemplaza el set completo de preguntas/opciones del juego.
   *  Usa UPSERT para preservar IDs existentes (y con ellos las respuestas
   *  de participantes vía FK ON DELETE CASCADE). Solo elimina las preguntas
   *  que el admin removió. */
  async replaceQuestions(gameId: string, questions: QuizQuestionInput[]): Promise<void> {
    await this.cleanupOrphanImages(
      gameId,
      questions.map((q) => q.image_url).filter((u): u is string => u !== null),
    );

    const keptIds: string[] = [];

    // UPSERT cada pregunta — si el ID ya existe en BD (pregunta previa) se
    // actualiza; si es nuevo (recién creada) se inserta con ese UUID.
    for (let index = 0; index < questions.length; index++) {
      const q = questions[index];
      const { data: upserted, error: qError } = await supabase
        .from("quiz_questions" as any)
        .upsert(
          {
            id: q.id,
            game_id: gameId,
            question_text: q.question_text.trim(),
            question_type: q.question_type,
            image_url: q.image_url ?? null,
            order_index: index,
            points: q.points,
            time_limit: q.time_limit,
          },
          { onConflict: "id" },
        )
        .select("id")
        .single();
      if (qError) throw translateError(qError);

      const questionId = (upserted as unknown as { id: string }).id;
      keptIds.push(questionId);

      // Borra y reinserta opciones (las respuestas apuntan a opciones con
      // ON DELETE SET NULL, así que perder referencias no rompe historial).
      await supabase
        .from("quiz_options" as any)
        .delete()
        .eq("question_id", questionId);

      const optionsToInsert = (q.options ?? []).map((o, optionIndex) => ({
        question_id: questionId,
        option_text: o.option_text.trim(),
        is_correct: o.is_correct,
        order_index: optionIndex,
      }));
      if (optionsToInsert.length > 0) {
        const { error: oError } = await supabase
          .from("quiz_options" as any)
          .insert(optionsToInsert);
        if (oError) throw translateError(oError);
      }
    }

    // Elimina preguntas que ya no están en la lista del admin
    if (keptIds.length > 0) {
      await supabase
        .from("quiz_questions" as any)
        .delete()
        .eq("game_id", gameId)
        .not("id", "in", `(${keptIds.join(",")})`);
    }
  },

  async getAdminResults(gameId: string): Promise<QuizAdminResults> {
    return callRpc<QuizAdminResults>("quiz_admin_results", {
      p_game_id: gameId,
    });
  },

  async upsertInvitations(gameId: string, clientIds: string[]): Promise<number> {
    if (clientIds.length === 0) return 0;
    const rows = clientIds.map((clientId) => ({ game_id: gameId, client_id: clientId }));
    const { data, error } = await supabase
      .from("quiz_client_invitations" as any)
      .upsert(rows, { onConflict: "game_id,client_id", ignoreDuplicates: true })
      .select("id");
    if (error) throw translateError(error);
    return data?.length ?? 0;
  },

  async sendInvitationEmails(gameId: string): Promise<{ sent: number; failed: number }> {
    const { data, error } = await supabase.functions.invoke("send-quiz-invitation", {
      body: { gameId },
    });
    if (error) throw new Error("No se pudo enviar la invitación por correo.");
    return data as { sent: number; failed: number };
  },

  // ---------------- Jugadores internos ----------------

  async listForCurrentUser(userId: string): Promise<MyQuizGameItem[]> {
    const { data, error } = await supabase
      .from("quiz_games" as any)
      .select("*, quiz_attempts!left(id, score, completed_at, started_at, user_id)")
      .in("status", ["published", "closed"])
      .neq("audience", "clients")
      .eq("quiz_attempts.user_id", userId)
      .order("published_at", { ascending: false, nullsFirst: false });

    if (error) throw translateError(error);

    return ((data ?? []) as unknown as Record<string, unknown>[]).map((row) => {
      const attempts = (row.quiz_attempts ?? []) as Array<{
        id: string;
        score: number;
        completed_at: string | null;
        user_id: string | null;
      }>;
      const mine = attempts.find((a) => a.user_id === userId);
      return {
        ...(row as unknown as QuizGame),
        myAttempt: mine ? { id: mine.id, score: mine.score, completedAt: mine.completed_at } : null,
        quiz_attempts: undefined,
      } as MyQuizGameItem & Record<string, unknown>;
    });
  },

  async getPlayable(gameId: string): Promise<QuizPlayablePayload> {
    return callRpc<QuizPlayablePayload>("quiz_get_playable", {
      p_game_id: gameId,
    });
  },

  async startAttempt(gameId: string): Promise<string> {
    return callRpc<string>("quiz_start_attempt", {
      p_game_id: gameId,
    });
  },

  async completeAttempt(
    attemptId: string,
    answers: QuizAnswerSubmission[],
  ): Promise<QuizAttemptResult> {
    return callRpc<QuizAttemptResult>("quiz_complete_attempt", {
      p_attempt_id: attemptId,
      p_answers: answers,
    });
  },

  async getLeaderboard(gameId: string): Promise<QuizLeaderboardPayload> {
    return callRpc<QuizLeaderboardPayload>("quiz_leaderboard", {
      p_game_id: gameId,
    });
  },

  // ---------------- Público (clientes sin login) ----------------

  async resolveInvitation(token: string): Promise<PublicQuizInvitationPayload> {
    return callRpc<PublicQuizInvitationPayload>("quiz_resolve_invitation", {
      p_token: token,
    });
  },

  async resolveGeneric(code: string): Promise<PublicQuizGenericPayload> {
    return callRpc<PublicQuizGenericPayload>("quiz_resolve_generic", {
      p_code: code,
    });
  },

  async submitInvitationAttempt(
    token: string,
    answers: QuizAnswerSubmission[],
  ): Promise<QuizAttemptResult> {
    return callRpc<QuizAttemptResult>("quiz_submit_invitation_attempt", {
      p_token: token,
      p_answers: answers,
    });
  },

  async submitGenericAttempt(
    code: string,
    name: string,
    email: string | null,
    answers: QuizAnswerSubmission[],
  ): Promise<QuizAttemptResult> {
    return callRpc<QuizAttemptResult>("quiz_submit_generic_attempt", {
      p_code: code,
      p_name: name,
      p_email: email,
      p_answers: answers,
    });
  },

  async getPublicLeaderboard(gameId: string): Promise<QuizLeaderboardPayload> {
    return callRpc<QuizLeaderboardPayload>("quiz_public_leaderboard", {
      p_game_id: gameId,
    });
  },
};
