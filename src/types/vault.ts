/**
 * Tipos del módulo Bóveda de contraseñas (cifrado E2E, solo admins).
 * El servidor solo almacena blobs cifrados; el texto en claro
 * únicamente existe en memoria del navegador tras desbloquear.
 */

export type VaultCategory = "login" | "api_key" | "servidor" | "wifi" | "nota" | "tarjeta" | "otro";

export const VAULT_CATEGORIES: Array<{ value: VaultCategory; label: string }> = [
  { value: "login", label: "Acceso (usuario/contraseña)" },
  { value: "api_key", label: "API Key / Token" },
  { value: "servidor", label: "Servidor / Infraestructura" },
  { value: "wifi", label: "WiFi / Red" },
  { value: "nota", label: "Nota segura" },
  { value: "tarjeta", label: "Tarjeta / Licencia" },
  { value: "otro", label: "Otro" },
];

export const VAULT_FOLDERS = [
  "General",
  "Servidores",
  "Redes",
  "Correo",
  "Proveedores",
  "Respaldos",
] as const;

/** Fila tal como vive en Supabase (campos sensibles cifrados). */
export interface VaultItemRow {
  id: string;
  vault_id: string;
  folder: string;
  title: string;
  category: VaultCategory;
  url: string | null;
  username: string | null;
  username_enc: string | null;
  password_enc: string;
  notes_enc: string | null;
  totp_seed_enc: string | null;
  api_key_enc: string | null;
  tags: string[];
  favorite: boolean;
  expires_at: string | null;
  search_blind_index: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Ítem descifrado en memoria (nunca se persiste). */
export interface VaultItemPlain extends Omit<
  VaultItemRow,
  "username_enc" | "password_enc" | "notes_enc" | "totp_seed_enc" | "api_key_enc"
> {
  username_plain: string;
  password_plain: string;
  notes_plain: string;
  totp_seed_plain: string;
  api_key_plain: string;
}

/** Datos del formulario de alta/edición (todo en claro en memoria). */
export interface VaultItemFormData {
  folder: string;
  title: string;
  category: VaultCategory;
  url?: string;
  username?: string;
  password: string;
  notes?: string;
  totp_seed?: string;
  api_key?: string;
  tags?: string[];
  favorite?: boolean;
  expires_at?: string | null;
}

export interface PasswordVault {
  id: string;
  name: string;
  description: string | null;
  rotation_required: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface VaultKeyEnvelope {
  id: string;
  vault_id: string;
  user_id: string;
  wrapped_dek: string;
  salt: string;
  iterations: number;
  algo: string;
  created_at: string;
}

export interface VaultInvite {
  id: string;
  vault_id: string;
  invited_user_id: string;
  wrapped_dek: string;
  salt: string;
  iterations: number;
  created_by: string | null;
  expires_at: string;
  created_at: string;
}
