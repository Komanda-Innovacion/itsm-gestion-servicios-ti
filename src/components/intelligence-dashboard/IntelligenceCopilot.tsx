import { useRef, useState } from "react";
import { Bot, Loader2, Send, Sparkles, User } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { customerExperienceService } from "@/services/customerExperienceService";
import type {
  CustomerExperienceCopilotResponse,
  CustomerExperienceFilterState,
} from "@/types/customerExperience";

interface Props {
  filters: CustomerExperienceFilterState;
}

interface MensajeCopiloto {
  id: string;
  pregunta: string;
  cargando?: boolean;
  error?: string;
  respuesta?: CustomerExperienceCopilotResponse;
}

const PREGUNTAS_SUGERIDAS = [
  "¿Qué clientes han expresado mayor frustración en el periodo?",
  "¿Qué tickets tienen una evolución negativa?",
  "¿Qué respuestas de Komanda carecen de próximos pasos claros?",
  "¿Existe relación entre incumplimiento de SLA y sentimiento negativo?",
  "¿Qué casos requieren seguimiento humano?",
  "¿Qué clientes mostraron una mejora en su experiencia?",
];

function formatearPeriodo(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("es-MX", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch (_error) {
    return iso;
  }
}

export function IntelligenceCopilot({ filters }: Props) {
  const [texto, setTexto] = useState("");
  const [mensajes, setMensajes] = useState<MensajeCopiloto[]>([]);
  const listaRef = useRef<HTMLDivElement>(null);
  const contadorRef = useRef(0);

  const enviar = async (pregunta: string) => {
    const limpia = pregunta.trim();
    if (!limpia || mensajes.some((m) => m.cargando)) return;
    contadorRef.current += 1;
    const id = `m-${contadorRef.current}`;
    setMensajes((prev) => [...prev, { id, pregunta: limpia, cargando: true }]);
    setTexto("");
    try {
      const respuesta = await customerExperienceService.askCopilot(limpia, filters);
      setMensajes((prev) =>
        prev.map((m) => (m.id === id ? { ...m, cargando: false, respuesta } : m)),
      );
    } catch (error) {
      const mensaje =
        error instanceof Error ? error.message : "No se pudo consultar al copiloto.";
      setMensajes((prev) =>
        prev.map((m) => (m.id === id ? { ...m, cargando: false, error: mensaje } : m)),
      );
    }
    setTimeout(() => {
      listaRef.current?.scrollTo({ top: listaRef.current.scrollHeight, behavior: "smooth" });
    }, 50);
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Bot className="h-4 w-4 text-primary" />
          Copiloto de inteligencia
        </CardTitle>
        <CardDescription>
          Consulta los datos reales del periodo y filtros actuales. Responde con hechos,
          cobertura y evidencia; no ejecuta acciones sobre tickets. Si la IA de experiencia está
          deshabilitada, entrega un resumen determinista de las métricas sin llamar a proveedores.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {PREGUNTAS_SUGERIDAS.map((p) => (
            <Button
              key={p}
              type="button"
              size="sm"
              variant="outline"
              className="h-auto whitespace-normal py-1 text-left text-xs"
              disabled={mensajes.some((m) => m.cargando)}
              onClick={() => enviar(p)}
            >
              {p}
            </Button>
          ))}
        </div>

        {mensajes.length > 0 && (
          <div ref={listaRef} className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {mensajes.map((m) => (
              <div key={m.id} className="space-y-2 rounded-lg border p-3">
                <div className="flex items-start gap-2">
                  <User className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <p className="text-sm font-medium break-words">{m.pregunta}</p>
                </div>
                {m.cargando && (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Consultando datos autorizados del periodo…
                  </p>
                )}
                {m.error && (
                  <p className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">
                    {m.error}
                  </p>
                )}
                {m.respuesta && (
                  <div className="space-y-2 border-t pt-2">
                    <div className="flex items-start gap-2">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <p className="whitespace-pre-wrap text-sm break-words">{m.respuesta.respuesta}</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {!m.respuesta.respondido_por_ia && (
                        <Badge variant="secondary">Resumen determinista · IA deshabilitada</Badge>
                      )}
                      <Badge variant="outline">
                        Periodo: {formatearPeriodo(m.respuesta.periodo.from)} —{" "}
                        {formatearPeriodo(m.respuesta.periodo.to)}
                      </Badge>
                      <Badge variant="outline">
                        {m.respuesta.registros_utilizados.interacciones_analizadas}/
                        {m.respuesta.registros_utilizados.interacciones_elegibles} interacciones analizadas
                      </Badge>
                      {typeof m.respuesta.registros_utilizados.cobertura_cliente_pct === "number" && (
                        <Badge variant="outline">
                          Cobertura cliente {m.respuesta.registros_utilizados.cobertura_cliente_pct}%
                        </Badge>
                      )}
                      {m.respuesta.proveedor && (
                        <Badge variant="secondary">
                          {m.respuesta.proveedor}/{m.respuesta.modelo}
                        </Badge>
                      )}
                    </div>
                    {m.respuesta.evidencia.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-muted-foreground">Evidencia referenciada</p>
                        <div className="flex flex-wrap gap-1.5">
                          {m.respuesta.evidencia.slice(0, 8).map((ev, i) => (
                            <Badge key={`${ev.id}-${i}`} variant="secondary" className="font-normal">
                              {ev.tipo === "ticket" ? `${ev.referencia}: ${ev.detalle}` : `${ev.referencia} (${ev.detalle})`}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    {m.respuesta.limitaciones.length > 0 && (
                      <p className="type-meta">
                        Limitaciones: {m.respuesta.limitaciones.join(" ")}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2">
          <Textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Pregunta sobre frustración, SLA, calidad comunicativa, tickets en riesgo…"
            rows={2}
            maxLength={2000}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                enviar(texto);
              }
            }}
          />
          <Button
            type="button"
            size="icon"
            onClick={() => enviar(texto)}
            disabled={!texto.trim() || mensajes.some((m) => m.cargando)}
            aria-label="Enviar pregunta al copiloto"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
        <p className="type-meta">
          Las respuestas se basan en métricas SQL deterministas y análisis de IA con cobertura
          visible. No sustituyen la revisión del caso ni constituyen evaluación de desempeño.
        </p>
      </CardContent>
    </Card>
  );
}
