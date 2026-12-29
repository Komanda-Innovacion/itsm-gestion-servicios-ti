import { Session, User } from "@supabase/supabase-js";

export type UserRole = "admin" | "tecnico" | "read_only" | "auditor" | "owner";

export interface UserProfile {
  id: string;
  full_name?: string;
  role: UserRole;
  username?: string;
  avatar_url?: string;
  created_at?: string;
  updated_at?: string;
  is_active?: boolean;
}

export interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  isLoading: boolean;
  role: UserRole | null;
  isAdmin: boolean;
  isTechnician: boolean;
  isReadOnly: boolean;
  isAuditor: boolean;
  isOwner: boolean;
  canEdit: boolean;
  canViewAudit: boolean;
  /** Ver y cambiar la configuración de auditoría (admin y owner) */
  canManageAudit: boolean;
  /** Mantenimiento de usuarios (pestaña Usuarios de Configuración) */
  canManageUsers: boolean;
  /** Acceso a inteligencia operativa y de experiencia del cliente (staff de soporte) */
  canViewIntelligence: boolean;
  signUp: (email: string, password: string, userData?: any) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  requestAccessCode: (email: string) => Promise<boolean>;
  signInWithCode: (email: string, code: string) => Promise<void>;
}

export interface SignUpData {
  full_name?: string;
  role?: UserRole;
}
