import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Handshake,
  Loader2,
  Pencil,
  Ticket,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { EosIssue, EosIssueEstado, EosIssuePrioridad, EosPerfil } from "@/types/eos";
import {
  ESTADOS_ISSUE,
  ETIQUETAS_ACCION_IDS,
  ETIQUETAS_ESTADO_ISSUE,
  ETIQUETAS_PRIORIDAD_ISSUE,
  ORDEN_PRIORIDAD_ISSUE,
  PRIORIDADES_ISSUE,
  SIGUIENTE_ESTADO_IDS,
  formatearFechaCorta,
} from "@/lib/eos";
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_DANGER,
  GESTION_BADGE_INFO,
  GESTION_BADGE_NEUTRAL,
  GESTION_BADGE_SUCCESS,
  GESTION_BADGE_WARNING,
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_CARD,
  GESTION_EMPTY,
  GESTION_SELECT_CONTENT,
  GESTION_SELECT_ITEM,
  GESTION_SELECT_TRIGGER,
} from "@/components/gestion/gestionStyles";

interface IssueListProps {
  issues: EosIssue[];
  perfiles: EosPerfil[];
  puedeEditar: boolean;
  onEditar: (issue: EosIssue) => void;
  onCambiarEstado: (issue: EosIssue, estado: EosIssueEstado) => void;
  onResolver: (issue: EosIssue) => void;
  onConvertirAcuerdo: (issue: EosIssue) => void;
  actualizandoId?: string | null;
  convirtiendoId?: string | null;
}

const CLASE_PRIORIDAD: Record<EosIssuePrioridad, string> = {
  baja: GESTION_BADGE_NEUTRAL,
  media: GESTION_BADGE_INFO,
  alta: GESTION_BADGE_WARNING,
  critica: GESTION_BADGE_DANGER,
};

const CLASE_ESTADO: Record<EosIssueEstado, string> = {
  abierto: GESTION_BADGE_INFO,
  en_analisis: GESTION_BADGE_WARNING,
  en_discusion: GESTION_BADGE_WARNING,
  en_resolucion: GESTION_BADGE_INFO,
  resuelto: GESTION_BADGE_SUCCESS,
  descartado: GESTION_BADGE_NEUTRAL,
};

export function IssueList({
  issues,
  perfiles,
  puedeEditar,
  onEditar,
  onCambiarEstado,
  onResolver,
  onConvertirAcuerdo,
  actualizandoId = null,
  convirtiendoId = null,
}: IssueListProps) {
  const [estadoFiltro, setEstadoFiltro] = useState<"todos" | EosIssueEstado>("todos");
  const [prioridadFiltro, setPrioridadFiltro] = useState<"todas" | EosIssuePrioridad>("todas");

  const nombresPorId = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const perfil of perfiles) {
      mapa.set(perfil.id, perfil.full_name || perfil.username);
    }
    return mapa;
  }, [perfiles]);

  const filtrados = useMemo(() => {
    return issues
      .filter((issue) => estadoFiltro === "todos" || issue.estado === estadoFiltro)
      .filter((issue) => prioridadFiltro === "todas" || issue.prioridad === prioridadFiltro)
      .slice()
      .sort((a, b) => {
        const ordenPrioridad =
          ORDEN_PRIORIDAD_ISSUE[a.prioridad] - ORDEN_PRIORIDAD_ISSUE[b.prioridad];
        if (ordenPrioridad !== 0) return ordenPrioridad;
        const fechaA = a.fecha_identificacion || a.created_at;
        const fechaB = b.fecha_identificacion || b.created_at;
        return fechaB.localeCompare(fechaA) || b.created_at.localeCompare(a.created_at);
      });
  }, [issues, estadoFiltro, prioridadFiltro]);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={estadoFiltro}
            onValueChange={(valor) => setEstadoFiltro(valor as "todos" | EosIssueEstado)}
          >
            <SelectTrigger
              className={cn(GESTION_SELECT_TRIGGER, "w-[180px]")}
              aria-label="Filtrar por estado"
            >
              <SelectValue placeholder="Estado" />
            </SelectTrigger>
            <SelectContent className={GESTION_SELECT_CONTENT}>
              <SelectItem value="todos" className={GESTION_SELECT_ITEM}>
                Todos los estados
              </SelectItem>
              {ESTADOS_ISSUE.map((estado) => (
                <SelectItem key={estado} value={estado} className={GESTION_SELECT_ITEM}>
                  {ETIQUETAS_ESTADO_ISSUE[estado]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={prioridadFiltro}
            onValueChange={(valor) => setPrioridadFiltro(valor as "todas" | EosIssuePrioridad)}
          >
            <SelectTrigger
              className={cn(GESTION_SELECT_TRIGGER, "w-[180px]")}
              aria-label="Filtrar por prioridad"
            >
              <SelectValue placeholder="Prioridad" />
            </SelectTrigger>
            <SelectContent className={GESTION_SELECT_CONTENT}>
              <SelectItem value="todas" className={GESTION_SELECT_ITEM}>
                Todas las prioridades
              </SelectItem>
              {PRIORIDADES_ISSUE.map((prioridad) => (
                <SelectItem
                  key={prioridad}
                  value={prioridad}
                  className={GESTION_SELECT_ITEM}
                >
                  {ETIQUETAS_PRIORIDAD_ISSUE[prioridad]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Badge
          variant="outline"
          className={cn("h-5 w-fit px-2 text-[10px] font-medium", GESTION_BADGE_NEUTRAL)}
        >
          <span className="tabular-nums">{filtrados.length}</span> de{" "}
          <span className="tabular-nums">{issues.length}</span> Issues
        </Badge>
      </div>

      {filtrados.length === 0 ? (
        <div className={GESTION_EMPTY}>
          <p className="text-xs text-slate-400">
            No hay Issues que coincidan con los filtros seleccionados.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtrados.map((issue) => {
            const siguiente = SIGUIENTE_ESTADO_IDS[issue.estado];
            const etiquetaAccion = ETIQUETAS_ACCION_IDS[issue.estado];
            const actualizando = actualizandoId === issue.id;
            const convirtiendo = convirtiendoId === issue.id;

            return (
              <div key={issue.id} className={cn(GESTION_CARD, "p-3.5")}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="break-words text-xs font-medium text-slate-100">
                        {issue.titulo}
                      </h3>
                      <Badge
                        variant="outline"
                        className={cn(
                          "h-5 px-2 text-[10px] font-medium",
                          CLASE_PRIORIDAD[issue.prioridad],
                        )}
                      >
                        {ETIQUETAS_PRIORIDAD_ISSUE[issue.prioridad]}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={cn(
                          "h-5 px-2 text-[10px] font-medium",
                          CLASE_ESTADO[issue.estado],
                        )}
                      >
                        {ETIQUETAS_ESTADO_ISSUE[issue.estado]}
                      </Badge>
                    </div>
                    {issue.descripcion && (
                      <p className="whitespace-pre-line text-[11px] leading-relaxed text-slate-400">
                        {issue.descripcion}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span>
                        Responsable:{" "}
                        {issue.owner_id
                          ? nombresPorId.get(issue.owner_id) || "Usuario"
                          : "Sin asignar"}
                      </span>
                      <span className="tabular-nums">
                        Identificado: {formatearFechaCorta(issue.fecha_identificacion)}
                      </span>
                      {issue.fecha_resolucion && (
                        <span className="tabular-nums">
                          Resuelto: {formatearFechaCorta(issue.fecha_resolucion)}
                        </span>
                      )}
                    </div>
                    {issue.estado === "resuelto" && (issue.causa_raiz || issue.resolucion) && (
                      <div className="space-y-1 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5 text-[11px] text-slate-400">
                        {issue.causa_raiz && (
                          <p>
                            <span className="font-medium text-slate-300">Causa raíz:</span>{" "}
                            {issue.causa_raiz}
                          </p>
                        )}
                        {issue.resolucion && (
                          <p>
                            <span className="font-medium text-slate-300">Resolución:</span>{" "}
                            {issue.resolucion}
                          </p>
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-[11px]">
                      {issue.ticket_id && (
                        <Link
                          to={`/helpdesk/tickets/${issue.ticket_id}`}
                          className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300 hover:underline"
                        >
                          <Ticket className="h-3.5 w-3.5" />
                          Ver ticket
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                      {issue.acuerdo_id && (
                        <Link
                          to={`/gestion/acuerdos/${issue.acuerdo_id}`}
                          className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300 hover:underline"
                        >
                          <Handshake className="h-3.5 w-3.5" />
                          Ver acuerdo
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                  </div>

                  {puedeEditar && (
                    <div className="flex shrink-0 flex-wrap gap-1.5 sm:flex-col sm:items-stretch">
                      {siguiente && (
                        <Button
                          type="button"
                          size="sm"
                          variant={siguiente === "resuelto" ? "default" : "outline"}
                          disabled={actualizando}
                          onClick={() => {
                            if (siguiente === "resuelto") {
                              onResolver(issue);
                            } else {
                              onCambiarEstado(issue, siguiente);
                            }
                          }}
                          className={cn(
                            siguiente === "resuelto"
                              ? GESTION_BUTTON_PRIMARY
                              : GESTION_BUTTON_OUTLINE,
                            "h-7 gap-1.5 px-2.5 text-[11px]",
                          )}
                        >
                          {actualizando ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : siguiente === "resuelto" ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <ArrowRight className="h-3 w-3" />
                          )}
                          {etiquetaAccion}
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={actualizando}
                        onClick={() => onEditar(issue)}
                        className={cn(
                          GESTION_BUTTON_OUTLINE,
                          "h-7 gap-1.5 px-2.5 text-[11px]",
                        )}
                      >
                        <Pencil className="h-3 w-3" />
                        Editar
                      </Button>
                      {!issue.acuerdo_id && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={convirtiendo}
                          onClick={() => onConvertirAcuerdo(issue)}
                          className={cn(
                            GESTION_BUTTON_OUTLINE,
                            "h-7 gap-1.5 px-2.5 text-[11px]",
                          )}
                        >
                          {convirtiendo ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Handshake className="h-3 w-3" />
                          )}
                          Convertir en acuerdo
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
