/**
 * Dashboard de Gestión de Servicios.
 *
 * El tablero es una cola de trabajo, no un tablero de métricas: primero lo que
 * exige decisión (vencimientos), después el dinero (gasto) y al final el
 * detalle de composición. Las cifras del resumen son enlaces al catálogo ya
 * filtrado.
 */
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { BellRing, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { fetchEstadisticasSuscripciones } from "@/services/subscriptionStatsService";
import { ejecutarCicloManual } from "@/services/subscriptionNotificationService";
import { hoyEnZona } from "@/services/subscriptionLogic";
import { ServiciosPage } from "@/components/servicios/ServiciosPage";
import { AvisoNotificaciones, ServiciosResumen } from "@/components/dashboard/servicios/ServiciosResumen";
import { AgendaVencimientos } from "@/components/dashboard/servicios/AgendaVencimientos";
import { ServiciosCharts, ServiciosDistribucion } from "@/components/dashboard/servicios/ServiciosCharts";
import { SERVICIOS_BUTTON_OUTLINE } from "@/components/servicios/serviciosStyles";

const queryKeyStats = ["subscriptionStats"] as const;

const ServiciosDashboard: React.FC = () => {
  const { toast } = useToast();
  const { isAdmin } = useAuth();
  const hoy = hoyEnZona("America/Mexico_City");

  const { data: stats, isLoading } = useQuery({
    queryKey: queryKeyStats,
    queryFn: fetchEstadisticasSuscripciones,
    staleTime: 5 * 60 * 1000,
  });

  const ejecutarCiclo = async () => {
    const r = await ejecutarCicloManual();
    if (r.ok) {
      toast({
        title: "Ciclo ejecutado",
        description: `Correo: ${r.emails_enviados ?? 0} · Slack: ${r.slack_enviados ?? 0} · Alertas: ${r.alertas_generadas ?? 0}`,
      });
    } else {
      toast({
        title: "No se pudo ejecutar el ciclo",
        description: "Revisa las notificaciones del módulo para ver el detalle del fallo.",
        variant: "destructive",
      });
    }
  };

  return (
    <ServiciosPage
      title="Gestión de servicios"
      description="Suscripciones, contratos, dominios, licencias y servicios recurrentes."
      actions={
        <>
          <Button asChild variant="outline" size="sm" className={SERVICIOS_BUTTON_OUTLINE}>
            <Link to="/servicios/notificaciones">
              <BellRing className="mr-2 h-4 w-4" aria-hidden /> Notificaciones
            </Link>
          </Button>
          {isAdmin && (
            <Button variant="outline" size="sm" className={SERVICIOS_BUTTON_OUTLINE} onClick={ejecutarCiclo}>
              <RefreshCw className="mr-2 h-4 w-4" aria-hidden /> Ejecutar ciclo ahora
            </Button>
          )}
        </>
      }
    >
      <ServiciosResumen stats={stats} cargando={isLoading} />

      {stats && (
        <AvisoNotificaciones
          fallidas={stats.notificacionesFallidas}
          pendientes={stats.notificacionesPendientes}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <AgendaVencimientos
            proximos={stats?.proximosPagos ?? []}
            cargando={isLoading}
            hoy={hoy}
          />
        </div>
        <div className="lg:col-span-1">
          <ServiciosDistribucion stats={stats} cargando={isLoading} />
        </div>
      </div>

      <ServiciosCharts stats={stats} cargando={isLoading} />
    </ServiciosPage>
  );
};

export default ServiciosDashboard;
