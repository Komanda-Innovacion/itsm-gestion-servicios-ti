import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { secureSignIn, secureSignOut, secureSignUp } from "@/utils/authSecurity";
import { SessionSecurityService } from "@/services/sessionSecurityService";
import { sanitizeText, isValidEmail, validatePassword } from "@/utils/inputValidation";
import { logFailedLogin, logSuspiciousActivity } from "@/utils/securityLogger";
import { ProfileService } from "@/services/profileService";
import { SignUpData } from "@/types/auth";

export const useAuthOperations = () => {
  const signUp = async (email: string, password: string, userData?: SignUpData) => {
    try {
      if (!isValidEmail(email)) {
        throw new Error("Formato de email inválido");
      }

      const passwordValidation = validatePassword(password);
      if (!passwordValidation.isValid) {
        throw new Error(passwordValidation.errors.join(", "));
      }

      const sanitizedUserData = userData
        ? {
            ...userData,
            full_name: sanitizeText(userData.full_name || ""),
            role: userData.role === "admin" ? "admin" : "read_only",
          }
        : {};

      const data = await secureSignUp(email, password, sanitizedUserData);

      if (data.user) {
        setTimeout(async () => {
          await ProfileService.upsertProfile(data.user!.id, email, sanitizedUserData);
        }, 500);
      }

      toast("¡Registro exitoso! Revisa tu correo electrónico para verificar tu cuenta.");
    } catch (error: any) {
      await logFailedLogin(email, error.message);
      toast("Error en el registro: " + (error.message || "Ocurrió un error durante el registro."));
      throw error;
    }
  };

  const signIn = async (email: string, password: string, navigate: (path: string) => void) => {
    try {
      if (!isValidEmail(email)) {
        throw new Error("Formato de email inválido");
      }

      // Basic password validation for login (not as strict as signup)
      if (password.length < 6) {
        throw new Error("Contraseña demasiado corta");
      }

      const data = await secureSignIn(email, password);

      if (data.user) {
        try {
          const { data: profileData, error: profileError } = await supabase
            .from("profiles")
            .select("*")
            .eq("id", data.user.id)
            .single();

          if (profileError && profileError.code === "PGRST116") {
            await ProfileService.upsertProfile(
              data.user.id,
              data.user.email!,
              data.user.user_metadata,
            );
          }

          // Generate secure session token for all users
          if (profileData) {
            await SessionSecurityService.generateSessionToken(
              data.user.id,
              profileData.role || "read_only",
            );
          }
        } catch (err) {
          await logSuspiciousActivity(
            "profile_operation_failed",
            { error: err instanceof Error ? err.message : "Unknown error" },
            data.user.id,
          );
        }
      }

      toast("¡Inicio de sesión exitoso! Bienvenido de nuevo.");
      navigate("/");
    } catch (error: any) {
      await logFailedLogin(email, error.message);
      toast("Error de inicio de sesión: " + (error.message || "Credenciales incorrectas."));
      throw error;
    }
  };

  const signOut = async () => {
    try {
      // Clear secure session
      await SessionSecurityService.clearSession();
      await secureSignOut();
      toast("Has cerrado sesión correctamente.");
    } catch (error: any) {
      toast("Error al cerrar sesión: " + (error.message || "Ocurrió un error al cerrar sesión."));
    }
  };

  const requestAccessCode = async (email: string) => {
    try {
      if (!isValidEmail(email)) {
        throw new Error("Formato de email inválido");
      }

      // El código lo genera la función edge `auth-request-code` y lo envía por
      // Resend (solo código, sin enlace). No se usa `signInWithOtp` porque este
      // envía magic link según la plantilla remota de Supabase, que ya se
      // revirtió dos veces. La verificación sigue siendo `verifyOtp` (abajo).
      const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
        "auth-request-code",
        { body: { email } },
      );

      if (error) {
        let mensaje = error.message;
        const contexto = (error as { context?: unknown }).context;
        if (contexto instanceof Response) {
          try {
            const cuerpo = (await contexto.clone().json()) as { error?: string };
            if (cuerpo?.error) mensaje = cuerpo.error;
          } catch {
            // Se conserva el mensaje genérico de la función.
          }
        }
        throw new Error(mensaje);
      }
      if (data?.error) throw new Error(data.error);

      return true;
    } catch (error: any) {
      toast("Error al enviar el código: " + (error.message || "Ocurrió un error."));
      throw error;
    }
  };

  const signInWithCode = async (email: string, code: string, navigate: (path: string) => void) => {
    try {
      if (!isValidEmail(email) || !code) {
        throw new Error("Datos inválidos");
      }

      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: "email",
      });

      if (error) throw error;

      if (data.session?.user) {
        // Generate secure session token so the session layer does not force logout
        const { data: profileData } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", data.session.user.id)
          .maybeSingle();

        await SessionSecurityService.generateSessionToken(
          data.session.user.id,
          profileData?.role || "read_only",
        );
      }

      toast("¡Inicio de sesión exitoso! Bienvenido de nuevo.");
      navigate("/");
    } catch (error: any) {
      await logFailedLogin(email, error.message);
      toast("Error de inicio de sesión: " + (error.message || "Código inválido o expirado."));
      throw error;
    }
  };

  return {
    signUp,
    signIn,
    signOut,
    requestAccessCode,
    signInWithCode,
  };
};
