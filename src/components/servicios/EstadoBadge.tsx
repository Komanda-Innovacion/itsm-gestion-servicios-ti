/**
 * Badges de estado del módulo de Servicios.
 *
 * Todos usan tintes semánticos dark-safe (borde + fondo translúcido + texto) y
 * un punto de estado, de modo que el indicador se lee igual en modo claro y
 * oscuro y no depende sólo del color.
 */
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Mail, MessageSquare } from "lucide-react";
import {
  ETIQUETAS_EJECUCION,
  ETIQUETAS_ESTADO,
  ETIQUETAS_NOTIFICACION,
  ETIQUETAS_PAGO,
  type CanalNotificacion,
  type EstadoEjecucion,
  type EstadoNotificacion,
  type EstadoPago,
  type EstadoSuscripcion,
} from "@/types/subscription";
import { PUNTO, TINTE } from "./servicios-tokens";

const TINTE_ESTADO: Record<EstadoSuscripcion, string> = {
  activa: TINTE.ok,
  proxima_vencer: TINTE.aviso,
  pendiente_renovacion: TINTE.info,
  vencida: TINTE.peligro,
  suspendida: TINTE.neutro,
  cancelada: TINTE.neutro,
};

const PUNTO_ESTADO: Record<EstadoSuscripcion, string> = {
  activa: PUNTO.ok,
  proxima_vencer: PUNTO.aviso,
  pendiente_renovacion: PUNTO.info,
  vencida: PUNTO.peligro,
  suspendida: PUNTO.neutro,
  cancelada: PUNTO.neutro,
};

const TINTE_PAGO: Record<EstadoPago, string> = {
  pendiente: TINTE.aviso,
  realizado: TINTE.ok,
  vencido: TINTE.peligro,
  cancelado: TINTE.neutro,
};

const PUNTO_PAGO: Record<EstadoPago, string> = {
  pendiente: PUNTO.aviso,
  realizado: PUNTO.ok,
  vencido: PUNTO.peligro,
  cancelado: PUNTO.neutro,
};

const TINTE_NOTIFICACION: Record<EstadoNotificacion, string> = {
  pendiente: TINTE.aviso,
  enviado: TINTE.ok,
  fallido: TINTE.peligro,
  reintentando: TINTE.info,
  cancelado: TINTE.neutro,
};

const PUNTO_NOTIFICACION: Record<EstadoNotificacion, string> = {
  pendiente: PUNTO.aviso,
  enviado: PUNTO.ok,
  fallido: PUNTO.peligro,
  reintentando: PUNTO.info,
  cancelado: PUNTO.neutro,
};

const TINTE_EJECUCION: Record<EstadoEjecucion, string> = {
  exitoso: TINTE.ok,
  parcial: TINTE.aviso,
  error: TINTE.peligro,
  en_proceso: TINTE.info,
};

const PUNTO_EJECUCION: Record<EstadoEjecucion, string> = {
  exitoso: PUNTO.ok,
  parcial: PUNTO.aviso,
  error: PUNTO.peligro,
  en_proceso: PUNTO.info,
};

function PuntoEstado({ className }: { className: string }) {
  return <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", className)} aria-hidden />;
}

export const EstadoSuscripcionBadge = ({
  estado,
  className,
}: {
  estado: EstadoSuscripcion;
  className?: string;
}) => (
  <Badge
    variant="outline"
    className={cn("gap-1.5 whitespace-nowrap font-medium", TINTE_ESTADO[estado], className)}
  >
    <PuntoEstado className={PUNTO_ESTADO[estado]} />
    {ETIQUETAS_ESTADO[estado]}
  </Badge>
);

export const EstadoPagoBadge = ({
  estado,
  className,
}: {
  estado: EstadoPago;
  className?: string;
}) => (
  <Badge
    variant="outline"
    className={cn("gap-1.5 whitespace-nowrap font-medium", TINTE_PAGO[estado], className)}
  >
    <PuntoEstado className={PUNTO_PAGO[estado]} />
    {ETIQUETAS_PAGO[estado]}
  </Badge>
);

export const EstadoNotificacionBadge = ({
  estado,
  className,
}: {
  estado: EstadoNotificacion;
  className?: string;
}) => (
  <Badge
    variant="outline"
    className={cn("gap-1.5 whitespace-nowrap font-medium", TINTE_NOTIFICACION[estado], className)}
  >
    <PuntoEstado className={PUNTO_NOTIFICACION[estado]} />
    {ETIQUETAS_NOTIFICACION[estado]}
  </Badge>
);

export const EstadoEjecucionBadge = ({
  estado,
  className,
}: {
  estado: string;
  className?: string;
}) => {
  const clave = (estado in ETIQUETAS_EJECUCION ? estado : "en_proceso") as EstadoEjecucion;
  return (
    <Badge
      variant="outline"
      className={cn("gap-1.5 whitespace-nowrap font-medium", TINTE_EJECUCION[clave], className)}
    >
      <PuntoEstado className={PUNTO_EJECUCION[clave]} />
      {ETIQUETAS_EJECUCION[clave]}
    </Badge>
  );
};

/** Canal de envío con su icono (correo / Slack). */
export const CanalNotificacionPill = ({
  canal,
  className,
}: {
  canal: CanalNotificacion;
  className?: string;
}) => (
  <span className={cn("inline-flex items-center gap-1.5 text-sm", className)}>
    {canal === "email" ? (
      <Mail className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
    ) : (
      <MessageSquare className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
    )}
    {canal === "email" ? "Correo" : "Slack"}
  </span>
);

/** Indicador genérico de registro activo/inactivo. */
export const ActivoBadge = ({ activo }: { activo: boolean }) => (
  <Badge
    variant="outline"
    className={cn(
      "gap-1.5 whitespace-nowrap font-medium",
      activo ? TINTE.ok : TINTE.neutro,
    )}
  >
    <PuntoEstado className={activo ? PUNTO.ok : PUNTO.neutro} />
    {activo ? "Activo" : "Inactivo"}
  </Badge>
);
