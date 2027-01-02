import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import AppFooter from "@/components/common/AppFooter";
import { cn } from "@/lib/utils";

const ETIQUETAS_CALIFICACION: Record<number, string> = {
  1: "Muy insatisfecho",
  2: "Insatisfecho",
  3: "Regular",
  4: "Satisfecho",
  5: "Excelente",
};

const CARD_OSCURA = "w-full max-w-md rounded-2xl border border-white/[0.06] bg-[#131722] shadow-2xl";

/** Normaliza títulos en MAYÚSCULAS sostenidas a formato oración. */
function normalizarTitulo(valor?: string | null): string {
  const limpio = String(valor ?? "").trim();
  if (!limpio) return "";
  const tieneMinusculas = /[a-záéíóúñü]/.test(limpio);
  const tieneMayusculas = /[A-ZÁÉÍÓÚÑÜ]/.test(limpio);
  if (tieneMayusculas && !tieneMinusculas) {
    return limpio.charAt(0).toUpperCase() + limpio.slice(1).toLowerCase();
  }
  return limpio;
}

function MarcaKomanda() {
  return (
    <div className="mb-6 flex items-center gap-2.5" aria-label="Komanda Soporte">
      <div
        className="grid h-8 w-8 grid-cols-2 gap-1 rounded-lg border border-indigo-500/20 bg-indigo-500/10 p-1.5 text-indigo-400"
        aria-hidden="true"
      >
        {[0, 1, 2, 3].map((celda) => (
          <span key={celda} className="rounded-[2px] border border-current" />
        ))}
      </div>
      <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-300">
        KOMANDA · SOPORTE
      </span>
    </div>
  );
}

function MarcoPagina({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[100svh] flex-col items-center justify-center bg-[#0B0E14] p-4 text-slate-50 antialiased">
      <MarcaKomanda />
      {children}
      <AppFooter variant="public" className="text-slate-500" />
    </div>
  );
}

export default function SatisfactionSurvey() {
  const [searchParams] = useSearchParams();
  const ticketId = searchParams.get("ticket");
  const ticketNumber = searchParams.get("number");
  const ratingParam = searchParams.get("rating");
  const ratingInicial = /^[1-5]$/.test(ratingParam ?? "") ? Number(ratingParam) : 0;

  const [rating, setRating] = useState(ratingInicial);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const [ticketTitle, setTicketTitle] = useState<string | null>(null);
  const [technicianName, setTechnicianName] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Encuesta de Satisfacción · Komanda";
  }, []);

  useEffect(() => {
    if (ratingInicial > 0) setRating(ratingInicial);
  }, [ratingInicial]);

  useEffect(() => {
    if (!ticketId) return;
    let cancelado = false;

    const checkExistingSurvey = async () => {
      const { data } = await supabase
        .from("ticket_satisfaction_surveys")
        .select("id")
        .eq("ticket_id", ticketId)
        .maybeSingle();

      if (!cancelado && data) {
        setAlreadySubmitted(true);
      }
    };

    checkExistingSurvey();
    return () => {
      cancelado = true;
    };
  }, [ticketId]);

  useEffect(() => {
    if (!ticketId) return;
    let cancelado = false;

    const cargarContextoTicket = async () => {
      const { data: ticket } = await supabase
        .from("tickets")
        .select("title, assigned_to")
        .eq("id", ticketId)
        .maybeSingle();

      if (cancelado || !ticket) return;

      setTicketTitle(normalizarTitulo(ticket.title));

      if (ticket.assigned_to) {
        const { data: perfil } = await supabase
          .from("profiles")
          .select("full_name, username")
          .eq("id", ticket.assigned_to)
          .maybeSingle();

        if (!cancelado && perfil) {
          const nombre = String(perfil.full_name ?? perfil.username ?? "").trim();
          if (nombre) setTechnicianName(nombre);
        }
      }
    };

    cargarContextoTicket();
    return () => {
      cancelado = true;
    };
  }, [ticketId]);

  const handleSubmit = async () => {
    if (rating === 0) {
      toast.error("Por favor selecciona una calificación");
      return;
    }

    if (!ticketId) {
      toast.error("Ticket no válido");
      return;
    }

    setIsSubmitting(true);

    try {
      const { error } = await supabase.from("ticket_satisfaction_surveys").insert({
        ticket_id: ticketId,
        rating,
        feedback: feedback.trim() || null,
      });

      if (error) {
        if (error.code === "23505") {
          toast.error("Ya has enviado una encuesta para este ticket");
          setAlreadySubmitted(true);
        } else {
          throw error;
        }
      } else {
        setIsSubmitted(true);
        toast.success("¡Gracias por tu retroalimentación!");
      }
    } catch (error) {
      console.error("Error submitting survey:", error);
      toast.error("Error al enviar la encuesta");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!ticketId) {
    return (
      <MarcoPagina>
        <Card className={CARD_OSCURA}>
          <CardContent className="p-8 text-center">
            <p className="text-sm text-slate-400">Enlace de encuesta inválido</p>
          </CardContent>
        </Card>
      </MarcoPagina>
    );
  }

  if (alreadySubmitted) {
    return (
      <MarcoPagina>
        <Card className={CARD_OSCURA}>
          <CardHeader className="space-y-1.5 p-8 pb-2 text-center">
            <CardTitle className="text-xl font-semibold text-slate-50">Encuesta ya enviada</CardTitle>
            <CardDescription className="text-sm text-slate-400">
              Ya has enviado una encuesta de satisfacción para el ticket{" "}
              <span className="tabular-nums text-slate-300">{ticketNumber || ""}</span>
            </CardDescription>
          </CardHeader>
          <CardContent className="px-8 pb-8 pt-4 text-center">
            <p className="text-sm text-slate-400">¡Gracias por tu retroalimentación anterior!</p>
          </CardContent>
        </Card>
      </MarcoPagina>
    );
  }

  if (isSubmitted) {
    return (
      <MarcoPagina>
        <Card className={CARD_OSCURA}>
          <CardContent className="p-8 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-500/20 bg-indigo-500/10">
              <Star className="h-7 w-7 fill-indigo-400 text-indigo-400" />
            </div>
            <h1 className="text-xl font-semibold text-slate-50">¡Gracias!</h1>
            <p className="mt-1 text-sm text-slate-400">
              Tu opinión nos ayuda a mejorar nuestro servicio.
            </p>
            <p className="mt-5 text-sm text-slate-300">
              Hemos recibido tu calificación de{" "}
              <span className="font-semibold tabular-nums text-slate-50">{rating}</span> estrella
              {rating > 1 ? "s" : ""}.
            </p>
            <div className="mt-4 flex justify-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={cn(
                    "h-5 w-5 transition-all duration-200",
                    star <= rating ? "fill-amber-400 text-amber-400" : "text-slate-600",
                  )}
                />
              ))}
            </div>
          </CardContent>
        </Card>
      </MarcoPagina>
    );
  }

  const calificacionActiva = hoveredRating || rating;

  return (
    <MarcoPagina>
      <Card className={CARD_OSCURA}>
        <CardHeader className="space-y-2 p-6 pb-4 text-center">
          <CardTitle className="text-xl font-semibold tracking-tight text-slate-50">
            Encuesta de Satisfacción
          </CardTitle>
          {ticketNumber && (
            <CardDescription className="text-sm text-slate-400 tabular-nums">
              Ticket: <span className="font-medium text-slate-300">{ticketNumber}</span>
            </CardDescription>
          )}
          {(ticketTitle || technicianName) && (
            <div className="mt-2 rounded-xl border border-white/[0.06] bg-white/[0.03] p-3 text-left">
              {ticketTitle && <p className="text-sm font-medium text-slate-200">{ticketTitle}</p>}
              {technicianName && (
                <p className="mt-1 text-xs text-slate-400">
                  Atendido por <span className="font-medium text-slate-300">{technicianName}</span>
                </p>
              )}
            </div>
          )}
          <p className="text-sm text-slate-400">¿Cómo calificarías la atención recibida?</p>
        </CardHeader>

        <CardContent className="space-y-5 p-6 pt-2">
          <div
            className="flex justify-center gap-2"
            role="radiogroup"
            aria-label="Calificación de la atención"
          >
            {[1, 2, 3, 4, 5].map((star) => {
              const activa = star <= calificacionActiva;
              return (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={rating === star}
                  aria-label={`${star} estrella${star > 1 ? "s" : ""}: ${ETIQUETAS_CALIFICACION[star]}`}
                  onClick={() => setRating(star)}
                  onMouseEnter={() => setHoveredRating(star)}
                  onMouseLeave={() => setHoveredRating(0)}
                  onFocus={() => setHoveredRating(star)}
                  onBlur={() => setHoveredRating(0)}
                  className="rounded-lg p-1 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 disabled:pointer-events-none"
                >
                  <Star
                    className={cn(
                      "h-9 w-9 transition-all duration-200",
                      activa
                        ? "scale-110 fill-amber-400 text-amber-400"
                        : "scale-100 text-slate-600",
                    )}
                  />
                </button>
              );
            })}
          </div>

          <p
            className="min-h-5 text-center text-sm font-medium text-slate-300"
            aria-live="polite"
          >
            {calificacionActiva
              ? ETIQUETAS_CALIFICACION[calificacionActiva]
              : "Selecciona una calificación"}
          </p>

          <div className="space-y-2">
            <Label htmlFor="feedback" className="text-sm font-medium text-slate-300">
              Cuéntanos tu experiencia (opcional)
            </Label>
            <Textarea
              id="feedback"
              placeholder="Escribe aquí tus comentarios sobre la atención recibida..."
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              rows={4}
              maxLength={1000}
              className="min-h-[112px] resize-none border-white/10 bg-white/[0.03] text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus-visible:border-indigo-500 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
            />
          </div>

          <Button
            onClick={handleSubmit}
            disabled={isSubmitting || rating === 0}
            size="lg"
            className="w-full bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-40"
          >
            {isSubmitting ? "Enviando..." : "Enviar Encuesta"}
          </Button>
        </CardContent>
      </Card>
    </MarcoPagina>
  );
}
