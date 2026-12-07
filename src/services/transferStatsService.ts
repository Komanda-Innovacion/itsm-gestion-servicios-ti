/**
 * Estadísticas de transferencias para Dashboard y Reportes
 */
import { supabase } from "@/integrations/supabase/client";
import { TransferType, UrgencyLevel, TransferWithRelations } from "@/types/transfers";

export interface TransferMonthlyStats {
  total: number;
  change: number | null;
  by_urgency: Record<UrgencyLevel, number>;
}

export interface TransferDashboardAlerts {
  pending_count: number;
  critical_escalated_count: number;
  critical_overdue_count: number;
}

const STATUS_LABELS: Record<string, string> = {
  URGENCIA_OPERATIVA: "Urgencia Operativa",
  REUBICACION_PLANEADA: "Reubicación Planeada",
  BAJA_Y_REMPLAZO: "Baja y Reemplazo",
  PRESTAMO_TEMPORAL: "Préstamo Temporal",
  REESTRUCTURACION: "Reestructuración",
  OTRO: "Otro",
};

function countByUrgency(
  rows: Array<{ urgency_level: UrgencyLevel }>,
): Record<UrgencyLevel, number> {
  const result: Record<UrgencyLevel, number> = { NORMAL: 0, ALTA: 0, CRITICA: 0 };
  for (const r of rows) {
    if (r.urgency_level in result) result[r.urgency_level] += 1;
  }
  return result;
}

export const transferStatsService = {
  async fetchMonthlyStats(dateRange?: {
    startDate: string;
    endDate: string;
  }): Promise<TransferMonthlyStats> {
    let currentQuery = supabase.from("asset_transfers").select("urgency_level");

    if (dateRange?.startDate)
      currentQuery = currentQuery.gte("request_date", `${dateRange.startDate}T00:00:00`);
    if (dateRange?.endDate)
      currentQuery = currentQuery.lte("request_date", `${dateRange.endDate}T23:59:59`);

    const { data: current } = await currentQuery;
    const currentRows = (current ?? []) as Array<{ urgency_level: UrgencyLevel }>;

    let change: number | null = null;
    if (dateRange?.startDate && dateRange?.endDate) {
      const currentStart = new Date(dateRange.startDate);
      const periodDuration = new Date(dateRange.endDate).getTime() - currentStart.getTime();
      const prevEnd = new Date(currentStart.getTime() - 1);
      const prevStart = new Date(prevEnd.getTime() - periodDuration);

      const { data: previous } = await supabase
        .from("asset_transfers")
        .select("urgency_level")
        .gte("request_date", `${prevStart.toISOString().slice(0, 10)}T00:00:00`)
        .lte("request_date", `${prevEnd.toISOString().slice(0, 10)}T23:59:59`);

      const prevCount = (previous ?? []).length;
      const currentCount = currentRows.length;
      if (prevCount === 0) change = currentCount > 0 ? 100 : 0;
      else change = ((currentCount - prevCount) / prevCount) * 100;
    }

    return {
      total: currentRows.length,
      change,
      by_urgency: countByUrgency(currentRows),
    };
  },

  async fetchRecentTransfers(limit = 10): Promise<TransferWithRelations[]> {
    const { data, error } = await supabase
      .from("asset_transfers")
      .select(`
        *,
        asset:assets(id, serial_number, brand, model, description, business_unit_id, status, is_transferable)
      `)
      .order("request_date", { ascending: false })
      .limit(limit);

    if (error) return [];
    return (data ?? []) as TransferWithRelations[];
  },

  async fetchDashboardAlerts(): Promise<TransferDashboardAlerts> {
    const { data, error } = await supabase
      .from("asset_transfers")
      .select("id, status, urgency_level, request_date")
      .in("status", ["PENDIENTE_APROBACION", "ESCALADA", "SOLICITADA"]);

    const rows = (data ?? []) as Array<{
      id: string;
      status: string;
      urgency_level: UrgencyLevel;
      request_date: string;
    }>;

    const pending = rows.filter(
      (r) => r.status === "PENDIENTE_APROBACION" || r.status === "SOLICITADA",
    );
    const escalated = rows.filter((r) => r.status === "ESCALADA");
    const cutoff = Date.now() - 24 * 3600000;
    const criticalOverdue = pending.filter(
      (r) => r.urgency_level === "CRITICA" && new Date(r.request_date).getTime() < cutoff,
    );

    return {
      pending_count: pending.length,
      critical_escalated_count: escalated.length,
      critical_overdue_count: criticalOverdue.length,
    };
  },

  /**
   * Reportes: transferencias por unidad (entrada vs salida)
   */
  async fetchTransfersByUnit(): Promise<Array<{ unit: string; entrada: number; salida: number }>> {
    const { data, error } = await supabase
      .from("asset_transfers")
      .select("from_business_unit_name, to_business_unit_name");

    if (error) return [];

    const map = new Map<string, { entrada: number; salida: number }>();
    for (const r of data ?? []) {
      if (r.to_business_unit_name) {
        const row = map.get(r.to_business_unit_name) ?? {
          unit: r.to_business_unit_name,
          entrada: 0,
          salida: 0,
        };
        row.entrada += 1;
        map.set(r.to_business_unit_name, row);
      }
      if (r.from_business_unit_name) {
        const row = map.get(r.from_business_unit_name) ?? {
          unit: r.from_business_unit_name,
          entrada: 0,
          salida: 0,
        };
        row.salida += 1;
        map.set(r.from_business_unit_name, row);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.entrada + b.salida - (a.entrada + a.salida));
  },

  /**
   * Reportes: activos con más transferencias
   */
  async fetchAssetsMostTransferred(
    limit = 10,
  ): Promise<Array<{ asset_id: string; asset_description: string; count: number }>> {
    const { data, error } = await supabase
      .from("asset_transfers")
      .select("asset_id, asset_description");

    if (error) return [];

    const map = new Map<string, { asset_id: string; asset_description: string; count: number }>();
    for (const r of data ?? []) {
      const row = map.get(r.asset_id) ?? {
        asset_id: r.asset_id,
        asset_description: r.asset_description,
        count: 0,
      };
      row.count += 1;
      map.set(r.asset_id, row);
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  },

  /**
   * Reportes: transferencias por tipo y urgencia
   */
  async fetchTransfersByTypeUrgency(): Promise<{
    by_type: Record<string, number>;
    by_urgency: Record<string, number>;
  }> {
    const { data, error } = await supabase
      .from("asset_transfers")
      .select("transfer_type, urgency_level");

    if (error) return { by_type: {}, by_urgency: {} };

    const byType: Record<string, number> = {};
    const byUrgency: Record<string, number> = {};
    for (const r of data ?? []) {
      const typeLabel = STATUS_LABELS[r.transfer_type as TransferType] ?? r.transfer_type;
      byType[typeLabel] = (byType[typeLabel] ?? 0) + 1;
      byUrgency[r.urgency_level] = (byUrgency[r.urgency_level] ?? 0) + 1;
    }
    return { by_type: byType, by_urgency: byUrgency };
  },

  /**
   * Reportes: tiempo promedio de aprobación/ejecución por urgencia
   */
  async fetchAvgTimes(): Promise<{
    approval: Record<string, number>;
    execution: Record<string, number>;
  }> {
    const { data, error } = await supabase
      .from("asset_transfers")
      .select("urgency_level, request_date, approval_date, effective_date, status");

    if (error) return { approval: {}, execution: {} };

    const approvalSum: Record<string, number> = {};
    const approvalCount: Record<string, number> = {};
    const execSum: Record<string, number> = {};
    const execCount: Record<string, number> = {};

    for (const r of data ?? []) {
      const urgency = r.urgency_level;
      if (r.approval_date) {
        const hours =
          (new Date(r.approval_date).getTime() - new Date(r.request_date).getTime()) / 3600000;
        if (hours >= 0) {
          approvalSum[urgency] = (approvalSum[urgency] ?? 0) + hours;
          approvalCount[urgency] = (approvalCount[urgency] ?? 0) + 1;
        }
      }
      if (r.effective_date) {
        const hours =
          (new Date(r.effective_date).getTime() - new Date(r.request_date).getTime()) / 3600000;
        if (hours >= 0) {
          execSum[urgency] = (execSum[urgency] ?? 0) + hours;
          execCount[urgency] = (execCount[urgency] ?? 0) + 1;
        }
      }
    }

    const avg = (sum: Record<string, number>, count: Record<string, number>) => {
      const out: Record<string, number> = {};
      for (const k of Object.keys(count)) out[k] = Math.round((sum[k] / count[k]) * 10) / 10;
      return out;
    };

    return { approval: avg(approvalSum, approvalCount), execution: avg(execSum, execCount) };
  },
};
