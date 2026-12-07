import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import { DatabaseTables } from "@/types/database";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";

export type Factura = DatabaseTables["facturas"]["Row"];
export type FacturaEstado = DatabaseTables["factura_estados"]["Row"];
export type FacturaHistorial = DatabaseTables["factura_historial"]["Row"];
export type FacturaEntrega = DatabaseTables["factura_entregas"]["Row"];

// Generic query helper to bypass TypeScript errors before tables exist
const query = (table: string) => (supabase as any).from(table);

// Generar folio automático FAC-TI-YYYY-NNNNN
async function generarFolio(): Promise<string> {
  const year = new Date().getFullYear();

  const { data, error } = await supabase
    .from("facturas")
    .select("folio")
    .like("folio", `FAC-TI-${year}-%`)
    .order("folio", { ascending: false })
    .limit(1);

  let nextNum = 1;

  if (data && data.length > 0) {
    const lastFolio = data[0].folio;
    const lastNum = parseInt(lastFolio.split("-")[2], 10);
    nextNum = lastNum + 1;
  }

  return `FAC-TI-${year}-${nextNum.toString().padStart(5, "0")}`;
}

// Obtener estados de factura
export async function getFacturaEstados(): Promise<FacturaEstado[]> {
  const { data, error } = await supabase.from("factura_estados").select("*").order("orden");

  if (error) throw error;
  return data || [];
}

// Obtener estado inicial
export async function getEstadoInicial(): Promise<FacturaEstado | null> {
  const { data, error } = await supabase
    .from("factura_estados")
    .select("*")
    .eq("es_inicial", true)
    .single();

  if (error) return null;
  return data;
}

// Obtener todas las facturas
export async function getFacturas(filtros?: {
  estado?: string;
  proveedor?: string;
  fechaInicio?: string;
  fechaFin?: string;
}): Promise<Factura[]> {
  let query = supabase.from("facturas").select("*").order("fecha_registro", { ascending: false });

  if (filtros?.estado) {
    const { data: estados } = await supabase
      .from("factura_estados")
      .select("id")
      .eq("nombre", filtros.estado);

    if (estados && estados.length > 0) {
      query = query.eq("estado_actual_id", estados[0].id);
    }
  }

  if (filtros?.proveedor) {
    query = query.ilike("proveedor", `%${filtros.proveedor}%`);
  }

  if (filtros?.fechaInicio) {
    query = query.gte("fecha_factura", filtros.fechaInicio);
  }

  if (filtros?.fechaFin) {
    query = query.lte("fecha_factura", filtros.fechaFin);
  }

  const { data, error } = await query;

  if (error) throw error;
  return data || [];
}

// Obtener facturas paginadas
export async function getFacturasPaginated(
  filtros?: {
    estado?: string;
    proveedor?: string;
    fechaInicio?: string;
    fechaFin?: string;
  },
  pagination: PaginationParams = {},
): Promise<PaginatedResult<Factura>> {
  const { page, pageSize, from, to } = normalizePagination(pagination);

  let query = supabase
    .from("facturas")
    .select("*, purchases(invoice, suppliers(name))", { count: "exact" })
    .order("fecha_registro", { ascending: false });

  if (filtros?.estado) {
    const { data: estados } = await supabase
      .from("factura_estados")
      .select("id")
      .eq("nombre", filtros.estado);

    if (estados && estados.length > 0) {
      query = query.eq("estado_actual_id", estados[0].id);
    }
  }

  if (filtros?.proveedor) {
    query = query.ilike("proveedor", `%${filtros.proveedor}%`);
  }

  if (filtros?.fechaInicio) {
    query = query.gte("fecha_factura", filtros.fechaInicio);
  }

  if (filtros?.fechaFin) {
    query = query.lte("fecha_factura", filtros.fechaFin);
  }

  const { data, error, count } = await query.range(from, to);

  if (error) throw error;

  return buildPaginatedResult((data ?? []) as unknown as Factura[], count ?? 0, page, pageSize);
}

// Obtener factura por ID
export async function getFacturaById(id: string): Promise<Factura | null> {
  const { data, error } = await supabase.from("facturas").select("*").eq("id", id).single();

  if (error) return null;
  return data;
}

// Obtener historial de factura
export async function getFacturaHistorial(facturaId: string): Promise<FacturaHistorial[]> {
  const { data, error } = await supabase
    .from("factura_historial")
    .select("*")
    .eq("factura_id", facturaId)
    .order("timestamp", { ascending: true });

  if (error) throw error;
  return data || [];
}

// Obtener entrega de factura
export async function getFacturaEntrega(facturaId: string): Promise<FacturaEntrega | null> {
  const { data, error } = await supabase
    .from("factura_entregas")
    .select("*")
    .eq("factura_id", facturaId)
    .single();

  if (error) return null;
  return data;
}

// Crear factura
export async function createFactura(data: CreateFacturaData): Promise<Factura> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const folio = await generarFolio();
  const estadoInicial = await getEstadoInicial();

  const { data: factura, error } = await supabase
    .from("facturas")
    .insert({
      folio,
      purchase_id: data.purchase_id || null,
      proveedor: data.proveedor,
      numero_factura: data.numero_factura,
      fecha_factura: data.fecha_factura,
      tipo_compra: data.tipo_compra,
      monto: data.monto,
      archivo_pdf: data.archivo_pdf || null,
      archivo_xml: data.archivo_xml || null,
      estado_actual_id: estadoInicial?.id || null,
      usuario_registro_id: user?.id || null,
    })
    .select()
    .single();

  if (error) throw error;

  // Registrar en historial
  if (factura && estadoInicial) {
    await supabase.from("factura_historial").insert({
      factura_id: factura.id,
      estado_anterior_id: null,
      estado_nuevo_id: estadoInicial.id,
      usuario_id: user?.id || null,
      accion: "registrada",
      comentario: "Factura registrada en el sistema",
    });
  }

  return factura;
}

// Validar factura (cambia de registrada a validada)
export async function validarFactura(facturaId: string, comentario?: string): Promise<Factura> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Obtener estados
  const estados = await getFacturaEstados();
  const estadoActual = estados.find((e) => e.nombre === "registrada_ti");
  const estadoValidada = estados.find((e) => e.nombre === "validada");

  if (!estadoActual || !estadoValidada) {
    throw new Error("Estados no encontrados");
  }

  const { data: factura, error } = await supabase
    .from("facturas")
    .update({
      estado_actual_id: estadoValidada.id,
      usuario_valida_id: user?.id || null,
      fecha_validacion: nowUTC(),
      updated_at: nowUTC(),
    })
    .eq("id", facturaId)
    .eq("estado_actual_id", estadoActual.id)
    .select()
    .single();

  if (error) throw error;

  // Registrar en historial
  await supabase.from("factura_historial").insert({
    factura_id: facturaId,
    estado_anterior_id: estadoActual.id,
    estado_nuevo_id: estadoValidada.id,
    usuario_id: user?.id || null,
    accion: "validada",
    comentario: comentario || "Factura validada por área de TI",
  });

  return factura;
}

// Entregar factura a Administración
export async function entregarFactura(facturaId: string, data: EntregaData): Promise<Factura> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Obtener estados
  const estados = await getFacturaEstados();
  const estadoActual = estados.find((e) => e.nombre === "validada");
  const estadoPendiente = estados.find((e) => e.nombre === "pendiente_entrega");
  const estadoEntregada = estados.find((e) => e.nombre === "entregada");

  if (!estadoActual || !estadoPendiente || !estadoEntregada) {
    throw new Error("Estados no encontrados");
  }

  // Primero pasar a pendiente_entrega
  const { data: factura, error } = await supabase
    .from("facturas")
    .update({
      estado_actual_id: estadoEntregada.id,
      updated_at: nowUTC(),
    })
    .eq("id", facturaId)
    .in("estado_actual_id", [estadoActual.id, estadoPendiente.id])
    .select()
    .single();

  if (error) throw error;

  // Registrar entrega
  await supabase.from("factura_entregas").insert({
    factura_id: facturaId,
    usuario_entrega_id: user?.id || null,
    usuario_recibe_id: data.usuario_recibe_id,
    tipo_entrega: data.tipo_entrega,
    observaciones: data.observaciones || null,
  });

  // Registrar en historial
  await supabase.from("factura_historial").insert({
    factura_id: facturaId,
    estado_anterior_id: estadoActual.id,
    estado_nuevo_id: estadoEntregada.id,
    usuario_id: user?.id || null,
    accion: "entregada",
    comentario: `Entregada a Administración (${data.tipo_entrega})`,
  });

  // Enviar notificación por email a Administración
  try {
    const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
    await fetch(`${SUPABASE_URL}/functions/v1/send-factura-notification`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ facturaId }),
    });
  } catch (emailError) {
    console.error("Error al enviar notificación de factura:", emailError);
  }

  return factura;
}

// Confirmar recepción de factura
export async function confirmarRecepcion(facturaId: string, comentario?: string): Promise<Factura> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Obtener estados
  const estados = await getFacturaEstados();
  const estadoActual = estados.find((e) => e.nombre === "entregada");
  const estadoConfirmada = estados.find((e) => e.nombre === "confirmada");

  if (!estadoActual || !estadoConfirmada) {
    throw new Error("Estados no encontrados");
  }

  // Actualizar entrega con usuario que confirma
  await supabase
    .from("factura_entregas")
    .update({
      usuario_recibe_id: user?.id || null,
    })
    .eq("factura_id", facturaId);

  // Actualizar estado de factura
  const { data: factura, error } = await supabase
    .from("facturas")
    .update({
      estado_actual_id: estadoConfirmada.id,
      updated_at: nowUTC(),
    })
    .eq("id", facturaId)
    .eq("estado_actual_id", estadoActual.id)
    .select()
    .single();

  if (error) throw error;

  // Registrar en historial
  await supabase.from("factura_historial").insert({
    factura_id: facturaId,
    estado_anterior_id: estadoActual.id,
    estado_nuevo_id: estadoConfirmada.id,
    usuario_id: user?.id || null,
    accion: "confirmada",
    comentario: comentario || "Recepción confirmada por Administración",
  });

  return factura;
}

// Obtener lista de usuarios para asignar recepción
export async function getUsuariosAdmin(): Promise<
  { id: string; username: string | null; full_name: string | null }[]
> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, full_name")
    .eq("role", "admin")
    .order("full_name");

  if (error) throw error;
  return data || [];
}
