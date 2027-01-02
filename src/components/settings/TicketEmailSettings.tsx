import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Inbox,
  LoaderCircle,
  MailCheck,
  MessageSquareReply,
  RefreshCw,
  Send,
  ShieldAlert,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import {
  TICKET_EMAIL_SETTINGS_QUERY_KEY,
  useTicketEmailSettings,
} from "@/hooks/useTicketEmailSettings";
import { invalidateTicketEmailSettingsCache } from "@/services/notificationService";
import {
  ticketEmailSettingsService,
  type CategoriaCorreoTicket,
  type ConfiguracionCorreosTicket,
} from "@/services/ticketEmailSettingsService";

interface DefinicionEnvio {
  clave: CategoriaCorreoTicket;
  titulo: string;
  descripcion: string;
  /** Correos concretos que cubre esta categoría. */
  alcance: string;
  icono: typeof Inbox;
}

const DEFINICIONES: readonly DefinicionEnvio[] = [
  {
    clave: "recepcion",
    titulo: "Correo de recepción",
    descripcion:
      "Acuse de recibo al cliente cuando se crea un ticket (alta desde la app, el Portal de Soporte o por correo electrónico).",
    alcance: "Ticket creado",
    icono: Inbox,
  },
  {
    clave: "respuesta",
    titulo: "Correo de respuesta",
    descripcion:
      "Avisos al cliente durante la atención: comentarios del equipo y cambios de estado del ticket.",
    alcance: "Comentarios y cambios de estado",
    icono: MessageSquareReply,
  },
  {
    clave: "asignacion",
    titulo: "Correo de asignación",
    descripcion:
      "Aviso al cliente cuando un agente asigna o reasigna el ticket a otro técnico.",
    alcance: "Asignación y reasignación del ticket",
    icono: UserPlus,
  },
  {
    clave: "asignacion_agente",
    titulo: "Correo de asignación al agente",
    descripcion:
      "Aviso interno al agente que recibe el ticket cuando se le asigna o reasigna.",
    alcance: "Correo al agente asignado (folio, cliente/sucursal, prioridad/SLA y quién lo asignó)",
    icono: UserCheck,
  },
  {
    clave: "cierre",
    titulo: "Correo de cierre",
    descripcion:
      "Aviso de ticket cerrado, con el comentario de cierre y el enlace a la encuesta de satisfacción.",
    alcance: "Ticket cerrado",
    icono: MailCheck,
  },
];

const CLAVE_A_BANDERA: Record<
  CategoriaCorreoTicket,
  | "envio_recepcion"
  | "envio_respuesta"
  | "envio_asignacion"
  | "envio_asignacion_agente"
  | "envio_cierre"
> = {
  recepcion: "envio_recepcion",
  respuesta: "envio_respuesta",
  asignacion: "envio_asignacion",
  asignacion_agente: "envio_asignacion_agente",
  cierre: "envio_cierre",
};

/**
 * Configuración → Correos de tickets.
 *
 * Solo visible para admin/owner (pestaña gateada en Settings.tsx y escritura
 * protegida por RLS con public.is_admin()).
 *
 * Permite activar o desactivar por separado el correo de recepción, el de
 * respuesta, el de asignación al cliente, el de asignación al agente y el de
 * cierre. Desactivar una categoría no afecta al ticket: solo deja de salir ese
 * correo. Las notificaciones en la app (push y campana) siguen funcionando siempre.
 */
export function TicketEmailSettings() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { configuracion, cargando, error, refetch } = useTicketEmailSettings();

  // Solo se guarda lo que el usuario tocó (dirty). El valor efectivo de cada
  // interruptor se deriva de la configuración guardada: así el formulario
  // refleja siempre lo que hay en la base y no hace falta sincronizar con un
  // efecto cuando llegan datos nuevos.
  const [cambios, setCambios] = useState<Partial<ConfiguracionCorreosTicket>>({});

  const borrador = useMemo<ConfiguracionCorreosTicket>(
    () => ({
      envio_recepcion:
        cambios.envio_recepcion ?? configuracion.envio_recepcion,
      envio_respuesta:
        cambios.envio_respuesta ?? configuracion.envio_respuesta,
      envio_asignacion:
        cambios.envio_asignacion ?? configuracion.envio_asignacion,
      envio_asignacion_agente:
        cambios.envio_asignacion_agente ?? configuracion.envio_asignacion_agente,
      envio_cierre: cambios.envio_cierre ?? configuracion.envio_cierre,
    }),
    [cambios, configuracion],
  );

  const hayCambios = useMemo(
    () =>
      borrador.envio_recepcion !== configuracion.envio_recepcion ||
      borrador.envio_respuesta !== configuracion.envio_respuesta ||
      borrador.envio_asignacion !== configuracion.envio_asignacion ||
      borrador.envio_asignacion_agente !== configuracion.envio_asignacion_agente ||
      borrador.envio_cierre !== configuracion.envio_cierre,
    [borrador, configuracion],
  );

  const guardar = useMutation({
    mutationFn: async () =>
      ticketEmailSettingsService.guardar(borrador, user?.id ?? null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: TICKET_EMAIL_SETTINGS_QUERY_KEY });
      setCambios({});
      // El servicio de notificaciones cachea la configuración 30 s: sin
      // invalidarla, el cambio no se notaría hasta que pasara ese tiempo.
      invalidateTicketEmailSettingsCache();
      toast.success("Configuración de correos guardada.");
    },
    onError: (error: Error) => {
      toast.error(
        error?.message ??
          "No se pudo guardar la configuración. Verifica tus permisos de administrador e inténtalo de nuevo.",
      );
    },
  });

  if (cargando) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 p-6 text-muted-foreground">
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Cargando configuración de correos…
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="space-y-3 p-6">
          <p className="text-sm text-destructive">
            No se pudo leer la configuración de correos. Si acabas de desplegar este
            cambio, es probable que la migración{" "}
            <code className="font-mono">20261223120000_ticket_email_settings</code> aún no
            esté aplicada en la base de datos.
          </p>
          <Button variant="outline" size="sm" className="gap-2" onClick={() => void refetch()}>
            <RefreshCw className="h-4 w-4" />
            Reintentar
          </Button>
        </CardContent>
      </Card>
    );
  }

  const activos = DEFINICIONES.filter((d) => borrador[CLAVE_A_BANDERA[d.clave]]).length;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Send className="h-5 w-5 text-muted-foreground" />
                Correos de tickets
              </CardTitle>
              <CardDescription>
                Decide qué correos del ticket se envían: avisos al cliente y el aviso interno al
                agente cuando se le asigna o reasigna un ticket. Puedes activar y desactivar cada
                tipo por separado; los que dejes apagados simplemente no se envían. Las
                notificaciones en la app (push y campana) no cambian.
              </CardDescription>
            </div>
            <Badge variant="secondary" className="tabular-nums">
              {activos} de {DEFINICIONES.length} activos
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {DEFINICIONES.map((definicion) => {
            const Icono = definicion.icono;
            const bandera = CLAVE_A_BANDERA[definicion.clave];
            const habilitado = borrador[bandera];
            return (
              <div key={definicion.clave} className="flex items-center gap-4 rounded-lg border p-4">
                <Icono className="h-5 w-5 shrink-0 text-indigo-400" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{definicion.titulo}</p>
                    <Badge
                      variant="outline"
                      className={
                        habilitado
                          ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
                          : "border-white/10 bg-white/[0.04] text-slate-400"
                      }
                    >
                      {habilitado ? "Activo" : "Desactivado"}
                    </Badge>
                  </div>
                  <p className="type-meta">{definicion.descripcion}</p>
                  <p className="type-meta mt-1 text-xs">Cubre: {definicion.alcance}.</p>
                </div>
                <Switch
                  checked={habilitado}
                  className="data-[state=checked]:bg-indigo-600"
                  onCheckedChange={(valor) =>
                    setCambios((prev) => ({ ...prev, [bandera]: valor }))
                  }
                  aria-label={`Activar o desactivar el ${definicion.titulo.toLowerCase()}`}
                />
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card className="border-muted">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="h-4 w-4 text-muted-foreground" />
            Alcance de los cambios
          </CardTitle>
          <CardDescription>
            El control se aplica en el servidor: si un tipo está desactivado, el correo no sale
            aunque la aplicación intente enviarlo. El cambio aplica a los tickets que se
            notifiquen después de guardarlo; los correos ya enviados no se deshacen.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            Los tickets siguen su flujo normal en todos los casos: la información del ticket, su
            historial y las notificaciones internas no dependen de que se envíe el correo.
          </p>
          <p>
            Si necesitas volver al comportamiento inicial, activa todos los tipos y guarda.
          </p>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {hayCambios && (
          <Button
            variant="outline"
            onClick={() => setCambios({})}
            disabled={guardar.isPending}
          >
            Descartar cambios
          </Button>
        )}
        <Button
          onClick={() => guardar.mutate()}
          disabled={guardar.isPending || !hayCambios}
          className="bg-indigo-600 text-white hover:bg-indigo-500"
        >
          {guardar.isPending ? "Guardando…" : "Guardar cambios"}
        </Button>
      </div>
    </div>
  );
}

export default TicketEmailSettings;
