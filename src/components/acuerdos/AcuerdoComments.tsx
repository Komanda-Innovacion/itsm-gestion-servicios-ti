import { useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Send, MessageSquare, AlertTriangle, Eye, TrendingUp } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { acuerdoService } from "@/services/acuerdoService";
import type { AcuerdoComentario } from "@/types/acuerdos";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_DANGER,
  GESTION_BADGE_INFO,
  GESTION_BADGE_NEUTRAL,
  GESTION_BUTTON_PRIMARY,
  GESTION_SELECT_CONTENT,
  GESTION_SELECT_ITEM,
  GESTION_SELECT_TRIGGER,
  GESTION_TEXTAREA,
} from "@/components/gestion/gestionStyles";

interface AcuerdoCommentsProps {
  acuerdoId: string;
  comentarios: AcuerdoComentario[];
}

const tipoConfig = {
  seguimiento: { label: "Seguimiento", icon: MessageSquare, className: GESTION_BADGE_INFO },
  observacion: { label: "Observación", icon: Eye, className: GESTION_BADGE_NEUTRAL },
  bloqueo: { label: "Bloqueo", icon: AlertTriangle, className: GESTION_BADGE_DANGER },
  avance: { label: "Avance", icon: TrendingUp, className: GESTION_BADGE_INFO },
};

function getInitials(name?: string | null) {
  if (!name) return "?";
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .substring(0, 2);
}

export function AcuerdoComments({ acuerdoId, comentarios }: AcuerdoCommentsProps) {
  const [comentario, setComentario] = useState("");
  const [tipo, setTipo] = useState<string>("seguimiento");
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => acuerdoService.addComentario(acuerdoId, { comentario, tipo }),
    onSuccess: () => {
      setComentario("");
      setTipo("seguimiento");
      queryClient.invalidateQueries({ queryKey: ["acuerdo", acuerdoId] });
      toast.success("Comentario agregado");
    },
    onError: (error) => {
      toast.error("Error al agregar comentario: " + (error as Error).message);
    },
  });

  const handleSubmit = () => {
    if (!comentario.trim()) return;
    mutation.mutate();
  };

  return (
    <div className="space-y-3">
      <Textarea
        placeholder="Agregar un comentario..."
        value={comentario}
        onChange={(e) => setComentario(e.target.value)}
        className={cn(GESTION_TEXTAREA, "min-h-[72px]")}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Select value={tipo} onValueChange={setTipo}>
          <SelectTrigger className={cn(GESTION_SELECT_TRIGGER, "w-[170px]")}>
            <SelectValue placeholder="Tipo" />
          </SelectTrigger>
          <SelectContent className={GESTION_SELECT_CONTENT}>
            {Object.entries(tipoConfig).map(([key, cfg]) => (
              <SelectItem key={key} value={key} className={GESTION_SELECT_ITEM}>
                {cfg.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          size="sm"
          onClick={handleSubmit}
          disabled={!comentario.trim() || mutation.isPending}
          className={cn(GESTION_BUTTON_PRIMARY, "ml-auto gap-1.5")}
        >
          <Send className="h-3.5 w-3.5" /> {mutation.isPending ? "Enviando..." : "Enviar"}
        </Button>
      </div>

      <ScrollArea className="h-[300px] pr-2">
        <div className="space-y-2">
          {(!comentarios || comentarios.length === 0) && (
            <div className="rounded-xl border border-dashed border-white/[0.08] py-8 text-center text-xs text-slate-500">
              Sin comentarios
            </div>
          )}
          {comentarios?.map((c) => {
            const cfg = tipoConfig[c.tipo as keyof typeof tipoConfig] || tipoConfig.seguimiento;
            const Icon = cfg.icon;
            return (
              <div
                key={c.id}
                className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"
              >
                <div className="flex items-start gap-2.5">
                  <Avatar className="h-7 w-7">
                    <AvatarFallback className="bg-white/[0.06] text-[10px] text-slate-300">
                      {getInitials(c.user?.full_name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-slate-200">
                        {c.user?.full_name || "Usuario"}
                      </span>
                      <Badge
                        variant="outline"
                        className={cn("h-5 px-1.5 text-[10px] font-medium", cfg.className)}
                      >
                        <Icon className="mr-1 h-2.5 w-2.5" /> {cfg.label}
                      </Badge>
                      <span className="ml-auto text-[10px] text-slate-500 tabular-nums">
                        {format(new Date(c.created_at), "d MMM yyyy, HH:mm", { locale: es })}
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-300">
                      {c.comentario}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}
