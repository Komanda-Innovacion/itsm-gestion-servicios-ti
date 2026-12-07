import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";
import type {
  Acuerdo,
  AcuerdoParticipante,
  AcuerdoComentario,
  AcuerdoAdjunto,
  AcuerdoHistorial,
  AcuerdoRelacion,
  AcuerdoDashboardData,
  AcuerdoFilters,
  CreateAcuerdoInput,
  UpdateAcuerdoInput,
} from "@/types/acuerdos";

async function fetchProfiles() {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, username, role")
    .order("full_name");
  if (error) throw error;
  return data || [];
}

export const acuerdoService = {
  async fetchPage(
    filters: AcuerdoFilters = {},
    pagination: PaginationParams = {},
  ): Promise<PaginatedResult<Acuerdo>> {
    const { page, pageSize, from, to } = normalizePagination(pagination);

    let query = supabase
      .from("acuerdos")
      .select(
        `*,
        responsable:profiles!acuerdos_responsable_principal_fkey(id, full_name),
        creador:profiles!acuerdos_created_by_fkey(id, full_name),
        unidad_negocio:business_units(id, name)`,
        { count: "exact" },
      );

    if (filters.search) {
      query = query.or(
        `titulo.ilike.%${filters.search}%,descripcion.ilike.%${filters.search}%,folio.ilike.%${filters.search}%`,
      );
    }
    if (filters.estado && filters.estado !== "todos") {
      query = query.eq("estado", filters.estado);
    }
    if (filters.responsable) {
      query = query.eq("responsable_principal", filters.responsable);
    }
    if (filters.area) {
      query = query.eq("area", filters.area);
    }
    if (filters.prioridad && filters.prioridad !== "todas") {
      query = query.eq("prioridad", filters.prioridad);
    }
    if (filters.proyecto) {
      query = query.eq("proyecto", filters.proyecto);
    }
    if (filters.unidad_negocio) {
      query = query.eq("unidad_negocio_id", filters.unidad_negocio);
    }
    if (filters.serie_id && filters.serie_id !== "todas") {
      const { data: minutas, error: minutasError } = await supabase
        .from("meeting_minutes")
        .select("id")
        .eq("series_id", filters.serie_id);
      if (minutasError) throw minutasError;
      if (!minutas || minutas.length === 0) {
        return buildPaginatedResult([] as Acuerdo[], 0, page, pageSize);
      }
      query = query.eq("origen", "minuta").in(
        "origen_id",
        minutas.map((m) => m.id),
      );
    }
    if (filters.origen && filters.origen !== "todos") {
      query = query.eq("origen", filters.origen);
    }
    if (filters.fecha_compromiso_desde) {
      query = query.gte("fecha_compromiso", filters.fecha_compromiso_desde);
    }
    if (filters.fecha_compromiso_hasta) {
      query = query.lte("fecha_compromiso", filters.fecha_compromiso_hasta);
    }

    const { data, error, count } = await query
      .order("fecha_creacion", { ascending: false })
      .range(from, to);

    if (error) throw error;

    return buildPaginatedResult((data ?? []) as Acuerdo[], count ?? 0, page, pageSize);
  },

  async fetchAll(filters?: AcuerdoFilters): Promise<Acuerdo[]> {
    let query = supabase
      .from("acuerdos")
      .select(`
        *,
        responsable:profiles!acuerdos_responsable_principal_fkey(id, full_name),
        creador:profiles!acuerdos_created_by_fkey(id, full_name),
        unidad_negocio:business_units(id, name)
      `)
      .order("fecha_creacion", { ascending: false });

    if (filters?.search) {
      query = query.or(
        `titulo.ilike.%${filters.search}%,descripcion.ilike.%${filters.search}%,folio.ilike.%${filters.search}%`,
      );
    }
    if (filters?.estado && filters.estado !== "todos") {
      query = query.eq("estado", filters.estado);
    }
    if (filters?.responsable) {
      query = query.eq("responsable_principal", filters.responsable);
    }
    if (filters?.area) {
      query = query.eq("area", filters.area);
    }
    if (filters?.prioridad && filters.prioridad !== "todas") {
      query = query.eq("prioridad", filters.prioridad);
    }
    if (filters?.proyecto) {
      query = query.eq("proyecto", filters.proyecto);
    }
    if (filters?.unidad_negocio) {
      query = query.eq("unidad_negocio_id", filters.unidad_negocio);
    }
    if (filters?.serie_id && filters.serie_id !== "todas") {
      const { data: minutas, error: minutasError } = await supabase
        .from("meeting_minutes")
        .select("id")
        .eq("series_id", filters.serie_id);
      if (minutasError) throw minutasError;
      if (!minutas || minutas.length === 0) return [];
      query = query.eq("origen", "minuta").in(
        "origen_id",
        minutas.map((m) => m.id),
      );
    }
    if (filters?.origen && filters.origen !== "todos") {
      query = query.eq("origen", filters.origen);
    }
    if (filters?.fecha_compromiso_desde) {
      query = query.gte("fecha_compromiso", filters.fecha_compromiso_desde);
    }
    if (filters?.fecha_compromiso_hasta) {
      query = query.lte("fecha_compromiso", filters.fecha_compromiso_hasta);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  async fetchById(id: string): Promise<Acuerdo | null> {
    const { data, error } = await supabase
      .from("acuerdos")
      .select(`
        *,
        responsable:profiles!acuerdos_responsable_principal_fkey(id, full_name),
        creador:profiles!acuerdos_created_by_fkey(id, full_name),
        unidad_negocio:business_units(id, name),
        participantes:acuerdo_participantes(
          *,
          profile:profiles(id, full_name)
        ),
        comentarios:acuerdo_comentarios(
          *,
          user:profiles!acuerdo_comentarios_user_id_fkey(id, full_name)
        ).order('created_at', { ascending: false }),
        adjuntos:acuerdo_adjuntos(*).order('created_at', { ascending: false }),
        historial:acuerdo_historial(
          *,
          user:profiles!acuerdo_historial_user_id_fkey(id, full_name)
        ).order('created_at', { ascending: false }),
        relaciones:acuerdo_relaciones(*)
      `)
      .eq("id", id)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async create(input: CreateAcuerdoInput): Promise<string> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Usuario no autenticado");

    const { participantes, ...acuerdoData } = input;

    const { data: acuerdo, error: acuerdoError } = await supabase
      .from("acuerdos")
      .insert({
        ...acuerdoData,
        created_by: user.id,
      })
      .select("id")
      .single();

    if (acuerdoError) throw acuerdoError;
    const acuerdoId = acuerdo.id;

    if (participantes && participantes.length > 0) {
      const { error: partError } = await supabase.from("acuerdo_participantes").insert(
        participantes.map((userId) => ({
          acuerdo_id: acuerdoId,
          user_id: userId,
        })),
      );
      if (partError) throw partError;
    }

    return acuerdoId;
  },

  async update(id: string, input: UpdateAcuerdoInput): Promise<void> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { participantes, ...acuerdoData } = input;

    if (Object.keys(acuerdoData).length > 0) {
      const { error: acError } = await supabase
        .from("acuerdos")
        .update({ ...acuerdoData, updated_at: nowUTC(), updated_by: user?.id })
        .eq("id", id);
      if (acError) throw acError;
    }

    if (participantes) {
      await supabase.from("acuerdo_participantes").delete().eq("acuerdo_id", id);
      if (participantes.length > 0) {
        const { error: partError } = await supabase.from("acuerdo_participantes").insert(
          participantes.map((userId) => ({
            acuerdo_id: id,
            user_id: userId,
          })),
        );
        if (partError) throw partError;
      }
    }
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from("acuerdos").delete().eq("id", id);
    if (error) throw error;
  },

  async updateEstado(id: string, estado: string): Promise<void> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const updateData: Record<string, any> = {
      estado,
      updated_at: nowUTC(),
      updated_by: user?.id,
    };
    if (estado === "completado") {
      updateData.fecha_completado = nowUTC();
      updateData.porcentaje_avance = 100;
    }
    const { error } = await supabase.from("acuerdos").update(updateData).eq("id", id);
    if (error) throw error;

    // Bidirectional sync: actualizar estado del action_item vinculado
    const acuerdoEstadoToActionStatus: Record<string, string> = {
      pendiente: "pendiente",
      en_proceso: "en_progreso",
      completado: "completada",
      cancelado: "cancelada",
      vencido: "cancelada",
      en_espera: "pendiente",
    };

    const actionStatus = acuerdoEstadoToActionStatus[estado];
    if (actionStatus) {
      const { data: actionItem } = await supabase
        .from("meeting_action_items")
        .select("id")
        .eq("acuerdo_id", id)
        .maybeSingle();

      if (actionItem?.id) {
        const aiUpdate: Record<string, any> = { status: actionStatus, updated_at: nowUTC() };
        if (estado === "completado") {
          aiUpdate.completed_at = nowUTC();
          aiUpdate.completed_by = user?.id || null;
        }
        await supabase.from("meeting_action_items").update(aiUpdate).eq("id", actionItem.id);
      }
    }
  },

  async updateAvance(id: string, porcentaje: number): Promise<void> {
    const { error } = await supabase
      .from("acuerdos")
      .update({
        porcentaje_avance: porcentaje,
        updated_at: nowUTC(),
      })
      .eq("id", id);
    if (error) throw error;
  },

  async addComentario(
    acuerdoId: string,
    input: { comentario: string; tipo: string },
  ): Promise<string> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Usuario no autenticado");
    const { data, error } = await supabase
      .from("acuerdo_comentarios")
      .insert({
        acuerdo_id: acuerdoId,
        user_id: user.id,
        comentario: input.comentario,
        tipo: input.tipo,
      })
      .select("id")
      .single();
    if (error) throw error;
    return data.id;
  },

  async addAdjunto(acuerdoId: string, file: File): Promise<string> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const filePath = `acuerdos/${acuerdoId}/${Date.now()}_${file.name}`;

    const { error: uploadError } = await supabase.storage
      .from("acuerdo_adjuntos")
      .upload(filePath, file);

    if (uploadError) throw uploadError;

    const { data: urlData } = supabase.storage.from("acuerdo_adjuntos").getPublicUrl(filePath);

    const { data, error } = await supabase
      .from("acuerdo_adjuntos")
      .insert({
        acuerdo_id: acuerdoId,
        nombre_archivo: file.name,
        tipo_archivo: file.type,
        tamano_bytes: file.size,
        url: urlData.publicUrl,
        user_id: user?.id || null,
      })
      .select("id")
      .single();

    if (error) {
      await supabase.storage.from("acuerdo_adjuntos").remove([filePath]);
      throw error;
    }

    return data.id;
  },

  async deleteAdjunto(id: string): Promise<void> {
    const { data: adj, error: fetchError } = await supabase
      .from("acuerdo_adjuntos")
      .select("url")
      .eq("id", id)
      .single();
    if (fetchError) throw fetchError;

    const filePath = adj.url.split("/").pop();
    if (filePath) {
      await supabase.storage.from("acuerdo_adjuntos").remove([filePath]);
    }

    const { error } = await supabase.from("acuerdo_adjuntos").delete().eq("id", id);
    if (error) throw error;
  },

  async linkToTicket(acuerdoId: string, ticketId: string): Promise<void> {
    const { error } = await supabase.from("acuerdo_relaciones").insert({
      acuerdo_id: acuerdoId,
      entidad_tipo: "ticket",
      entidad_id: ticketId,
    });
    if (error && error.code === "23505") return;
    if (error) throw error;
  },

  async linkToCompra(acuerdoId: string, compraId: string): Promise<void> {
    const { error } = await supabase.from("acuerdo_relaciones").insert({
      acuerdo_id: acuerdoId,
      entidad_tipo: "compra",
      entidad_id: compraId,
    });
    if (error && error.code === "23505") return;
    if (error) throw error;
  },

  async getDashboardData(): Promise<AcuerdoDashboardData> {
    const { data: allAcuerdos, error } = await supabase.from("acuerdos").select("*");
    if (error) throw error;

    const acuerdos = allAcuerdos || [];
    const now = new Date();
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const total = acuerdos.length;
    const pendientes = acuerdos.filter((a) => a.estado === "pendiente").length;
    const en_proceso = acuerdos.filter((a) => a.estado === "en_proceso").length;
    const completados = acuerdos.filter((a) => a.estado === "completado").length;
    const vencidos = acuerdos.filter((a) => a.estado === "vencido").length;
    const proximos_vencer = acuerdos.filter((a) => {
      if (
        !a.fecha_compromiso ||
        a.estado === "completado" ||
        a.estado === "cancelado" ||
        a.estado === "vencido"
      )
        return false;
      const fc = new Date(a.fecha_compromiso);
      return fc > now && fc <= sevenDaysFromNow;
    }).length;

    const por_estado = [
      { estado: "pendiente", count: pendientes },
      { estado: "en_proceso", count: en_proceso },
      { estado: "completado", count: completados },
      { estado: "vencido", count: vencidos },
      { estado: "en_espera", count: acuerdos.filter((a) => a.estado === "en_espera").length },
      { estado: "cancelado", count: acuerdos.filter((a) => a.estado === "cancelado").length },
    ];

    const areaMap = new Map<string, number>();
    acuerdos.forEach((a) => {
      if (a.area) areaMap.set(a.area, (areaMap.get(a.area) || 0) + 1);
    });
    const por_area = Array.from(areaMap.entries()).map(([area, count]) => ({ area, count }));

    const prioMap = new Map<string, number>();
    acuerdos.forEach((a) => prioMap.set(a.prioridad, (prioMap.get(a.prioridad) || 0) + 1));
    const por_prioridad = Array.from(prioMap.entries()).map(([prioridad, count]) => ({
      prioridad,
      count,
    }));

    const cumplimiento_mensual = await this.getCumplimientoMensual();
    const top_responsables = await this.getTopResponsables();

    return {
      total,
      pendientes,
      en_proceso,
      completados,
      vencidos,
      proximos_vencer,
      cumplimiento_mensual,
      por_estado,
      por_area,
      por_prioridad,
      top_responsables,
    };
  },

  async getCumplimientoMensual(): Promise<{ mes: string; completados: number; total: number }[]> {
    const { data, error } = await supabase
      .from("acuerdos")
      .select("fecha_creacion, estado, fecha_completado")
      .gte("fecha_creacion", new Date(new Date().getFullYear(), 0, 1).toISOString());

    if (error) throw error;
    const meses = [
      "Ene",
      "Feb",
      "Mar",
      "Abr",
      "May",
      "Jun",
      "Jul",
      "Ago",
      "Sep",
      "Oct",
      "Nov",
      "Dic",
    ];
    const result: { mes: string; completados: number; total: number }[] = [];

    for (let i = 0; i < 12; i++) {
      const acuerdosMes = (data || []).filter((a) => {
        const d = new Date(a.fecha_creacion);
        return d.getMonth() === i;
      });
      result.push({
        mes: meses[i],
        completados: acuerdosMes.filter((a) => a.estado === "completado").length,
        total: acuerdosMes.length,
      });
    }
    return result;
  },

  async getTopResponsables(): Promise<
    { user_id: string; nombre: string; completados: number; total: number }[]
  > {
    const { data, error } = await supabase
      .from("acuerdos")
      .select(
        "responsable_principal, estado, responsable:profiles!acuerdos_responsable_principal_fkey(full_name)",
      );
    if (error) throw error;

    const map = new Map<string, { nombre: string; completados: number; total: number }>();
    (data || []).forEach((a) => {
      if (!a.responsable_principal) return;
      const entry = map.get(a.responsable_principal) || {
        nombre: (a.responsable as any)?.full_name || "Sin nombre",
        completados: 0,
        total: 0,
      };
      entry.total++;
      if (a.estado === "completado") entry.completados++;
      map.set(a.responsable_principal, entry);
    });

    return Array.from(map.entries())
      .map(([user_id, val]) => ({ user_id, ...val }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  },

  async getCumplimientoPorMinuta(): Promise<
    {
      minuta_id: string;
      minuta_titulo: string;
      minuta_fecha: string;
      total_acuerdos: number;
      completados: number;
      pendientes: number;
      vencidos: number;
      en_proceso: number;
      porcentaje_cumplimiento: number;
    }[]
  > {
    const { data, error } = await supabase
      .from("acuerdos")
      .select("id, estado, origen_id, created_at, fecha_compromiso")
      .eq("origen", "minuta");

    if (error) throw error;
    if (!data || data.length === 0) return [];

    const minutaMap = new Map<
      string,
      {
        total_acuerdos: number;
        completados: number;
        pendientes: number;
        vencidos: number;
        en_proceso: number;
      }
    >();

    for (const a of data) {
      if (!a.origen_id) continue;
      const entry = minutaMap.get(a.origen_id) || {
        total_acuerdos: 0,
        completados: 0,
        pendientes: 0,
        vencidos: 0,
        en_proceso: 0,
      };
      entry.total_acuerdos++;
      if (a.estado === "completado") entry.completados++;
      else if (a.estado === "vencido") entry.vencidos++;
      else if (a.estado === "en_proceso") entry.en_proceso++;
      else if (a.estado === "cancelado") {
        /* no contar */
      } else entry.pendientes++;
      minutaMap.set(a.origen_id, entry);
    }

    const minutaIds = Array.from(minutaMap.keys());
    const { data: minutas, error: mError } = await supabase
      .from("meeting_minutes")
      .select("id, title, date")
      .in("id", minutaIds);

    if (mError) throw mError;

    const minutaLookup = new Map((minutas || []).map((m) => [m.id, m]));

    return Array.from(minutaMap.entries())
      .map(([minuta_id, stats]) => {
        const minuta = minutaLookup.get(minuta_id);
        return {
          minuta_id,
          minuta_titulo: minuta?.title || "(Minuta eliminada)",
          minuta_fecha: minuta?.date || "",
          ...stats,
          porcentaje_cumplimiento:
            stats.total_acuerdos > 0
              ? Math.round((stats.completados / stats.total_acuerdos) * 100)
              : 0,
        };
      })
      .sort((a, b) => a.porcentaje_cumplimiento - b.porcentaje_cumplimiento);
  },

  async fetchByMinutaId(minutaId: string): Promise<Acuerdo[]> {
    const { data, error } = await supabase
      .from("acuerdos")
      .select(`
        *,
        responsable:profiles!acuerdos_responsable_principal_fkey(id, full_name),
        creador:profiles!acuerdos_created_by_fkey(id, full_name),
        unidad_negocio:business_units(id, name)
      `)
      .eq("origen", "minuta")
      .eq("origen_id", minutaId)
      .order("fecha_creacion", { ascending: false });

    if (error) throw error;
    return data || [];
  },

  async fetchProfiles() {
    return fetchProfiles();
  },
};
