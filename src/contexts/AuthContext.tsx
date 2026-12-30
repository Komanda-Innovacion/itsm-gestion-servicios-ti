import React, { createContext, useState, useContext, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { ProfileService } from "@/services/profileService";
import { useAuthOperations } from "@/hooks/useAuthOperations";
import { SessionSecurityService } from "@/services/sessionSecurityService";
import { AuthContextType, UserProfile } from "@/types/auth";
import { auditLog } from "@/utils/auditHelper";
import { clearAuditConfigCache } from "@/services/auditService";
import { toast } from "sonner";

interface AuthProviderProps {
  children: React.ReactNode;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Session security service handles secure session management

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const activeUserIdRef = useRef<string | null>(null);
  const loadedProfileIdRef = useRef<string | null>(null);
  const profileRequestRef = useRef<{ userId: string; promise: Promise<void> } | null>(null);
  const navigate = useNavigate();

  const {
    signUp: authSignUp,
    signIn: authSignIn,
    signOut: authSignOut,
    requestAccessCode: authRequestAccessCode,
    signInWithCode: authSignInWithCode,
  } = useAuthOperations();

  // Computed properties
  const role = profile?.role ?? null;
  // Paridad de acceso: owner = admin + AI Playground (mismo acceso, misma UI).
  const isAdmin = role === "admin" || role === "owner";
  const isTechnician = role === "tecnico";
  const isReadOnly = role === "read_only";
  const isAuditor = role === "auditor";
  const isOwner = role === "owner";
  const canEdit = isAdmin || isTechnician;
  // La auditoría la consultan admin, auditor y owner (propietario funcional).
  const canViewAudit = isAdmin || isAuditor || isOwner;
  // Solo admin y owner pueden cambiar la configuración de auditoría.
  const canManageAudit = isAdmin || isOwner;
  const canManageUsers = isAdmin || isOwner;
  // El personal de soporte (incluye auditor en solo lectura) ve la inteligencia
  // de experiencia. Clientes del portal y usuarios read_only quedan fuera.
  const canViewIntelligence = isAdmin || isTechnician || isAuditor;

  // Comparte la solicitud en curso y evita recargar el perfil del mismo usuario.
  const handleProfileFetch = (userId: string): Promise<void> => {
    if (loadedProfileIdRef.current === userId) {
      return Promise.resolve();
    }

    const currentRequest = profileRequestRef.current;
    if (currentRequest?.userId === userId) {
      return currentRequest.promise;
    }

    const promise: Promise<void> = ProfileService.fetchUserProfile(userId)
      .then((userProfile) => {
        if (userProfile && activeUserIdRef.current === userId) {
          loadedProfileIdRef.current = userId;
          setProfile(userProfile);
        }
      })
      .catch(() => {
        // El perfil puede ser temporalmente inaccesible debido a las políticas RLS.
      })
      .finally(() => {
        if (profileRequestRef.current?.promise === promise) {
          profileRequestRef.current = null;
        }
      });

    profileRequestRef.current = { userId, promise };
    return promise;
  };

  // Limpia cachés de auditoría al cambiar de usuario o rol para no mezclar contexto.
  useEffect(() => {
    auditLog.clearCache();
    clearAuditConfigCache();
  }, [user?.id, profile?.role]);

  // Session validation for security (throttled to avoid excessive calls)
  useEffect(() => {
    if (!user || !profile) {
      return;
    }

    const VALIDATION_COOLDOWN = 5 * 60 * 1000; // 5 minutes

    const validateSecureSession = async () => {
      const lastValidation = localStorage.getItem("last_session_validation");
      const now = Date.now();

      if (lastValidation && now - Number(lastValidation) < VALIDATION_COOLDOWN) {
        return;
      }

      localStorage.setItem("last_session_validation", String(now));

      const sessionValidation = await SessionSecurityService.validateSession();

      if (!sessionValidation.valid) {
        if (!isAdmin) {
          toast.error("Tu sesión ha expirado. Por seguridad, debes iniciar sesión nuevamente.");

          setTimeout(async () => {
            await authSignOut();
          }, 2000);
        } else {
          // For admin users, extend session automatically
          await SessionSecurityService.extendSession();
        }
      }
    };

    validateSecureSession();
  }, [user, profile, isAdmin, authSignOut]);

  // Set up authentication state management
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      activeUserIdRef.current = session?.user.id ?? null;
      setSession(session);
      setUser(session?.user ?? null);

      if (session?.user) {
        setTimeout(() => {
          if (activeUserIdRef.current === session.user.id) {
            handleProfileFetch(session.user.id);
          }
        }, 100);
      } else {
        loadedProfileIdRef.current = null;
        profileRequestRef.current = null;
        setProfile(null);
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      activeUserIdRef.current = session?.user.id ?? null;
      setSession(session);
      setUser(session?.user ?? null);

      if (session?.user) {
        handleProfileFetch(session.user.id);
      }
      setIsLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // Wrapper methods to maintain the same API
  const signUp = async (email: string, password: string, userData?: any) => {
    return authSignUp(email, password, userData);
  };

  const signIn = async (email: string, password: string) => {
    return authSignIn(email, password, navigate);
  };

  const signOut = async () => {
    await authSignOut();
  };

  const requestAccessCode = async (email: string) => {
    return authRequestAccessCode(email);
  };

  const signInWithCode = async (email: string, code: string) => {
    return authSignInWithCode(email, code, navigate);
  };

  const value = {
    session,
    user,
    profile,
    isLoading,
    role,
    isAdmin,
    isTechnician,
    isReadOnly,
    isAuditor,
    isOwner,
    canEdit,
    canViewAudit,
    canManageAudit,
    canManageUsers,
    canViewIntelligence,
    signUp,
    signIn,
    signOut,
    requestAccessCode,
    signInWithCode,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth debe usarse dentro de un AuthProvider");
  }
  return context;
};
