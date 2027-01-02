import { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import AppFooter from "@/components/common/AppFooter";

export default function SatisfactionSurvey() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const ticketId = searchParams.get("ticket");
  const ticketNumber = searchParams.get("number");
  const ratingParam = searchParams.get("rating");
  const requestedRating = /^[1-5]$/.test(ratingParam ?? "") ? Number(ratingParam) : 0;

  const [rating, setRating] = useState(requestedRating);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);

  useEffect(() => {
    // Verifica si ya existe encuesta; si llega ?rating=1..5, califica en 1 clic.
    const initializeSurvey = async () => {
      if (!ticketId) return;

      const { data } = await supabase
        .from("ticket_satisfaction_surveys")
        .select("id")
        .eq("ticket_id", ticketId)
        .maybeSingle();

      if (data) {
        setAlreadySubmitted(true);
        return;
      }

      if (requestedRating === 0) return;

      setIsSubmitting(true);
      try {
        const { error } = await supabase.from("ticket_satisfaction_surveys").insert({
          ticket_id: ticketId,
          rating: requestedRating,
          feedback: null,
        });

        if (error) {
          if (error.code === "23505") {
            toast.error("Ya has enviado una encuesta para este ticket");
            setAlreadySubmitted(true);
          } else {
            throw error;
          }
        } else {
          setRating(requestedRating);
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

    initializeSurvey();
  }, [ticketId, requestedRating]);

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
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-muted p-4">
        <Card className="w-full max-w-md">
          <CardContent className="pt-6">
            <p className="text-center text-muted-foreground">Enlace de encuesta inválido</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (alreadySubmitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-muted p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl text-primary">Encuesta ya enviada</CardTitle>
            <CardDescription>
              Ya has enviado una encuesta de satisfacción para el ticket {ticketNumber || ""}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <p className="text-muted-foreground">¡Gracias por tu retroalimentación anterior!</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isSubmitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-muted p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
              <Star className="h-8 w-8 text-green-600 fill-green-600" />
            </div>
            <CardTitle className="text-2xl text-primary">¡Gracias!</CardTitle>
            <CardDescription>Tu opinión nos ayuda a mejorar nuestro servicio</CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <p className="text-muted-foreground mb-4">
              Hemos recibido tu calificación de {rating} estrella{rating > 1 ? "s" : ""}.
            </p>
            <div className="flex justify-center gap-1 mb-4">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={`h-6 w-6 ${
                    star <= rating ? "text-yellow-400 fill-yellow-400" : "text-muted-foreground/30"
                  }`}
                />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-background to-muted p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl text-primary">Encuesta de Satisfacción</CardTitle>
          <CardDescription>
            {ticketNumber && `Ticket: ${ticketNumber}`}
            <br />
            ¿Cómo calificarías la atención recibida?
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Star Rating */}
          <div className="flex justify-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                onMouseEnter={() => setHoveredRating(star)}
                onMouseLeave={() => setHoveredRating(0)}
                className="transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 rounded"
              >
                <Star
                  className={`h-10 w-10 transition-colors ${
                    star <= (hoveredRating || rating)
                      ? "text-yellow-400 fill-yellow-400"
                      : "text-muted-foreground/30 hover:text-yellow-200"
                  }`}
                />
              </button>
            ))}
          </div>

          {/* Rating Labels */}
          <div className="flex justify-between text-xs text-muted-foreground px-1">
            <span>Muy malo</span>
            <span>Excelente</span>
          </div>

          {/* Feedback */}
          <div className="space-y-2">
            <label htmlFor="feedback" className="text-sm font-medium">
              Cuéntanos tu experiencia (opcional)
            </label>
            <Textarea
              id="feedback"
              placeholder="Escribe aquí tus comentarios sobre la atención recibida..."
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              rows={4}
              maxLength={1000}
            />
          </div>

          {/* Submit Button */}
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting || rating === 0}
            className="w-full"
            size="lg"
          >
            {isSubmitting ? "Enviando..." : "Enviar Encuesta"}
          </Button>
        </CardContent>
      </Card>
      <AppFooter variant="public" />
    </div>
  );
}
