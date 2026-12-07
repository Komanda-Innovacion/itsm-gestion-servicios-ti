/**
 * Servicio del módulo de Gestión de Servicios.
 * CRUD de suscripciones, pagos, adjuntos, proveedores y categorías + eventos
 * que disparan notificaciones (reutilizando la Edge Function existente).
 */
import { supabase } from "@/integrations/supabase/client";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";
import { auditLog } from "@/utils/auditHelper";
import { uploadFile, type UploadedFile } from "@/utils/fileUpload";
import { futuroVencimiento } from "@/services/subscriptionLogic";
import type {
  AdjuntoSuscripcion,
  CategoriaSuscripcion,
  EstadoPago,
  EstadoSuscripcion,
  EventoSubscripcion,
  PagoSuscripcion,
  Periodicidad,
  ProveedorSuscripcion,
  Suscripcion,
} from "@/types/subscription";

const MODULO = "servicios";

/** Rels con FK múltiples (responsable): hint de FK para el select. */
const SELECT_SUSCRIPCION = `
  *, subscription_providers(id, nombre, url_panel),
  subscription_categories(id, nombre),
  responsable:profiles!responsable_id(full_name, username),
  business_units(id, name)
`;

// ---------------------------------------------------------------------------
// Notificaciones (no bloquean el flujo del usuario)
// ---------------------------------------------------------------------------

async function notificarEvento(
  evento: EventoSubscripcion,
  subscriptionId: string,
  extra?: Record<string, unknown>,
) {
  try {
    await supabase.functions.invoke("subscription-notifications", {
      body: { trigger: "event", evento, subscription_id: subscriptionId, extra },
    });
  } catch (error) {
    // El fallo de notificación no afecta el registro del dato de negocio.
    console.error("Notificación no enviada:", evento, error);
  }
}

// ---------------------------------------------------------------------------
// Suscripciones
// ---------------------------------------------------------------------------

export interface FiltrosSuscripciones {
  estado?: EstadoSuscripcion | "todos";
  categoriaId?: string | "todas";
  proveedorId?: string | "todos";
  busqueda?: string;
}

export const fetchSuscripcionesPage = async (
  filtros: FiltrosSuscripciones = {},
  pagination: PaginationParams = {},
): Promise<PaginatedResult<Suscripcion>> => {
  const { page, pageSize, from, to } = normalizePagination(pagination);

  let query = supabase
    .from("subscriptions")
    .select(SELECT_SUSCRIPCION, { count: "exact" })
    .order("nombre", { ascending: true });

  if (filtros.estado && filtros.estado !== "todos") query = query.eq("estado", filtros.estado);
  if (filtros.categoriaId && filtros.categoriaId !== "todas") {
    query = query.eq("categoria_id", filtros.categoriaId);
  }
  if (filtros.proveedorId && filtros.proveedorId !== "todos") {
    query = query.eq("proveedor_id", filtros.proveedorId);
  }
  if (filtros.busqueda) {
    query = query.ilike("nombre", `%${filtros.busqueda}%`);
  }

  const { data, error, count } = await query.range(from, to);
  if (error) throw error;
  return buildPaginatedResult((data ?? []) as unknown as Suscripcion[], count ?? 0, page, pageSize);
};

export const fetchSuscripciones = async (filtros: FiltrosSuscripciones = {}) => {
  const page = await fetchSuscripcionesPage(filtros, { page: 1, pageSize: 1000 });
  return page.data;
};

export const fetchSuscripcion = async (id: string) => {
  const { data, error } = await supabase
    .from("subscriptions")
    .select(SELECT_SUSCRIPCION)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return (data ?? null) as unknown as Suscripcion | null;
};

export const createSuscripcion = async (
  valores: Partial<Suscripcion>,
  userId: string,
): Promise<Suscripcion> => {
  const { data, error } = await supabase
    .from("subscriptions")
    .insert({ ...valores, created_by: userId })
    .select(SELECT_SUSCRIPCION)
    .single();
  if (error) throw error;
  const creada = data as unknown as Suscripcion;
  await auditLog.create(MODULO, "subscription", creada.id, `Nueva suscripción: ${creada.nombre}`, {
    nombre: creada.nombre,
  });
  await notificarEvento("suscripcion_creada", creada.id);
  return creada;
};

export const updateSuscripcion = async (
  id: string,
  cambios: Partial<Suscripcion>,
  descripcion?: string,
): Promise<void> => {
  const { data: datosPrevios } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  const previo = datosPrevios as Record<string, unknown> | null;
  const previoAplanado = previo
    ? Object.fromEntries(Object.entries(previo).filter(([k]) => k in cambios))
    : {};
  const { error } = await supabase.from("subscriptions").update(cambios).eq("id", id);
  if (error) throw error;
  await auditLog.update(
    MODULO,
    "subscription",
    id,
    previoAplanado,
    cambios as unknown as Record<string, unknown>,
    descripcion,
  );
};

/** Cambios de estado administrativos (suspender / cancelar / reactivar). */
export const cambiarEstado = async (
  id: string,
  estado: EstadoSuscripcion,
  nombre: string,
): Promise<void> => {
  await updateSuscripcion(id, { estado }, `Cambio de estado a ${estado}`);
  if (estado === "cancelada") {
    await notificarEvento("cancelada", id);
  }
};

/** Cambio de responsable (solo admin). */
export const cambiarResponsable = async (
  id: string,
  responsableId: string,
  nombre: string,
): Promise<void> => {
  await updateSuscripcion(
    id,
    { responsable_id: responsableId || null },
    `Cambio de responsable: ${nombre}`,
  );
};

/** Renovación confirmada: recalcula vencimiento y próximo cargo. */
export const renovarSuscripcion = async (
  id: string,
  desdeFecha: string,
  periodicidad: Periodicidad,
  diasPersonalizados?: number | null,
): Promise<void> => {
  const inicio = desdeFecha;
  const vencimiento = futuroVencimiento(desdeFecha, periodicidad, diasPersonalizados);
  await updateSuscripcion(
    id,
    {
      fecha_proxima_renovacion: inicio,
      fecha_vencimiento: vencimiento,
      proximo_cargo: vencimiento,
    },
    `Renovación confirmada desde ${inicio}`,
  );
  // Recalcular estado tras renovar (pasa a activa si estaba vencida)
  const { error } = await supabase.from("subscriptions").update({ estado: "activa" }).eq("id", id);
  if (error) throw error;
  await notificarEvento("renovacion_confirmada", id, { vencimiento });
};

// ---------------------------------------------------------------------------
// Pagos
// ---------------------------------------------------------------------------

export interface PagoSuscripcionFilters {
  estado?: EstadoPago | "todos";
  busqueda?: string;
}

/** Resumen global de pagos por estado (sin cargar el historial completo). */
export const fetchPaymentOverview = async () => {
  const { data: rows, error } = await supabase
    .from("subscription_payments")
    .select("pago_status, importe, moneda");
  if (error) throw error;

  const total: Record<EstadoPago, Record<string, number>> = {
    realizado: {},
    pendiente: {},
    vencido: {},
    cancelado: {},
  };

  for (const r of (rows ?? []) as unknown as { pago_status: EstadoPago; importe: string; moneda: string }[]) {
    const moneda = r.moneda || "MXN";
    const key = (total[r.pago_status] ?? {}) as Record<string, number>;
    key[moneda] = (key[moneda] ?? 0) + (Number(r.importe) || 0);
    total[r.pago_status] = key;
  }

  return total;
};

export const fetchPagosPage = async (
  filters: PagoSuscripcionFilters = {},
  pagination: PaginationParams = {},
): Promise<PaginatedResult<PagoSuscripcion>> => {
  const { page, pageSize, from, to } = normalizePagination(pagination);

  let query = supabase
    .from("subscription_payments")
    .select("*, subscriptions(id, nombre, moneda)", { count: "exact" })
    .order("created_at", { ascending: true });

  if (filters.estado && filters.estado !== "todos") query = query.eq("pago_status", filters.estado);
  if (filters.busqueda) {
    const term = `%${filters.busqueda.trim()}%`;
    query = query.or(`subscriptions.nombre.ilike.${term},subscriptions.nombre.ilike.${term}`);
  }
  const { data, error, count } = await query.range(from, to);
  if (error) throw error;
  return buildPaginatedResult(
    (data ?? []) as unknown as PagoSuscripcion[],
    count ?? 0,
    page,
    pageSize,
  );
};

export const fetchPagos = async (subscriptionId?: string) => {
  const page = await fetchPagosPage({ estado: "todos", busqueda: undefined }, { page: 1, pageSize: 1000 });
  return page.data;
};

export const registrarPago = async (
  subscriptionId: string,
  valores: {
    pago_status: EstadoPago;
    fecha_pago?: string | null;
    importe: number;
    moneda: string;
    periodo_desde?: string | null;
    periodo_hasta?: string | null;
    metodo_pago?: string | null;
    referencia?: string | null;
    observaciones?: string | null;
  },
  userId: string,
): Promise<PagoSuscripcion> => {
  const { data, error } = await supabase
    .from("subscription_payments")
    .insert({ ...valores, subscription_id: subscriptionId, usuario_registro: userId })
    .select("*, subscriptions(id, nombre)")
    .single();
  if (error) throw error;
  const pago = data as unknown as PagoSuscripcion;
  await auditLog.create(MODULO, "payment", pago.id, `Pago registrado (${valores.pago_status})`, {
    importe: valores.importe,
  });
  if (valores.pago_status === "realizado") {
    await notificarEvento("pago_registrado", subscriptionId, { pago_id: pago.id });
  } else if (valores.pago_status === "pendiente") {
    await notificarEvento("pago_pendiente", subscriptionId, { pago_id: pago.id });
  }
  return pago;
};

export const marcarPagoRealizado = async (
  pagoId: string,
  subscriptionId: string,
  fechaPago: string,
): Promise<void> => {
  const { error } = await supabase
    .from("subscription_payments")
    .update({ pago_status: "realizado", fecha_pago: fechaPago })
    .eq("id", pagoId);
  if (error) throw error;
  await auditLog.update(
    MODULO,
    "payment",
    pagoId,
    { pago_status: "pendiente" },
    { pago_status: "realizado" },
  );
  await notificarEvento("pago_registrado", subscriptionId, { pago_id: pagoId });
};

// ---------------------------------------------------------------------------
// Adjuntos (bucket privado subscription-attachments)
// ---------------------------------------------------------------------------

export const fetchAdjuntos = async (subscriptionId: string) => {
  const { data, error } = await supabase
    .from("subscription_attachments")
    .select("*")
    .eq("subscription_id", subscriptionId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as AdjuntoSuscripcion[];
};

export const uploadAdjunto = async (
  subscriptionId: string,
  archivo: File,
  tipo: AdjuntoSuscripcion["tipo"],
  userId: string,
): Promise<void> => {
  const subido = (await uploadFile("subscription-attachments", archivo, subscriptionId)) as
    | (UploadedFile & { path: string; name: string; size: number; type: string })
    | null;
  if (!subido) throw new Error("No se pudo subir el archivo");
  const { error } = await supabase.from("subscription_attachments").insert({
    subscription_id: subscriptionId,
    tipo,
    file_name: subido.name,
    mime_type: subido.type,
    size_bytes: subido.size,
    storage_path: subido.path,
    storage_backend: subido.storage_backend ?? "supabase",
    external_url: subido.external_url ?? null,
    subido_por: userId,
  });
  if (error) throw error;
  await auditLog.create(MODULO, "attachment", subscriptionId, `Adjunto agregado: ${subido.name}`);
};

export const deleteAdjunto = async (adjunto: AdjuntoSuscripcion): Promise<void> => {
  if (adjunto.storage_backend === "supabase" && adjunto.storage_path) {
    const { error: storageError } = await supabase.storage
      .from("subscription-attachments")
      .remove([adjunto.storage_path]);
    if (storageError) throw storageError;
  }
  const { error } = await supabase.from("subscription_attachments").delete().eq("id", adjunto.id);
  if (error) throw error;
  await auditLog.delete(
    MODULO,
    "attachment",
    adjunto.subscription_id,
    `Adjunto eliminado: ${adjunto.file_name}`,
  );
};

/** URL firmada (o externa) para ver/descargar el adjunto. */
export const getAdjuntoUrl = async (adjunto: AdjuntoSuscripcion): Promise<string> => {
  if (adjunto.storage_backend === "cloudinary" && adjunto.external_url) {
    return adjunto.external_url;
  }
  const { data } = await supabase.storage
    .from("subscription-attachments")
    .createSignedUrl(adjunto.storage_path, 3600);
  return data?.signedUrl ?? "";
};

// ---------------------------------------------------------------------------
// Proveedores y categorías
// ---------------------------------------------------------------------------

export const fetchProveedores = async (soloActivos = false) => {
  let query = supabase.from("subscription_providers").select("*").order("nombre");
  if (soloActivos) query = query.eq("activo", true);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as ProveedorSuscripcion[];
};

export const fetchProveedoresPage = async (
  soloActivos = false,
  pagination: PaginationParams = {},
): Promise<PaginatedResult<ProveedorSuscripcion>> => {
  const { page, pageSize, from, to } = normalizePagination(pagination);

  let query = supabase
    .from("subscription_providers")
    .select("*", { count: "exact" })
    .order("nombre")
    .range(from, to);
  if (soloActivos) query = query.eq("activo", true);

  const { data, error, count } = await query;
  if (error) throw error;
  return buildPaginatedResult(
    (data ?? []) as unknown as ProveedorSuscripcion[],
    count ?? 0,
    page,
    pageSize,
  );
};

export const createProveedor = async (
  valores: Partial<ProveedorSuscripcion>,
): Promise<ProveedorSuscripcion> => {
  const { data, error } = await supabase
    .from("subscription_providers")
    .insert(valores)
    .select()
    .single();
  if (error) throw error;
  const creado = data as unknown as ProveedorSuscripcion;
  await auditLog.create(
    MODULO,
    "provider",
    creado.id,
    `Nuevo proveedor de servicios: ${creado.nombre}`,
  );
  return creado;
};

export const updateProveedor = async (
  id: string,
  cambios: Partial<ProveedorSuscripcion>,
): Promise<void> => {
  const { error } = await supabase.from("subscription_providers").update(cambios).eq("id", id);
  if (error) throw error;
  await auditLog.update(MODULO, "provider", id, {}, cambios as unknown as Record<string, unknown>);
};

export const deleteProveedor = async (id: string, nombre: string): Promise<void> => {
  // Eliminación con referencia conservada: las suscripciones quedan sin proveedor (SET NULL).
  const { error } = await supabase.from("subscription_providers").delete().eq("id", id);
  if (error) throw error;
  await auditLog.delete(MODULO, "provider", id, `Proveedor eliminado: ${nombre}`);
};

export const fetchCategorias = async (soloActivas = false) => {
  let query = supabase.from("subscription_categories").select("*").order("orden");
  if (soloActivas) query = query.eq("activo", true);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as CategoriaSuscripcion[];
};

export const fetchCategoriasPage = async (
  soloActivas = false,
  pagination: PaginationParams = {},
): Promise<PaginatedResult<CategoriaSuscripcion>> => {
  const { page, pageSize, from, to } = normalizePagination(pagination);

  let query = supabase
    .from("subscription_categories")
    .select("*", { count: "exact" })
    .order("orden")
    .range(from, to);
  if (soloActivas) query = query.eq("activo", true);

  const { data, error, count } = await query;
  if (error) throw error;
  return buildPaginatedResult(
    (data ?? []) as unknown as CategoriaSuscripcion[],
    count ?? 0,
    page,
    pageSize,
  );
};

export const createCategoria = async (
  valores: Partial<CategoriaSuscripcion>,
): Promise<CategoriaSuscripcion> => {
  const { data, error } = await supabase
    .from("subscription_categories")
    .insert(valores)
    .select()
    .single();
  if (error) throw error;
  const creada = data as unknown as CategoriaSuscripcion;
  await auditLog.create(MODULO, "category", creada.id, `Nueva categoría: ${creada.nombre}`);
  return creada;
};

export const updateCategoria = async (
  id: string,
  cambios: Partial<CategoriaSuscripcion>,
): Promise<void> => {
  const { error } = await supabase.from("subscription_categories").update(cambios).eq("id", id);
  if (error) throw error;
  await auditLog.update(MODULO, "category", id, {}, cambios as unknown as Record<string, unknown>);
};

export const deleteCategoria = async (id: string, nombre: string): Promise<void> => {
  const { error } = await supabase.from("subscription_categories").delete().eq("id", id);
  if (error) throw error;
  await auditLog.delete(MODULO, "category", id, `Categoría eliminada: ${nombre}`);
};
