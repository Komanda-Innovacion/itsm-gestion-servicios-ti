/**
 * passwordVaultService — Persistencia de la bóveda en Supabase.
 *
 * El servidor solo recibe blobs cifrados (AES-256-GCM del lado del cliente).
 * Todas las tablas tienen RLS exclusivo para `admin`; la UI además protege
 * la ruta con <ProtectedRoute requireAdmin>.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { blindIndex, decryptField, encryptField } from "./vaultCryptoService";
import type {
  PasswordVault,
  VaultInvite,
  VaultItemFormData,
  VaultItemPlain,
  VaultItemRow,
  VaultKeyEnvelope,
} from "@/types/vault";

type RowId = { id: string };

interface VaultSchema {
  public: {
    Tables: {
      password_vaults: {
        Row: PasswordVault;
        Insert: Omit<PasswordVault, "id" | "created_at" | "updated_at">;
        Update: Partial<Omit<PasswordVault, "id" | "created_at">>;
        Relationships: [];
      };
      vault_key_envelopes: {
        Row: VaultKeyEnvelope;
        Insert: Omit<VaultKeyEnvelope, "id" | "created_at">;
        Update: Partial<Omit<VaultKeyEnvelope, "id" | "created_at">>;
        Relationships: [];
      };
      vault_invites: {
        Row: VaultInvite;
        Insert: Omit<VaultInvite, "id" | "created_at" | "expires_at"> & { expires_at?: string };
        Update: Partial<Omit<VaultInvite, "id" | "created_at">>;
        Relationships: [];
      };
      vault_items: {
        Row: VaultItemRow;
        Insert: Omit<VaultItemRow, "id" | "created_at" | "updated_at">;
        Update: Partial<Omit<VaultItemRow, "id" | "created_at">>;
        Relationships: [];
      };
      vault_item_versions: {
        Row: {
          id: number;
          item_id: string;
          version: number;
          password_enc: string;
          changed_by: string | null;
          change_reason: string | null;
          changed_at: string;
        };
        Insert: {
          item_id: string;
          version: number;
          password_enc: string;
          changed_by?: string | null;
          change_reason?: string | null;
        };
        Update: Partial<{ change_reason: string | null }>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
}

const vaultDb = supabase as unknown as SupabaseClient<VaultSchema>;

function toError(err: { message: string }, fallback: string): Error {
  return new Error(err?.message ? `${fallback}: ${err.message}` : fallback);
}

/** Obtiene la bóveda principal, creándola si no existe. */
export async function getOrCreateVault(userId: string): Promise<PasswordVault> {
  const { data, error } = await vaultDb
    .from("password_vaults")
    .select("*")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw toError(error, "No se pudo leer la bóveda");
  if (data) return data;

  const { data: created, error: insertError } = await vaultDb
    .from("password_vaults")
    .insert({
      name: "General",
      description: "Bóveda compartida de administradores",
      rotation_required: false,
      created_by: userId,
    })
    .select("*")
    .single();
  if (insertError || !created)
    throw toError(insertError ?? { message: "" }, "No se pudo crear la bóveda");
  return created;
}

export async function getMyEnvelope(
  vaultId: string,
  userId: string,
): Promise<VaultKeyEnvelope | null> {
  const { data, error } = await vaultDb
    .from("vault_key_envelopes")
    .select("*")
    .eq("vault_id", vaultId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw toError(error, "No se pudo leer tu acceso a la bóveda");
  return data;
}

export async function saveMyEnvelope(
  input: Omit<VaultKeyEnvelope, "id" | "created_at">,
): Promise<void> {
  const { error } = await vaultDb
    .from("vault_key_envelopes")
    .upsert(input, { onConflict: "vault_id,user_id" });
  if (error) throw toError(error, "No se pudo guardar tu acceso a la bóveda");
}

export async function deleteEnvelope(vaultId: string, userId: string): Promise<void> {
  const { error } = await vaultDb
    .from("vault_key_envelopes")
    .delete()
    .eq("vault_id", vaultId)
    .eq("user_id", userId);
  if (error) throw toError(error, "No se pudo revocar el acceso");
}

export async function listEnvelopes(vaultId: string): Promise<VaultKeyEnvelope[]> {
  const { data, error } = await vaultDb
    .from("vault_key_envelopes")
    .select("*")
    .eq("vault_id", vaultId)
    .order("created_at", { ascending: true });
  if (error) throw toError(error, "No se pudieron listar los accesos");
  return data ?? [];
}

// ---- Invitaciones (código de un solo uso entregado fuera del sistema) ----

export async function createInvite(
  input: Omit<VaultInvite, "id" | "created_at" | "expires_at"> & { expires_at?: string },
): Promise<void> {
  const { error } = await vaultDb
    .from("vault_invites")
    .upsert(input, { onConflict: "vault_id,invited_user_id" });
  if (error) throw toError(error, "No se pudo crear la invitación");
}

export async function getMyInvite(vaultId: string, userId: string): Promise<VaultInvite | null> {
  const { data, error } = await vaultDb
    .from("vault_invites")
    .select("*")
    .eq("vault_id", vaultId)
    .eq("invited_user_id", userId)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw toError(error, "No se pudo leer la invitación");
  return data;
}

export async function deleteInvite(inviteId: string): Promise<void> {
  const { error } = await vaultDb.from("vault_invites").delete().eq("id", inviteId);
  if (error) throw toError(error, "No se pudo eliminar la invitación");
}

export async function setRotationRequired(vaultId: string, required: boolean): Promise<void> {
  const { error } = await vaultDb
    .from("password_vaults")
    .update({ rotation_required: required })
    .eq("id", vaultId);
  if (error) throw toError(error, "No se pudo actualizar la bóveda");
}

// ---- Ítems ----

/** Administradores disponibles para invitar a la bóveda. */
export async function listAdminUsers(): Promise<
  Array<{ id: string; email: string; full_name: string | null }>
> {
  // La bóveda está disponible para administradores y propietarios (isAdmin).
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, full_name")
    .in("role", ["admin", "owner"]);
  if (error) throw toError(error, "No se pudieron listar los administradores");
  return (data ?? []).map((p) => ({
    id: p.id,
    email: p.username ?? "",
    full_name: p.full_name,
  }));
}

export async function listItemRows(vaultId: string): Promise<VaultItemRow[]> {
  const { data, error } = await vaultDb
    .from("vault_items")
    .select("*")
    .eq("vault_id", vaultId)
    .order("favorite", { ascending: false })
    .order("title", { ascending: true });
  if (error) throw toError(error, "No se pudieron cargar los secretos");
  return data ?? [];
}

async function encryptForm(
  dek: CryptoKey,
  form: VaultItemFormData,
): Promise<{
  username_enc: string | null;
  password_enc: string;
  notes_enc: string | null;
  totp_seed_enc: string | null;
  api_key_enc: string | null;
  search_blind_index: string;
}> {
  const username = form.username?.trim() ?? "";
  const [username_enc, password_enc, blind] = await Promise.all([
    username ? encryptField(dek, username) : Promise.resolve(null),
    encryptField(dek, form.password),
    blindIndex(dek, `${form.title} ${username} ${form.url ?? ""}`),
  ]);
  return {
    username_enc,
    password_enc,
    notes_enc: form.notes?.trim() ? await encryptField(dek, form.notes.trim()) : null,
    totp_seed_enc: form.totp_seed?.trim() ? await encryptField(dek, form.totp_seed.trim()) : null,
    api_key_enc: form.api_key?.trim() ? await encryptField(dek, form.api_key.trim()) : null,
    search_blind_index: blind,
  };
}

export async function createItem(
  dek: CryptoKey,
  vaultId: string,
  userId: string,
  form: VaultItemFormData,
): Promise<VaultItemRow> {
  const enc = await encryptForm(dek, form);
  const { data, error } = await vaultDb
    .from("vault_items")
    .insert({
      vault_id: vaultId,
      folder: form.folder.trim() || "General",
      title: form.title.trim(),
      category: form.category,
      url: form.url?.trim() || null,
      username: null,
      ...enc,
      tags: form.tags ?? [],
      favorite: form.favorite ?? false,
      expires_at: form.expires_at || null,
      created_by: userId,
      updated_by: userId,
    })
    .select("*")
    .single();
  if (error || !data) throw toError(error ?? { message: "" }, "No se pudo guardar el secreto");
  return data;
}

export async function updateItem(
  dek: CryptoKey,
  row: VaultItemRow,
  userId: string,
  form: VaultItemFormData,
  changeReason?: string,
): Promise<VaultItemRow> {
  const enc = await encryptForm(dek, form);

  // Versionar la contraseña anterior si cambió (rotación auditable).
  if (enc.password_enc !== row.password_enc) {
    const { data: versions } = await vaultDb
      .from("vault_item_versions")
      .select("version")
      .eq("item_id", row.id)
      .order("version", { ascending: false })
      .limit(1);
    const next = (versions?.[0]?.version ?? 0) + 1;
    const { error: versionError } = await vaultDb.from("vault_item_versions").insert({
      item_id: row.id,
      version: next,
      password_enc: row.password_enc,
      changed_by: userId,
      change_reason: changeReason ?? "Rotación de contraseña",
    });
    if (versionError) throw toError(versionError, "No se pudo versionar la contraseña anterior");
  }

  const { data, error } = await vaultDb
    .from("vault_items")
    .update({
      folder: form.folder.trim() || "General",
      title: form.title.trim(),
      category: form.category,
      url: form.url?.trim() || null,
      ...enc,
      tags: form.tags ?? [],
      favorite: form.favorite ?? false,
      expires_at: form.expires_at || null,
      updated_by: userId,
    })
    .eq("id", row.id)
    .select("*")
    .single();
  if (error || !data) throw toError(error ?? { message: "" }, "No se pudo actualizar el secreto");
  return data;
}

export async function deleteItem(itemId: string): Promise<void> {
  const { error } = await vaultDb.from("vault_items").delete().eq("id", itemId);
  if (error) throw toError(error, "No se pudo eliminar el secreto");
}

/** Descifra una fila para mostrarla en memoria. Nunca persistir el resultado. */
export async function decryptItemRow(dek: CryptoKey, row: VaultItemRow): Promise<VaultItemPlain> {
  const [username_plain, password_plain, notes_plain, totp_seed_plain, api_key_plain] =
    await Promise.all([
      row.username_enc ? decryptField(dek, row.username_enc) : Promise.resolve(row.username ?? ""),
      decryptField(dek, row.password_enc),
      row.notes_enc ? decryptField(dek, row.notes_enc) : Promise.resolve(""),
      row.totp_seed_enc ? decryptField(dek, row.totp_seed_enc) : Promise.resolve(""),
      row.api_key_enc ? decryptField(dek, row.api_key_enc) : Promise.resolve(""),
    ]);
  const {
    username_enc: _u,
    password_enc: _p,
    notes_enc: _n,
    totp_seed_enc: _t,
    api_key_enc: _a,
    ...rest
  } = row;
  return {
    ...rest,
    username_plain,
    password_plain,
    notes_plain,
    totp_seed_plain,
    api_key_plain,
  };
}

/**
 * Fase 1 de rotación: re-cifra todos los ítems con la DEK nueva.
 * Devuelve los ids actualizados (para rollback en caso de fallo).
 * No toca sobres ni invitaciones.
 */
export async function reencryptAllItems(
  oldDek: CryptoKey,
  newDek: CryptoKey,
  vaultId: string,
  keeperUserId: string,
): Promise<string[]> {
  const rows = await listItemRows(vaultId);
  const updated: string[] = [];
  for (const row of rows) {
    const plain = await decryptItemRow(oldDek, row);
    const enc = await encryptForm(newDek, {
      folder: plain.folder,
      title: plain.title,
      category: plain.category,
      url: plain.url ?? "",
      username: plain.username_plain,
      password: plain.password_plain,
      notes: plain.notes_plain,
      totp_seed: plain.totp_seed_plain,
      api_key: plain.api_key_plain,
      tags: plain.tags,
      favorite: plain.favorite,
      expires_at: plain.expires_at,
    });
    const { error } = await vaultDb
      .from("vault_items")
      .update({ ...enc, updated_by: keeperUserId })
      .eq("id", row.id);
    if (error) throw toError(error, `Falló la rotación en "${row.title}"`);
    updated.push(row.id);
  }
  return updated;
}

/** Restaura blobs cifrados previos (rollback de rotación). */
export async function restoreItemBlobs(rows: VaultItemRow[], keeperUserId: string): Promise<void> {
  for (const row of rows) {
    await vaultDb
      .from("vault_items")
      .update({
        username_enc: row.username_enc,
        password_enc: row.password_enc,
        notes_enc: row.notes_enc,
        totp_seed_enc: row.totp_seed_enc,
        api_key_enc: row.api_key_enc,
        search_blind_index: row.search_blind_index,
        updated_by: keeperUserId,
      })
      .eq("id", row.id);
  }
}

/**
 * Fase 2 de rotación: elimina sobres de otros admins e invitaciones
 * pendientes y limpia el flag. El llamante ya debe tener su sobre nuevo.
 */
export async function finalizeRotation(vaultId: string, keeperUserId: string): Promise<void> {
  const { data: envelopes } = await vaultDb
    .from("vault_key_envelopes")
    .select("id,user_id")
    .eq("vault_id", vaultId);
  for (const env of envelopes ?? []) {
    const userId = (env as unknown as { user_id: string }).user_id;
    if (userId === keeperUserId) continue;
    const { error } = await vaultDb
      .from("vault_key_envelopes")
      .delete()
      .eq("id", (env as unknown as RowId).id);
    if (error) throw toError(error, "No se pudieron revocar los accesos anteriores");
  }
  await vaultDb.from("vault_invites").delete().eq("vault_id", vaultId);
  await setRotationRequired(vaultId, false);
}
