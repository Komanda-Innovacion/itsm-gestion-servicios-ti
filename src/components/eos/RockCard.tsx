import { Link } from "react-router-dom";
import { CalendarDays, CheckCircle2, FilePlus2, Pencil, User, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { EosRock, EosRockEstado } from "@/types/eos";
import { ETIQUETAS_ESTADO_ROCK, formatearFechaCorta, formatearNumero } from "@/lib/eos";
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_DANGER,
  GESTION_BADGE_INFO,
  GESTION_BADGE_NEUTRAL,
  GESTION_BADGE_SUCCESS,
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_CARD,
  GESTION_PROGRESS_BAR,
  GESTION_PROGRESS_TRACK,
} from "@/components/gestion/gestionStyles";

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
      return GESTION_BADGE_SUCCESS;
    case "en_riesgo":
      return GESTION_BADGE_DANGER;
    case "en_proceso":
      return GESTION_BADGE_INFO;
    case "cancelado":
      return GESTION_BADGE_NEUTRAL;
    default:
      return GESTION_BADGE_NEUTRAL;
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
    <div className={cn(GESTION_CARD, "flex h-full flex-col")}>
      <div className="space-y-2 border-b border-white/[0.06] p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-medium leading-snug text-slate-100">{rock.titulo}</h3>
          <Badge
            variant="outline"
            className={cn(
              "h-5 shrink-0 px-2 text-[10px] font-medium",
              clasesEstado(rock.estado),
            )}
          >
            {ETIQUETAS_ESTADO_ROCK[rock.estado]}
          </Badge>
        </div>
        {rock.descripcion && (
          <p className="whitespace-pre-line text-xs leading-relaxed text-slate-400">
            {rock.descripcion}
          </p>
        )}
      </div>

      <div className="flex-1 space-y-3 p-4">
        <div className="grid gap-1.5 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <User className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span>{rock.owner?.full_name || rock.owner?.username || "Sin responsable"}</span>
          </div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span className="tabular-nums">
              Límite: {rock.fecha_limite ? formatearFechaCorta(rock.fecha_limite) : "Sin fecha"}
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Avance de la Roca</span>
            <span className="font-medium text-slate-200 tabular-nums">{avance}%</span>
          </div>
          <div className={GESTION_PROGRESS_TRACK}>
            <div
              className={cn(
                GESTION_PROGRESS_BAR,
                rock.estado === "en_riesgo"
                  ? "bg-rose-500"
                  : avance === 100
                    ? "bg-emerald-500"
                    : "bg-indigo-500",
              )}
              style={{ width: `${avance}%` }}
            />
          </div>
        </div>

        {rock.acuerdo && (
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-slate-400">
                Acuerdo:{" "}
                <Link
                  to={`/gestion/acuerdos/${rock.acuerdo.id}`}
                  className="font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
                >
                  {rock.acuerdo.folio || rock.acuerdo.titulo}
                </Link>
              </span>
              <span className="text-slate-400 tabular-nums">
                {formatearNumero(rock.acuerdo.porcentaje_avance ?? 0)}% de avance
              </span>
            </div>
          </div>
        )}

        {rock.motivo_incumplimiento && (
          <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-2.5 text-[11px] text-rose-200">
            <span className="font-medium">Motivo de incumplimiento: </span>
            {rock.motivo_incumplimiento}
          </div>
        )}

        {rock.motivo_cancelacion && (
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5 text-[11px] text-slate-400">
            <span className="font-medium text-slate-300">Motivo de cancelación: </span>
            {rock.motivo_cancelacion}
          </div>
        )}
      </div>

      {puedeEditar && (
        <div className="flex flex-wrap gap-1.5 border-t border-white/[0.06] p-3">
          {!cerrado && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onEditar(rock)}
                className={cn(GESTION_BUTTON_OUTLINE, "h-7 gap-1.5 px-2.5 text-[11px]")}
              >
                <Pencil className="h-3 w-3" />
                Editar
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => onMarcarHecho(rock)}
                className={cn(GESTION_BUTTON_PRIMARY, "h-7 gap-1.5 px-2.5 text-[11px]")}
              >
                <CheckCircle2 className="h-3 w-3" />
                Marcar hecho
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onCancelar(rock)}
                className={cn(
                  GESTION_BUTTON_OUTLINE,
                  "h-7 gap-1.5 px-2.5 text-[11px] hover:text-rose-300",
                )}
              >
                <XCircle className="h-3 w-3" />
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
              className={cn(GESTION_BUTTON_OUTLINE, "h-7 gap-1.5 px-2.5 text-[11px]")}
            >
              <FilePlus2 className="h-3 w-3" />
              {creandoAcuerdo ? "Creando acuerdo..." : "Crear acuerdo"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
