import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import AppFooter from "@/components/common/AppFooter";
import { Star, Send, CheckCircle, Mail, Loader2, Sparkles, ThumbsUp, Ticket } from "lucide-react";

interface NewsletterInfo {
  recipient: {
    id: string;
    full_name?: string;
  };
  newsletter: {
    id: string;
    title: string;
    subject: string;
  };
  alreadySubmitted: boolean;
}

export default function NewsletterFeedback() {
  const [searchParams] = useSearchParams();
  const trackingId = searchParams.get("tid");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [newsletterInfo, setNewsletterInfo] = useState<NewsletterInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [feedback, setFeedback] = useState("");
  const [ticketAvoided, setTicketAvoided] = useState(false);
  const [wasHelpful, setWasHelpful] = useState<string>("");

  useEffect(() => {
    const fetchNewsletterInfo = async () => {
      if (!trackingId) {
        setError("Enlace inválido");
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL || "https://oveqaxavcsskanbsrrzx.supabase.co"}/functions/v1/newsletter-feedback?tid=${trackingId}`,
          { method: "GET" },
        );

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || "Error al cargar información");
        }

        const info: NewsletterInfo = await response.json();
        setNewsletterInfo(info);

        if (info.alreadySubmitted) {
          setSubmitted(true);
        }
      } catch (err: any) {
        console.error("Error fetching newsletter info:", err);
        setError(err.message || "No se pudo cargar la información del newsletter");
      } finally {
        setLoading(false);
      }
    };

    fetchNewsletterInfo();
  }, [trackingId]);

  const handleSubmit = async () => {
    if (!trackingId) return;

    setSubmitting(true);
    try {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL || "https://oveqaxavcsskanbsrrzx.supabase.co"}/functions/v1/newsletter-feedback`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            trackingId,
            rating: rating > 0 ? rating : undefined,
            feedback: feedback.trim() || undefined,
            ticketAvoided,
            wasHelpful: wasHelpful === "yes" ? true : wasHelpful === "no" ? false : undefined,
          }),
        },
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Error al enviar feedback");
      }

      toast.success("¡Gracias por tu feedback!");
      setSubmitted(true);
    } catch (err: any) {
      console.error("Error submitting feedback:", err);
      toast.error(err.message || "Error al enviar feedback");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/5 via-background to-primary/10 p-4">
        <Card className="w-full max-w-lg border-0 shadow-xl">
          <CardHeader className="text-center pb-4">
            <Skeleton className="h-16 w-16 rounded-2xl mx-auto mb-4" />
            <Skeleton className="h-7 w-48 mx-auto mb-2" />
            <Skeleton className="h-4 w-64 mx-auto" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-20" />
            <Skeleton className="h-32" />
            <Skeleton className="h-12" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-destructive/5 via-background to-destructive/10 p-4">
        <Card className="w-full max-w-lg border-0 shadow-xl text-center">
          <CardHeader className="pb-4">
            <div className="mx-auto mb-4 h-20 w-20 rounded-2xl bg-destructive/10 flex items-center justify-center">
              <Mail className="h-10 w-10 text-destructive/60" />
            </div>
            <CardTitle className="text-2xl">Enlace Inválido</CardTitle>
            <CardDescription className="text-base">{error}</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-50 via-background to-emerald-100 dark:from-emerald-950/20 dark:via-background dark:to-emerald-900/20 p-4">
        <Card className="w-full max-w-lg border-0 shadow-xl text-center">
          <CardHeader className="pb-4">
            <div className="mx-auto mb-4 h-20 w-20 rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center animate-in zoom-in duration-300">
              <CheckCircle className="h-10 w-10 text-emerald-600 dark:text-emerald-400" />
            </div>
            <CardTitle className="text-2xl">¡Gracias por tu Feedback!</CardTitle>
            <CardDescription className="text-base">
              Tu opinión nos ayuda a mejorar nuestras comunicaciones y el servicio de soporte.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-center gap-2 text-muted-foreground">
              <Sparkles className="h-4 w-4" />
              <p>Puedes cerrar esta ventana.</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-primary/5 via-background to-primary/10 p-4">
      <Card className="w-full max-w-lg border-0 shadow-xl">
        <CardHeader className="text-center pb-4">
          <div className="mx-auto mb-4 h-20 w-20 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center">
            <Mail className="h-10 w-10 text-primary" />
          </div>
          <CardTitle className="text-2xl">Tu Opinión es Importante</CardTitle>
          <CardDescription className="text-base">
            {newsletterInfo?.newsletter.title && (
              <span className="block font-medium text-foreground mt-2 px-4">
                "{newsletterInfo.newsletter.title}"
              </span>
            )}
            <span className="block mt-2">Ayúdanos a mejorar nuestras comunicaciones</span>
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Star Rating */}
          <div className="space-y-3">
            <Label className="text-center block font-medium">
              ¿Cómo calificarías este newsletter?
            </Label>
            <div className="flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  className="p-1.5 rounded-lg transition-[transform,background-color] hover:scale-110 hover:bg-amber-50 dark:hover:bg-amber-900/20"
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => setRating(star)}
                >
                  <Star
                    className={`h-10 w-10 transition-colors ${
                      star <= (hoverRating || rating)
                        ? "fill-amber-400 text-amber-400"
                        : "text-muted"
                    }`}
                  />
                </button>
              ))}
            </div>
            <p className="text-center text-sm font-medium text-primary h-5">
              {rating === 1 && "Muy malo"}
              {rating === 2 && "Malo"}
              {rating === 3 && "Regular"}
              {rating === 4 && "Bueno"}
              {rating === 5 && "¡Excelente!"}
            </p>
          </div>

          {/* Was it helpful? */}
          <div className="space-y-3 bg-muted/30 rounded-xl p-4">
            <Label className="flex items-center gap-2 font-medium">
              <ThumbsUp className="h-4 w-4 text-primary" />
              ¿Te fue útil esta información?
            </Label>
            <RadioGroup value={wasHelpful} onValueChange={setWasHelpful} className="flex gap-4">
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="yes" id="helpful-yes" />
                <Label htmlFor="helpful-yes" className="cursor-pointer font-normal">
                  Sí, me fue útil
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="no" id="helpful-no" />
                <Label htmlFor="helpful-no" className="cursor-pointer font-normal">
                  No me fue útil
                </Label>
              </div>
            </RadioGroup>
          </div>

          {/* Ticket avoided */}
          <div className="flex items-start gap-3 p-4 bg-gradient-to-r from-indigo-50 to-indigo-100/50 dark:from-indigo-900/20 dark:to-indigo-800/10 rounded-xl border border-indigo-200/50 dark:border-indigo-800/30">
            <Checkbox
              id="ticket-avoided"
              checked={ticketAvoided}
              onCheckedChange={(checked) => setTicketAvoided(checked === true)}
              className="mt-0.5"
            />
            <div className="grid gap-1">
              <Label
                htmlFor="ticket-avoided"
                className="cursor-pointer font-medium flex items-center gap-2"
              >
                <Ticket className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                Esta información me ayudó a resolver algo
              </Label>
              <p className="text-sm text-muted-foreground">
                Sin este newsletter, habría tenido que crear un ticket de soporte
              </p>
            </div>
          </div>

          {/* Feedback text */}
          <div className="space-y-2">
            <Label htmlFor="feedback" className="font-medium">
              Comentarios adicionales (opcional)
            </Label>
            <Textarea
              id="feedback"
              placeholder="¿Qué te gustaría ver en futuros newsletters? ¿Alguna sugerencia?"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              rows={3}
              className="resize-none"
            />
          </div>

          <Button
            onClick={handleSubmit}
            className="w-full shadow-lg"
            size="lg"
            disabled={submitting}
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Enviando...
              </>
            ) : (
              <>
                <Send className="h-4 w-4 mr-2" />
                Enviar Feedback
              </>
            )}
          </Button>

          <p className="text-xs text-center text-muted-foreground flex items-center justify-center gap-1">
            <Sparkles className="h-3 w-3" />
            Tu feedback es anónimo y nos ayuda a mejorar el servicio.
          </p>
        </CardContent>
      </Card>
      <AppFooter variant="public" />
    </div>
  );
}
