/**
 * Configuración del módulo: reglas de notificación, destinatarios, remitentes,
 * plantillas y settings (canal Slack, canales email/Slack, eventos).
 */
import { supabase } from "@/integrations/supabase/client";
import { auditLog } from "@/utils/auditHelper";
import type {
  ConfigNotificaciones,
  Destinatario,
  PlantillaNotificacion,
  ReglaNotificacion,
  Remitente,
} from "@/types/subscription";

const MODULO = "servicios";

// ---------------------------------------------------------------------------
// Reglas de notificación
// ---------------------------------------------------------------------------

export const fetchReglas = async (): Promise<ReglaNotificacion[]> => {
  const { data, error } = await supabase
    .from("subscription_notification_rules")
    .select("*")
    .order("prioridad", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as ReglaNotificacion[];
};

export const createRegla = async (
  valores: Partial<ReglaNotificacion>,
): Promise<ReglaNotificacion> => {
  const { data, error } = await supabase
    .from("subscription_notification_rules")
    .insert(valores)
    .select()
    .single();
  if (error) throw error;
  const creada = data as unknown as ReglaNotificacion;
  await auditLog.create(MODULO, "notification_rule", creada.id, `Regla creada: ${creada.nombre}`);
  return creada;
};

export const updateRegla = async (
  id: string,
  cambios: Partial<ReglaNotificacion>,
): Promise<void> => {
  const { error } = await supabase
    .from("subscription_notification_rules")
    .update(cambios)
    .eq("id", id);
  if (error) throw error;
  await auditLog.update(
    MODULO,
    "notification_rule",
    id,
    {},
    cambios as unknown as Record<string, unknown>,
  );
};

export const deleteRegla = async (id: string, nombre: string): Promise<void> => {
  // Se eliminan las reglas deshabilitadas; los logs conservan rule_id en NULL
  // (ON DELETE SET NULL), preservando la integridad histórica.
  const { error } = await supabase.from("subscription_notification_rules").delete().eq("id", id);
  if (error) throw error;
  await auditLog.delete(MODULO, "notification_rule", id, `Regla eliminada: ${nombre}`);
};

// ---------------------------------------------------------------------------
// Destinatarios
// ---------------------------------------------------------------------------

export const fetchDestinatarios = async (): Promise<Destinatario[]> => {
  const { data, error } = await supabase
    .from("subscription_recipients")
    .select("*")
    .order("nombre");
  if (error) throw error;
  return (data ?? []) as unknown as Destinatario[];
};

export const createDestinatario = async (valores: Partial<Destinatario>): Promise<Destinatario> => {
  const { data, error } = await supabase
    .from("subscription_recipients")
    .insert(valores)
    .select()
    .single();
  if (error) throw error;
  const creado = data as unknown as Destinatario;
  await auditLog.create(
    MODULO,
    "notification_recipient",
    creado.id,
    `Destinatario creado: ${creado.nombre}`,
  );
  return creado;
};

export const updateDestinatario = async (
  id: string,
  cambios: Partial<Destinatario>,
): Promise<void> => {
  const { error } = await supabase.from("subscription_recipients").update(cambios).eq("id", id);
  if (error) throw error;
  await auditLog.update(
    MODULO,
    "notification_recipient",
    id,
    {},
    cambios as unknown as Record<string, unknown>,
  );
};

export const deleteDestinatario = async (id: string, nombre: string): Promise<void> => {
  // Los logs históricos guardan el correo completo, no dependen del catálogo.
  const { error } = await supabase.from("subscription_recipients").delete().eq("id", id);
  if (error) throw error;
  await auditLog.delete(MODULO, "notification_recipient", id, `Destinatario eliminado: ${nombre}`);
};

// ---------------------------------------------------------------------------
// Remitentes (solo catálogo autorizado; sin credenciales en BD)
// ---------------------------------------------------------------------------

export const fetchRemitentes = async (): Promise<Remitente[]> => {
  const { data, error } = await supabase.from("subscription_senders").select("*").order("nombre");
  if (error) throw error;
  return (data ?? []) as unknown as Remitente[];
};

export const createRemitente = async (valores: Partial<Remitente>): Promise<Remitente> => {
  const { data, error } = await supabase
    .from("subscription_senders")
    .insert(valores)
    .select()
    .single();
  if (error) throw error;
  const creado = data as unknown as Remitente;
  await auditLog.create(
    MODULO,
    "notification_sender",
    creado.id,
    `Remitente creado: ${creado.direccion}`,
  );
  return creado;
};

export const updateRemitente = async (id: string, cambios: Partial<Remitente>): Promise<void> => {
  const { error } = await supabase.from("subscription_senders").update(cambios).eq("id", id);
  if (error) throw error;
  await auditLog.update(
    MODULO,
    "notification_sender",
    id,
    {},
    cambios as unknown as Record<string, unknown>,
  );
};

export const deleteRemitente = async (id: string, direccion: string): Promise<void> => {
  const { error } = await supabase.from("subscription_senders").delete().eq("id", id);
  if (error) throw error;
  await auditLog.delete(MODULO, "notification_sender", id, `Remitente eliminado: ${direccion}`);
};

// ---------------------------------------------------------------------------
// Plantillas
// ---------------------------------------------------------------------------

export const fetchPlantillas = async (): Promise<PlantillaNotificacion[]> => {
  const { data, error } = await supabase
    .from("subscription_notification_templates")
    .select("*")
    .order("evento");
  if (error) throw error;
  return (data ?? []) as unknown as PlantillaNotificacion[];
};

export const upsertPlantilla = async (
  valores: Partial<PlantillaNotificacion>,
): Promise<PlantillaNotificacion> => {
  const { data, error } = await supabase
    .from("subscription_notification_templates")
    .upsert(valores, { onConflict: "evento,canal" })
    .select()
    .single();
  if (error) throw error;
  const plantilla = data as unknown as PlantillaNotificacion;
  await auditLog.update(
    MODULO,
    "notification_template",
    plantilla.evento as unknown as string,
    {},
    valores as unknown as Record<string, unknown>,
    `Plantilla actualizada (${plantilla.evento}/${plantilla.canal})`,
  );
  return plantilla;
};

export const deletePlantilla = async (id: string): Promise<void> => {
  // Al eliminar la plantilla vuelve a aplicarse la plantilla por defecto del backend.
  const { error } = await supabase
    .from("subscription_notification_templates")
    .delete()
    .eq("id", id);
  if (error) throw error;
  await auditLog.delete(
    MODULO,
    "notification_template",
    id,
    "Plantilla eliminada (se usará la predeterminada)",
  );
};

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export const fetchConfig = async (): Promise<ConfigNotificaciones> => {
  const { data, error } = await supabase
    .from("subscription_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw error;
  return (data ?? {
    id: 1,
    zona_horaria: "America/Mexico_City",
    canal_email: true,
    canal_slack: true,
    eventos_activos: [],
  }) as unknown as ConfigNotificaciones;
};

export const updateConfig = async (
  cambios: Partial<ConfigNotificaciones>,
  actualizadoPor: string,
): Promise<void> => {
  const { error } = await supabase
    .from("subscription_settings")
    .update({ ...cambios, actualizado_por: actualizadoPor })
    .eq("id", 1);
  if (error) throw error;
  await auditLog.update(
    MODULO,
    "settings",
    "1",
    {},
    cambios as unknown as Record<string, unknown>,
    "Configuración de servicios actualizada",
  );
};
