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
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Send, MessageSquare, AlertTriangle, Eye, TrendingUp } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { acuerdoService } from "@/services/acuerdoService";
import type { AcuerdoComentario } from "@/types/acuerdos";
import { toast } from "sonner";

interface AcuerdoCommentsProps {
  acuerdoId: string;
  comentarios: AcuerdoComentario[];
}

const tipoConfig = {
  seguimiento: { label: "Seguimiento", icon: MessageSquare, variant: "default" as const },
  observacion: { label: "Observación", icon: Eye, variant: "secondary" as const },
  bloqueo: { label: "Bloqueo", icon: AlertTriangle, variant: "destructive" as const },
  avance: { label: "Avance", icon: TrendingUp, variant: "outline" as const },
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
    <div className="space-y-4">
      <div className="flex gap-2">
        <Textarea
          placeholder="Agregar un comentario..."
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
          className="min-h-[80px]"
        />
      </div>
      <div className="flex items-center gap-2">
        <Select value={tipo} onValueChange={setTipo}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Tipo" />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(tipoConfig).map(([key, cfg]) => (
              <SelectItem key={key} value={key}>
                {cfg.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button onClick={handleSubmit} disabled={!comentario.trim() || mutation.isPending}>
          <Send className="h-4 w-4 mr-1" /> {mutation.isPending ? "Enviando..." : "Enviar"}
        </Button>
      </div>

      <ScrollArea className="h-[300px]">
        <div className="space-y-3">
          {(!comentarios || comentarios.length === 0) && (
            <p className="text-center text-muted-foreground py-4">Sin comentarios</p>
          )}
          {comentarios?.map((c) => {
            const cfg = tipoConfig[c.tipo as keyof typeof tipoConfig] || tipoConfig.seguimiento;
            const Icon = cfg.icon;
            return (
              <Card key={c.id}>
                <CardContent className="p-3">
                  <div className="flex items-start gap-3">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="text-xs">
                        {getInitials(c.user?.full_name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium">
                          {c.user?.full_name || "Usuario"}
                        </span>
                        <Badge variant={cfg.variant} className="text-[10px] px-1.5 py-0">
                          <Icon className="h-3 w-3 mr-0.5 inline" /> {cfg.label}
                        </Badge>
                        <span className="text-xs text-muted-foreground ml-auto">
                          {format(new Date(c.created_at), "d MMM yyyy, HH:mm", { locale: es })}
                        </span>
                      </div>
                      <p className="type-body mt-1 whitespace-pre-wrap">{c.comentario}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}
