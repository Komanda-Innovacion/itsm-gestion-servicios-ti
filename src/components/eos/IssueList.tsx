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
import { Card, CardContent } from "@/components/ui/card";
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

const VARIANTE_PRIORIDAD: Record<
  EosIssuePrioridad,
  "secondary" | "default" | "destructive" | "outline"
> = {
  baja: "outline",
  media: "secondary",
  alta: "default",
  critica: "destructive",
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
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <Select
            value={estadoFiltro}
            onValueChange={(valor) => setEstadoFiltro(valor as "todos" | EosIssueEstado)}
          >
            <SelectTrigger className="w-[190px]" aria-label="Filtrar por estado">
              <SelectValue placeholder="Estado" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos los estados</SelectItem>
              {ESTADOS_ISSUE.map((estado) => (
                <SelectItem key={estado} value={estado}>
                  {ETIQUETAS_ESTADO_ISSUE[estado]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={prioridadFiltro}
            onValueChange={(valor) => setPrioridadFiltro(valor as "todas" | EosIssuePrioridad)}
          >
            <SelectTrigger className="w-[190px]" aria-label="Filtrar por prioridad">
              <SelectValue placeholder="Prioridad" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas las prioridades</SelectItem>
              {PRIORIDADES_ISSUE.map((prioridad) => (
                <SelectItem key={prioridad} value={prioridad}>
                  {ETIQUETAS_PRIORIDAD_ISSUE[prioridad]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Badge variant="outline">
          {filtrados.length} de {issues.length} Issues
        </Badge>
      </div>

      {filtrados.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            No hay Issues que coincidan con los filtros seleccionados.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtrados.map((issue) => {
            const siguiente = SIGUIENTE_ESTADO_IDS[issue.estado];
            const etiquetaAccion = ETIQUETAS_ACCION_IDS[issue.estado];
            const actualizando = actualizandoId === issue.id;
            const convirtiendo = convirtiendoId === issue.id;

            return (
              <Card key={issue.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-medium break-words">{issue.titulo}</h3>
                        <Badge variant={VARIANTE_PRIORIDAD[issue.prioridad]}>
                          {ETIQUETAS_PRIORIDAD_ISSUE[issue.prioridad]}
                        </Badge>
                        <Badge variant="outline">
                          {ETIQUETAS_ESTADO_ISSUE[issue.estado]}
                        </Badge>
                      </div>
                      {issue.descripcion && (
                        <p className="whitespace-pre-line text-sm text-muted-foreground">
                          {issue.descripcion}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span>
                          Responsable:{" "}
                          {issue.owner_id
                            ? nombresPorId.get(issue.owner_id) || "Usuario"
                            : "Sin asignar"}
                        </span>
                        <span>
                          Identificado: {formatearFechaCorta(issue.fecha_identificacion)}
                        </span>
                        {issue.fecha_resolucion && (
                          <span>Resuelto: {formatearFechaCorta(issue.fecha_resolucion)}</span>
                        )}
                      </div>
                      {issue.estado === "resuelto" && (issue.causa_raiz || issue.resolucion) && (
                        <div className="space-y-1 rounded-md border bg-muted/40 p-3 text-sm">
                          {issue.causa_raiz && (
                            <p>
                              <span className="font-medium">Causa raíz:</span> {issue.causa_raiz}
                            </p>
                          )}
                          {issue.resolucion && (
                            <p>
                              <span className="font-medium">Resolución:</span> {issue.resolucion}
                            </p>
                          )}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-3 text-sm">
                        {issue.ticket_id && (
                          <Link
                            to={`/helpdesk/tickets/${issue.ticket_id}`}
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            <Ticket className="h-4 w-4" />
                            Ver ticket
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        )}
                        {issue.acuerdo_id && (
                          <Link
                            to={`/gestion/acuerdos/${issue.acuerdo_id}`}
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            <Handshake className="h-4 w-4" />
                            Ver acuerdo
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    </div>

                    {puedeEditar && (
                      <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-stretch">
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
                          >
                            {actualizando ? (
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            ) : siguiente === "resuelto" ? (
                              <CheckCircle2 className="mr-2 h-4 w-4" />
                            ) : (
                              <ArrowRight className="mr-2 h-4 w-4" />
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
                        >
                          <Pencil className="mr-2 h-4 w-4" />
                          Editar
                        </Button>
                        {!issue.acuerdo_id && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={convirtiendo}
                            onClick={() => onConvertirAcuerdo(issue)}
                          >
                            {convirtiendo ? (
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            ) : (
                              <Handshake className="mr-2 h-4 w-4" />
                            )}
                            Convertir en acuerdo
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
