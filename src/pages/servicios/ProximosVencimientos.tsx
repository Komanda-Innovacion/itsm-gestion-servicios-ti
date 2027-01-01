/**
 * Agenda de vencimientos: cola de renovaciones y cargos programados.
 *
 * La lista se agrupa por urgencia (vencido, esta semana, próximos 30 días,
 * más adelante) en lugar de una cronología plana: el responsable de servicios
 * necesita ver primero lo que ya venció. Los días se calculan contra el «hoy»
 * de la zona horaria del módulo, no contra la hora local del navegador.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { fetchSuscripciones } from "@/services/subscriptionService";
import { derivarEstado, formatearMoneda, hoyEnZona } from "@/services/subscriptionLogic";
import { ETIQUETAS_PERIODICIDAD } from "@/types/subscription";
import { ServiciosPage } from "@/components/servicios/ServiciosPage";
import { ServiciosVacio } from "@/components/servicios/ServiciosVacio";
import { VencimientoChip, diasRestantes } from "@/components/servicios/Vencimiento";
import { UMBRAL_CRITICO_DIAS } from "@/components/servicios/servicios-tokens";
import { SERVICIOS_BUTTON_OUTLINE } from "@/components/servicios/serviciosStyles";

const RANGOS = [
  { valor: 15, etiqueta: "15 días" },
  { valor: 30, etiqueta: "30 días" },
  { valor: 60, etiqueta: "60 días" },
  { valor: 90, etiqueta: "90 días" },
  { valor: 180, etiqueta: "180 días" },
];

const ProximosVencimientos: React.FC = () => {
  const [dias, setDias] = useState(30);
  const hoy = hoyEnZona("America/Mexico_City");

  const { data: suscripciones, isLoading } = useQuery({
    queryKey: ["subscriptionsVencimientos"],
    queryFn: () => fetchSuscripciones(),
    staleTime: 5 * 60 * 1000,
  });

  const vencimientos = useMemo(
    () =>
      (suscripciones ?? [])
        .filter((s) => s.estado !== "cancelada" && s.estado !== "suspendida")
        .map((s) => {
          const fecha = s.proximo_cargo || s.fecha_proxima_renovacion || s.fecha_vencimiento;
          return {
            sub: { ...s, estado: derivarEstado(s, hoy) },
            fecha,
            restantes: diasRestantes(hoy, fecha),
          };
        })
        .filter((x) => x.fecha && x.restantes !== null && x.restantes <= dias)
        .sort((a, b) => (a.restantes ?? 0) - (b.restantes ?? 0)),
    [suscripciones, dias, hoy],
  );

  const grupos = useMemo(() => {
    const base = { vencidos: [], semana: [], mes: [], despues: [] } as Record<
      string,
      typeof vencimientos
    >;
    for (const item of vencimientos) {
      const d = item.restantes ?? 0;
      if (d < 0) base.vencidos.push(item);
      else if (d <= UMBRAL_CRITICO_DIAS) base.semana.push(item);
      else if (d <= 30) base.mes.push(item);
      else base.despues.push(item);
    }
    return base;
  }, [vencimientos]);

  const comprometido = vencimientos.reduce<Record<string, number>>((acc, v) => {
    const moneda = v.sub.moneda || "MXN";
    acc[moneda] =
      (acc[moneda] ?? 0) +
      (Number(v.sub.importe) || 0) * (1 + (Number(v.sub.impuestos_pct) || 0) / 100);
    return acc;
  }, {});
  const totalComprometido = Object.entries(comprometido)
    .map(([moneda, importe]) => formatearMoneda(importe, moneda))
    .join(" · ");

  const secciones = [
    { clave: "vencidos", titulo: "Vencidos", items: grupos.vencidos, critico: true },
    { clave: "semana", titulo: "Vence esta semana", items: grupos.semana, critico: false },
    { clave: "mes", titulo: "Próximos 30 días", items: grupos.mes, critico: false },
    { clave: "despues", titulo: "Más adelante", items: grupos.despues, critico: false },
  ].filter((s) => s.items.length > 0);

  return (
    <ServiciosPage
      title="Próximos vencimientos"
      description="Compromisos de renovación y pago agrupados por urgencia."
      actions={
        <div
          role="group"
          aria-label="Ventana de vencimientos"
          className="flex flex-wrap gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] p-1"
        >
          {RANGOS.map((r) => (
            <button
              key={r.valor}
              type="button"
              onClick={() => setDias(r.valor)}
              aria-pressed={dias === r.valor}
              className={cn(
                "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20",
                dias === r.valor
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-100",
              )}
            >
              {r.etiqueta}
            </button>
          ))}
        </div>
      }
    >
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : vencimientos.length === 0 ? (
        <section className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#131722]">
          <ServiciosVacio
            icon={CalendarCheck2}
            titulo="Sin vencimientos en la ventana seleccionada"
            descripcion={`No hay cargos ni renovaciones programados en los próximos ${dias} días.`}
            accion={
              dias !== 180 ? (
                <Button
                  variant="outline"
                  size="sm"
                  className={SERVICIOS_BUTTON_OUTLINE}
                  onClick={() => setDias(180)}
                >
                  Ampliar a 180 días
                </Button>
              ) : undefined
            }
          />
        </section>
      ) : (
        <div className="space-y-4">
          <p className="type-meta px-1 tabular-nums">
            <span className="font-medium text-slate-100 tabular-nums">
              {vencimientos.length} {vencimientos.length === 1 ? "vencimiento" : "vencimientos"}
            </span>{" "}
            · <span className="tabular-nums">{totalComprometido}</span> comprometidos en los
            próximos {dias} días
          </p>

          {secciones.map((seccion) => (
            <section
              key={seccion.clave}
              aria-label={seccion.titulo}
              className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#131722]"
            >
              <header
                className={cn(
                  "flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-2.5",
                  seccion.critico && "bg-rose-500/5",
                )}
              >
                <h2 className="type-section-title">{seccion.titulo}</h2>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {seccion.items.length}
                </span>
              </header>
              <ul className="divide-y">
                {seccion.items.map(({ sub, fecha }) => (
                  <li key={sub.id}>
                    <Link
                      to={`/servicios/suscripciones/${sub.id}`}
                      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500/30"
                    >
                      <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]">
                        <span className="text-base font-semibold leading-none tabular-nums">
                          {fecha ? format(new Date(`${fecha}T12:00:00`), "d") : "—"}
                        </span>
                        <span className="mt-0.5 text-[10px] tabular-nums text-slate-400">
                          {fecha ? format(new Date(`${fecha}T12:00:00`), "MMM", { locale: es }) : ""}
                        </span>
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{sub.nombre}</p>
                        <p className="type-meta truncate">
                          {Array.isArray(sub.subscription_providers)
                            ? sub.subscription_providers[0]?.nombre
                            : sub.subscription_providers?.nombre}{" "}
                          · {ETIQUETAS_PERIODICIDAD[sub.periodicidad]}
                        </p>
                      </div>

                      <span className="hidden whitespace-nowrap text-sm font-semibold tabular-nums sm:block">
                        {formatearMoneda(
                          (Number(sub.importe) || 0) * (1 + (Number(sub.impuestos_pct) || 0) / 100),
                          sub.moneda,
                        )}
                      </span>

                      <VencimientoChip hoy={hoy} fecha={fecha} className="shrink-0 text-[11px] sm:text-xs" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </ServiciosPage>
  );
};

export default ProximosVencimientos;
