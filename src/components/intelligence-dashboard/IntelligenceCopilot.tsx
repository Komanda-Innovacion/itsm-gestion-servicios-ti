import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowUpRight, Bot, CalendarDays, Loader2, Send, Sparkles, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { customerExperienceService, construirRangoExperiencia } from "@/services/customerExperienceService";
import { CANAL_LABEL } from "@/types/channels";
import {
  NIVEL_LABEL,
  SENTIMENT_LABEL,
  type CustomerExperienceCopilotResponse,
  type CustomerExperienceFilterOptions,
  type CustomerExperienceFilterState,
} from "@/types/customerExperience";
import { cn } from "@/lib/utils";
import { InfoTooltip } from "./InfoTooltip";
import { formatearRangoCompacto } from "./intelligenceFormat";
import { parsearRespuestaCopiloto } from "./copilotMessage";

interface Props {
  filters: CustomerExperienceFilterState;
  options?: CustomerExperienceFilterOptions;
  open: boolean;
  onOpenChange: (open: boolean) => void;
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
  "¿Qué respuestas carecen de próximos pasos claros?",
  "¿Existe relación entre incumplimiento de SLA y sentimiento negativo?",
  "¿Qué casos requieren seguimiento humano?",
  "¿Qué clientes mostraron una mejora en su experiencia?",
];

function contarONull(valor: number | null | undefined): string {
  return typeof valor === "number" && Number.isFinite(valor) ? String(valor) : "—";
}

const COMPONENTES_MARKDOWN: Components = {
  p: ({ children }) => (
    <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200 [&:not(:first-child)]:mt-2">
      {children}
    </p>
  ),
  strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
  em: ({ children }) => <em className="italic text-slate-200">{children}</em>,
  ul: ({ children }) => (
    <ul className="my-2 list-disc space-y-1.5 pl-4 text-sm leading-relaxed text-slate-200 marker:text-slate-500 [&:first-child]:mt-0 [&:last-child]:mb-0">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="my-2 list-decimal space-y-1.5 pl-4 text-sm leading-relaxed text-slate-200 marker:text-slate-500 [&:first-child]:mt-0 [&:last-child]:mb-0">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="whitespace-pre-wrap pl-0.5">{children}</li>,
  h1: ({ children }) => (
    <h4 className="mb-1 mt-3 text-sm font-semibold text-white first:mt-0">{children}</h4>
  ),
  h2: ({ children }) => (
    <h4 className="mb-1 mt-3 text-sm font-semibold text-white first:mt-0">{children}</h4>
  ),
  h3: ({ children }) => (
    <h4 className="mb-1 mt-3 text-sm font-semibold text-white first:mt-0">{children}</h4>
  ),
  h4: ({ children }) => (
    <h4 className="mb-1 mt-3 text-sm font-semibold text-white first:mt-0">{children}</h4>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-2 rounded-lg bg-white/[0.04] px-3 py-2 text-slate-300">
      {children}
    </blockquote>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="text-indigo-300 underline underline-offset-2 hover:text-indigo-200"
    >
      {children}
    </a>
  ),
  code: ({ children }) => (
    <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[12px] text-slate-100">
      {children}
    </code>
  ),
  hr: () => <hr className="my-3 border-white/[0.08]" />,
  table: ({ children }) => (
    <div className="my-2 overflow-x-auto">
      <table className="w-full border-collapse text-left text-xs">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-white/[0.08] px-2 py-1.5 font-medium text-slate-300">{children}</th>
  ),
  td: ({ children }) => <td className="border-b border-white/[0.05] px-2 py-1.5 text-slate-200">{children}</td>,
};

function MarkdownCopiloto({ texto }: { texto: string }) {
  return (
    <div className="min-w-0 text-sm leading-relaxed text-slate-200">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTES_MARKDOWN}>
        {texto}
      </ReactMarkdown>
    </div>
  );
}

const LIMITE_EVIDENCIA = 6;

function EvidenciasRespuesta({
  mensajeId,
  evidencia,
  expandida,
  onToggle,
}: {
  mensajeId: string;
  evidencia: CustomerExperienceCopilotResponse["evidencia"];
  expandida: boolean;
  onToggle: (id: string) => void;
}) {
  if (evidencia.length === 0) return null;
  const visibles = expandida ? evidencia : evidencia.slice(0, LIMITE_EVIDENCIA);
  const ocultas = evidencia.length - LIMITE_EVIDENCIA;
  const chipBase =
    "max-w-full rounded-md bg-white/[0.05] px-2 py-1 text-[11px] text-slate-300 transition-colors";

  return (
    <div className="flex flex-wrap gap-1.5">
      {visibles.map((item, indice) => {
        const clave = `${item.id}-${indice}`;
        const title =
          item.tipo === "ticket"
            ? `${item.referencia}: ${item.detalle}`
            : `${item.referencia} (${item.detalle})`;
        if (item.tipo === "ticket" && item.id) {
          return (
            <Link
              key={clave}
              to={`/helpdesk/tickets/${item.id}`}
              title={title}
              aria-label={`Abrir ticket ${item.referencia}`}
              className={`${chipBase} ki-focus-ring inline-flex max-w-full items-center font-medium hover:bg-indigo-500/15 hover:text-indigo-200`}
            >
              <span className="truncate">{item.referencia || item.id}</span>
            </Link>
          );
        }
        return (
          <span key={clave} title={title} className={`${chipBase} truncate`}>
            {item.tipo === "ticket"
              ? item.referencia
              : `${item.referencia} (${item.detalle})`}
          </span>
        );
      })}
      {evidencia.length > LIMITE_EVIDENCIA && (
        <button
          type="button"
          onClick={() => onToggle(mensajeId)}
          aria-expanded={expandida}
          className={`${chipBase} ki-focus-ring font-medium hover:bg-indigo-500/15 hover:text-indigo-200`}
        >
          {expandida ? "Mostrar menos" : `+${ocultas}`}
        </button>
      )}
    </div>
  );
}

function DetalleAnalisis({
  respuesta,
  limitacionesRespuesta,
}: {
  respuesta: CustomerExperienceCopilotResponse;
  limitacionesRespuesta: string[];
}) {
  const datos = respuesta.registros_utilizados;
  const tieneConteos =
    datos.analisis_undetermined_total != null ||
    datos.analisis_insufficient_evidence_total != null;

  return (
    <>
      <p className="font-medium text-slate-100">Detalle del análisis</p>
      {limitacionesRespuesta.length > 0 && (
        <div>
          <p className="font-medium text-slate-100">Limitaciones de la respuesta</p>
          {limitacionesRespuesta.map((limitacion, indice) => (
            <p key={`${indice}-${limitacion.slice(0, 24)}`} className="whitespace-pre-wrap">
              {limitacion}
            </p>
          ))}
        </div>
      )}
      {tieneConteos ? (
        <>
          <p>
            <span className="text-slate-100">Sentimiento indeterminado:</span>{" "}
            {contarONull(datos.analisis_undetermined_total)} (cliente{" "}
            {contarONull(datos.analisis_undetermined_cliente)} · agente{" "}
            {contarONull(datos.analisis_undetermined_agente)}).
          </p>
          <p>
            <span className="text-slate-100">Evidencia insuficiente:</span>{" "}
            {contarONull(datos.analisis_insufficient_evidence_total)} (cliente{" "}
            {contarONull(datos.analisis_insufficient_evidence_cliente)} · agente{" "}
            {contarONull(datos.analisis_insufficient_evidence_agente)}).
          </p>
        </>
      ) : (
        <p>El proveedor no devolvió conteos adicionales para este análisis.</p>
      )}
      {respuesta.proveedor && (
        <p>
          <span className="text-slate-100">Modelo:</span> {respuesta.proveedor}/
          {respuesta.modelo ?? "—"}
        </p>
      )}
      {respuesta.limitaciones.length > 0 && (
        <div>
          <p className="font-medium text-slate-100">Limitaciones del contexto</p>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            {respuesta.limitaciones.map((limitacion, indice) => (
              <li key={`${indice}-${limitacion.slice(0, 24)}`}>{limitacion}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function construirResumenContexto(
  filters: CustomerExperienceFilterState,
  options?: CustomerExperienceFilterOptions,
): string[] {
  const rango = construirRangoExperiencia(filters);
  const items = [formatearRangoCompacto(rango.from, rango.to)];

  if (filters.clientId) {
    const cliente = options?.clientes.find((item) => item.id === filters.clientId)?.nombre;
    items.push(`Cliente: ${cliente ?? "Seleccionado"}`);
  }
  if (filters.branchId) {
    const sucursal = options?.sucursales.find((item) => item.id === filters.branchId)?.nombre;
    items.push(`Sucursal: ${sucursal ?? "Seleccionada"}`);
  }
  if (filters.agentId) {
    const agente = options?.agentes.find((item) => item.id === filters.agentId)?.nombre;
    items.push(`Agente: ${agente ?? "Seleccionado"}`);
  }
  if (filters.channel) items.push(`Canal: ${CANAL_LABEL[filters.channel]}`);
  if (filters.sentiment) items.push(`Sentimiento: ${SENTIMENT_LABEL[filters.sentiment]}`);
  if (filters.risk) items.push(`Riesgo: ${NIVEL_LABEL[filters.risk]}`);

  if (items.length === 1) items.push("Sin filtros adicionales");
  return items;
}

function ContextoBadge({ items }: { items: string[] }) {
  return (
    <div className="flex w-fit max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-white/[0.06] bg-white/[0.04] px-2.5 py-1.5 text-[11px] leading-4 text-slate-300">
      <span className="inline-flex items-center gap-1.5 font-medium text-slate-200 tabular-nums">
        <CalendarDays className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
        {items[0]}
      </span>
      {items.slice(1).map((item) => (
        <span key={item} className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="text-slate-500">
            ·
          </span>
          <span>{item}</span>
        </span>
      ))}
    </div>
  );
}

function MetadatosRespuesta({
  respuesta,
  limitacionesRespuesta,
}: {
  respuesta: CustomerExperienceCopilotResponse;
  limitacionesRespuesta: string[];
}) {
  const datos = respuesta.registros_utilizados;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 tabular-nums">
      <span
        className={cn(
          "rounded-md px-1.5 py-0.5 text-[10px] font-medium",
          respuesta.respondido_por_ia
            ? "bg-[#6366F1]/15 text-indigo-200"
            : "bg-white/[0.06] text-slate-300",
        )}
      >
        {respuesta.respondido_por_ia ? "IA" : "Resumen determinista"}
      </span>
      <span>
        {formatearRangoCompacto(respuesta.periodo.from, respuesta.periodo.to)}
      </span>
      <span>
        {datos.interacciones_analizadas}/{datos.interacciones_elegibles} interacciones
      </span>
      <span className="inline-flex items-center gap-1">
        {typeof datos.cobertura_cliente_pct === "number"
          ? `Cobertura ${datos.cobertura_cliente_pct}%`
          : "Cobertura —"}
        <InfoTooltip label="Ver detalle y limitaciones de la respuesta" side="top">
          <DetalleAnalisis respuesta={respuesta} limitacionesRespuesta={limitacionesRespuesta} />
        </InfoTooltip>
      </span>
    </div>
  );
}

/**
 * Copiloto en panel lateral. El estado de la conversación vive aquí y no
 * dentro del portal, para conservar los mensajes al cerrar y volver a abrir.
 */
export function IntelligenceCopilot({ filters, options, open, onOpenChange }: Props) {
  const [texto, setTexto] = useState("");
  const [mensajes, setMensajes] = useState<MensajeCopiloto[]>([]);
  const [evidenciasExpandidas, setEvidenciasExpandidas] = useState<Set<string>>(() => new Set());
  const listaRef = useRef<HTMLDivElement>(null);
  const contadorRef = useRef(0);
  const consultando = mensajes.some((mensaje) => mensaje.cargando);
  const resumenContexto = useMemo(
    () => construirResumenContexto(filters, options),
    [filters, options],
  );

  useEffect(() => {
    if (!open) return;
    const nodo = listaRef.current;
    if (nodo) nodo.scrollTop = nodo.scrollHeight;
  }, [mensajes, open]);

  const enviar = async (pregunta: string) => {
    const limpia = pregunta.trim();
    if (!limpia || consultando) return;
    contadorRef.current += 1;
    const id = `m-${contadorRef.current}`;
    setMensajes((previos) => [...previos, { id, pregunta: limpia, cargando: true }]);
    setTexto("");
    try {
      const respuesta = await customerExperienceService.askCopilot(limpia, filters);
      setMensajes((previos) =>
        previos.map((mensaje) =>
          mensaje.id === id ? { ...mensaje, cargando: false, respuesta } : mensaje,
        ),
      );
    } catch (error) {
      const mensaje =
        error instanceof Error ? error.message : "No se pudo consultar al copiloto.";
      setMensajes((previos) =>
        previos.map((item) => (item.id === id ? { ...item, cargando: false, error: mensaje } : item)),
      );
    }
  };

  const alternarEvidencias = (id: string) => {
    setEvidenciasExpandidas((previas) => {
      const siguientes = new Set(previas);
      if (siguientes.has(id)) siguientes.delete(id);
      else siguientes.add(id);
      return siguientes;
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="ki-portal flex h-full w-full flex-col gap-0 border-l border-white/[0.08] bg-[#0B0E14] p-0 text-slate-50 shadow-2xl sm:max-w-xl"
      >
        <SheetHeader className="shrink-0 space-y-0 border-b border-white/[0.06] px-5 pb-4 pl-5 pr-12 pt-5 text-left">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-indigo-300" aria-hidden="true" />
            <SheetTitle className="text-sm font-semibold tracking-tight text-slate-50">
              Copiloto IA
            </SheetTitle>
            <InfoTooltip label="Cómo funciona el copiloto">
              <p className="font-medium text-slate-100">Cómo responde el copiloto</p>
              <p>
                Usa los datos del periodo y filtros vigentes. Si la IA de experiencia no está
                disponible, entrega un resumen determinista de las métricas.
              </p>
              <p>No ejecuta acciones sobre tickets ni sustituye la revisión del caso.</p>
            </InfoTooltip>
          </div>
          <SheetDescription className="sr-only">
            Panel lateral para consultar los datos de experiencia del periodo seleccionado.
          </SheetDescription>
        </SheetHeader>

        <div ref={listaRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-5" aria-live="polite">
          <div className="space-y-2.5">
            <p className="text-xs text-slate-400">
              Pregunta sobre los datos del periodo y filtros actuales.
            </p>
            <ContextoBadge items={resumenContexto} />
          </div>

          {mensajes.length === 0 ? (
            <div className="mt-5 space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Sugerencias
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PREGUNTAS_SUGERIDAS.map((pregunta) => (
                  <button
                    key={pregunta}
                    type="button"
                    disabled={consultando}
                    onClick={() => enviar(pregunta)}
                    className="ki-focus-ring group inline-flex items-start gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-left text-xs leading-snug text-slate-300 transition-colors hover:border-[#6366F1]/40 hover:bg-[#6366F1]/10 hover:text-slate-100 disabled:pointer-events-none disabled:opacity-50"
                  >
                    <span>{pregunta}</span>
                    <ArrowUpRight
                      className="mt-0.5 h-3 w-3 shrink-0 text-indigo-300 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-6">
              {mensajes.map((mensaje) => {
                const partes = mensaje.respuesta
                  ? parsearRespuestaCopiloto(mensaje.respuesta.respuesta)
                  : null;
                return (
                  <div key={mensaje.id} className="space-y-3">
                    <div className="flex items-start gap-2.5">
                      <User className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                          Tú
                        </p>
                        <p className="mt-0.5 text-sm font-medium leading-relaxed text-slate-100">
                          {mensaje.pregunta}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-300" aria-hidden="true" />
                      <div className="min-w-0 flex-1 space-y-3">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                          Copiloto
                        </p>
                        {mensaje.cargando && (
                          <p className="flex items-center gap-2 text-sm text-slate-400">
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            Consultando datos del periodo…
                          </p>
                        )}
                        {mensaje.error && (
                          <p className="flex items-start gap-2 text-sm text-red-300">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" />
                            {mensaje.error}
                          </p>
                        )}
                        {mensaje.respuesta && partes && (
                          <>
                            {partes.diagnostico && <MarkdownCopiloto texto={partes.diagnostico} />}
                            {partes.inferencia && (
                              <div className="mt-3 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.08] p-3">
                                <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-indigo-200">
                                  {partes.inferencia.etiqueta}
                                </p>
                                <MarkdownCopiloto texto={partes.inferencia.contenido} />
                              </div>
                            )}
                            <MetadatosRespuesta
                              respuesta={mensaje.respuesta}
                              limitacionesRespuesta={partes.limitaciones}
                            />
                            <EvidenciasRespuesta
                              mensajeId={mensaje.id}
                              evidencia={mensaje.respuesta.evidencia}
                              expandida={evidenciasExpandidas.has(mensaje.id)}
                              onToggle={alternarEvidencias}
                            />
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="shrink-0 space-y-2 border-t border-white/[0.06] bg-[#0B0E14] px-5 py-4">
          <div className="flex items-end gap-2">
            <Textarea
              value={texto}
              onChange={(evento) => setTexto(evento.target.value)}
              placeholder="Pregunta sobre frustración, SLA o tickets en riesgo…"
              rows={2}
              maxLength={2000}
              aria-label="Pregunta para el copiloto"
              className="min-h-[60px] flex-1 resize-none rounded-xl border-white/[0.08] bg-white/[0.03] text-sm text-slate-100 placeholder:text-slate-400 focus-visible:border-[#6366F1]/50 focus-visible:ring-[#818CF8] focus-visible:ring-offset-0"
              onKeyDown={(evento) => {
                if (evento.key === "Enter" && !evento.shiftKey) {
                  evento.preventDefault();
                  void enviar(texto);
                }
              }}
            />
            <Button
              type="button"
              size="icon"
              onClick={() => void enviar(texto)}
              disabled={!texto.trim() || consultando}
              aria-label="Enviar pregunta al copiloto"
              className="ki-focus-ring h-10 w-10 shrink-0 rounded-xl bg-[#6366F1] text-white shadow-none hover:bg-[#7C7FF5] focus-visible:ring-0 disabled:bg-white/[0.06] disabled:text-slate-400"
            >
              {consultando ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          </div>
          <p className="text-[11px] text-slate-400">
            <kbd className="font-sans font-medium text-slate-300">Enter</kbd> envía ·{" "}
            <kbd className="font-sans font-medium text-slate-300">Shift + Enter</kbd> nueva línea
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
