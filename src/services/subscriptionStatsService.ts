/**
 * Estadísticas del módulo de Gestión de Servicios (dashboard).
 * Los KPI financieros distinguen gasto mensual equivalente de pagos
 * programados efectivos (según periodicidad de cada servicio).
 */
import { supabase } from "@/integrations/supabase/client";
import { derivarEstado, gastoMensualEquivalente, hoyEnZona } from "@/services/subscriptionLogic";
import type {
  EstadoNotificacion,
  EstadoSuscripcion,
  PagoSuscripcion,
  Suscripcion,
} from "@/types/subscription";

export interface EstadisticasSuscripciones {
  total: number;
  activas: number;
  proximasVencer: number;
  vencidas: number;
  pendientesRenovacion: number;
  canceladas: number;
  suspendidas: number;
  /** Gasto mensual equivalente (activas + próximas + vencidas + pendientes). */
  gastoMensual: number;
  /** Compromiso anual equivalente (gastoMensual × 12). */
  gastoAnual: number;
  porEstado: Array<{ estado: EstadoSuscripcion; cantidad: number; color: string }>;
  porCategoria: Array<{ nombre: string; valor: number; color?: string }>;
  porProveedor: Array<{ nombre: string; valor: number; color?: string }>;
  proximosPagos: Array<{
    id: string;
    nombre: string;
    fecha: string | null;
    importe: number;
    moneda: string;
    estado: EstadoSuscripcion;
  }>;
  notificacionesPendientes: number;
  notificacionesFallidas: number;
  evolucionMensual: Array<{ mes: string; monto: number }>;
}

const COLOR_ESTADO: Partial<Record<EstadoSuscripcion, string>> = {
  activa: "#10b981",
  proxima_vencer: "#f59e0b",
  pendiente_renovacion: "#3b82f6",
  vencida: "#ef4444",
  suspendida: "#6b7280",
  cancelada: "#9ca3af",
};

export const fetchEstadisticasSuscripciones = async (): Promise<EstadisticasSuscripciones> => {
  const hoy = hoyEnZona("America/Mexico_City");

  const [{ data: rawSubs, error: subError }, { data: pagos }, { data: logs }] = await Promise.all([
    supabase
      .from("subscriptions")
      .select(`*, subscription_providers(id, nombre), subscription_categories(id, nombre)`),
    supabase
      .from("subscription_payments")
      .select("importe, moneda, pago_status, fecha_pago, subscriptions(nombre)")
      .gte("fecha_pago", isoHace12Meses())
      .eq("pago_status", "realizado"),
    supabase
      .from("subscription_notification_logs")
      .select("id, estado")
      .in("estado", ["pendiente", "fallido", "reintentando"]),
  ]);
  if (subError) throw subError;
  const subs = (rawSubs ?? []) as unknown as Suscripcion[];

  const enVigor = subs.filter((s) => s.estado !== "cancelada" && s.estado !== "suspendida");
  const conteo = (estado: EstadoSuscripcion) => subs.filter((s) => s.estado === estado).length;

  let gastoMensual = 0;
  const porCategoria = new Map<string, number>();
  const porProveedor = new Map<string, number>();
  const proximos: EstadisticasSuscripciones["proximosPagos"] = [];

  for (const raw of enVigor) {
    const sub = { ...raw, estado: derivarEstado(raw, hoy) };
    const costoMensual = gastoMensualEquivalente(sub);
    gastoMensual += costoMensual;

    const cat = nombreDe(sub.subscription_categories, sub.categoria_id, "Sin categoría");
    porCategoria.set(cat, (porCategoria.get(cat) ?? 0) + costoMensual);

    const prov = nombreDe(sub.subscription_providers, sub.proveedor_id, "Sin proveedor");
    porProveedor.set(prov, (porProveedor.get(prov) ?? 0) + costoMensual);

    const fechaAgenda = sub.proximo_cargo || sub.fecha_proxima_renovacion || sub.fecha_vencimiento;
    if (fechaAgenda && fechaAgenda <= isoA90Dias(hoy)) {
      proximos.push({
        id: sub.id,
        nombre: sub.nombre,
        fecha: fechaAgenda,
        importe: (Number(sub.importe) || 0) * (1 + (Number(sub.impuestos_pct) || 0) / 100),
        moneda: sub.moneda || "MXN",
        estado: sub.estado,
      });
    }
  }

  proximos.sort((a, b) => (a.fecha < b.fecha ? -1 : 1));

  // Evolución del gasto: pagos realizados por mes (últimos 12 meses)
  const pagosList = (pagos ?? []) as unknown as Array<
    PagoSuscripcion & { fecha_pago: string | null }
  >;
  const evolucionLimpia = new Map<string, number>();
  for (const pago of pagosList) {
    if (!pago.fecha_pago) continue;
    const mes = pago.fecha_pago.slice(0, 7);
    evolucionLimpia.set(mes, (evolucionLimpia.get(mes) ?? 0) + (Number(pago.importe) || 0));
  }

  const estados: EstadoSuscripcion[] = [
    "activa",
    "proxima_vencer",
    "pendiente_renovacion",
    "vencida",
    "suspendida",
    "cancelada",
  ];
  const porEstado = estados
    .map((estado) => ({
      estado,
      cantidad:
        estado === "activa" || estado === "proxima_vencer" || estado === "vencida"
          ? subs.filter((s) => derivarEstado(s, hoy) === estado).length
          : conteo(estado),
      color: COLOR_ESTADO[estado] ?? "#94a3b8",
    }))
    .filter((r) => r.cantidad > 0);

  const logsArr = (logs ?? []) as unknown as Array<{ id: string; estado: EstadoNotificacion }>;

  return {
    total: subs.length,
    activas: porEstado.find((e) => e.estado === "activa")?.cantidad ?? 0,
    proximasVencer: porEstado.find((e) => e.estado === "proxima_vencer")?.cantidad ?? 0,
    vencidas: porEstado.find((e) => e.estado === "vencida")?.cantidad ?? 0,
    pendientesRenovacion: conteo("pendiente_renovacion"),
    canceladas: conteo("cancelada"),
    suspendidas: conteo("suspendida"),
    gastoMensual,
    gastoAnual: gastoMensual * 12,
    porEstado,
    porCategoria: [...porCategoria.entries()]
      .map(([nombre, valor], i) => ({
        nombre,
        valor,
        color: COLOR_PALETTE[i % COLOR_PALETTE.length],
      }))
      .sort((a, b) => b.valor - a.valor),
    porProveedor: [...porProveedor.entries()]
      .map(([nombre, valor], i) => ({
        nombre,
        valor,
        color: COLOR_PALETTE[(i + 3) % COLOR_PALETTE.length],
      }))
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 6),
    proximosPagos: proximos,
    notificacionesPendientes: logsArr.filter(
      (l) => l.estado === "pendiente" || l.estado === "reintentando",
    ).length,
    notificacionesFallidas: logsArr.filter((l) => l.estado === "fallido").length,
    evolucionMensual: [...evolucionLimpia.entries()]
      .map(([mes, monto]) => ({ mes, monto }))
      .sort((a, b) => (a.mes < b.mes ? -1 : 1)),
  };
};

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

const COLOR_PALETTE = [
  "#2563eb",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#06b6d4",
  "#ec4899",
  "#84cc16",
  "#f97316",
  "#6366f1",
];

function nombreDe(rel: unknown, id: string | null | undefined, fallback: string): string {
  if (!rel) return fallback;
  if (Array.isArray(rel)) return nombreDe(rel[0], id, fallback);
  const item = rel as { nombre?: string; id?: string };
  return item?.nombre || fallback;
}

function isoHace12Meses(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 12);
  return d.toISOString().slice(0, 10);
}

function isoA90Dias(hoy: string): string {
  const [y, m, d] = hoy.split("-").map(Number);
  const t = Date.UTC(y, m - 1, d) + 90 * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}
