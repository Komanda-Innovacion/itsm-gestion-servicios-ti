import { Link } from "react-router-dom";
import { CalendarDays, CheckCircle2, FilePlus2, Pencil, User, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { EosRock, EosRockEstado } from "@/types/eos";
import { ETIQUETAS_ESTADO_ROCK, formatearFechaCorta, formatearNumero } from "@/lib/eos";

interface RockCardProps {
  rock: EosRock;
  puedeEditar: boolean;
  creandoAcuerdo?: boolean;
  onEditar: (rock: EosRock) => void;
  onMarcarHecho: (rock: EosRock) => void;
  onCancelar: (rock: EosRock) => void;
  onCrearAcuerdo: (rock: EosRock) => void;
}

function clasesEstado(estado: EosRockEstado): string {
  switch (estado) {
    case "completado":
      return "border-transparent bg-emerald-600 text-white hover:bg-emerald-600";
    case "en_riesgo":
      return "border-transparent bg-red-600 text-white hover:bg-red-600";
    case "en_proceso":
      return "border-transparent bg-primary text-primary-foreground hover:bg-primary";
    case "cancelado":
      return "border-transparent bg-muted text-muted-foreground hover:bg-muted";
    default:
      return "border-border bg-background text-foreground";
  }
}

export function RockCard({
  rock,
  puedeEditar,
  creandoAcuerdo = false,
  onEditar,
  onMarcarHecho,
  onCancelar,
  onCrearAcuerdo,
}: RockCardProps) {
  const avance = Math.min(100, Math.max(0, rock.porcentaje_avance ?? 0));
  const cerrado = rock.estado === "completado" || rock.estado === "cancelado";

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <CardTitle className="text-base leading-snug">{rock.titulo}</CardTitle>
          <Badge className={clasesEstado(rock.estado)}>{ETIQUETAS_ESTADO_ROCK[rock.estado]}</Badge>
        </div>
        {rock.descripcion && (
          <p className="whitespace-pre-line text-sm text-muted-foreground">{rock.descripcion}</p>
        )}
      </CardHeader>

      <CardContent className="flex-1 space-y-4">
        <div className="grid gap-2 text-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            <User className="h-4 w-4 shrink-0" />
            <span>{rock.owner?.full_name || rock.owner?.username || "Sin responsable"}</span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <CalendarDays className="h-4 w-4 shrink-0" />
            <span>
              Fecha límite: {rock.fecha_limite ? formatearFechaCorta(rock.fecha_limite) : "Sin fecha"}
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Avance del Rock</span>
            <span className="font-medium">{avance}%</span>
          </div>
          <Progress value={avance} />
        </div>

        {rock.acuerdo && (
          <div className="rounded-md border bg-muted/40 p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-muted-foreground">Acuerdo vinculado: </span>
                <Link
                  to={`/gestion/acuerdos/${rock.acuerdo.id}`}
                  className="font-medium text-primary hover:underline"
                >
                  {rock.acuerdo.folio || rock.acuerdo.titulo}
                </Link>
              </div>
              <Badge variant="outline">
                Avance del acuerdo: {formatearNumero(rock.acuerdo.porcentaje_avance ?? 0)}%
              </Badge>
            </div>
          </div>
        )}

        {rock.motivo_incumplimiento && (
          <div className="rounded-md border border-destructive/40 p-3 text-sm">
            <span className="font-medium">Motivo de incumplimiento: </span>
            {rock.motivo_incumplimiento}
          </div>
        )}

        {rock.motivo_cancelacion && (
          <div className="rounded-md border bg-muted/40 p-3 text-sm">
            <span className="font-medium">Motivo de cancelación: </span>
            {rock.motivo_cancelacion}
          </div>
        )}
      </CardContent>

      {puedeEditar && (
        <CardFooter className="flex flex-wrap gap-2 border-t pt-4">
          {!cerrado && (
            <>
              <Button type="button" variant="outline" size="sm" onClick={() => onEditar(rock)}>
                <Pencil className="mr-2 h-4 w-4" />
                Editar
              </Button>
              <Button type="button" size="sm" onClick={() => onMarcarHecho(rock)}>
                <CheckCircle2 className="mr-2 h-4 w-4" />
                Marcar hecho
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onCancelar(rock)}
              >
                <XCircle className="mr-2 h-4 w-4" />
                Cancelar
              </Button>
            </>
          )}
          {!rock.acuerdo_id && rock.estado !== "cancelado" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={creandoAcuerdo}
              onClick={() => onCrearAcuerdo(rock)}
            >
              <FilePlus2 className="mr-2 h-4 w-4" />
              {creandoAcuerdo ? "Creando acuerdo..." : "Crear acuerdo"}
            </Button>
          )}
        </CardFooter>
      )}
    </Card>
  );
}
