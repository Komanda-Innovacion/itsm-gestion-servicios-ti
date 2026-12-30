import { useEffect, type FC } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { initializeUserback, isUserbackEnabled } from "@/services/userbackService";

/**
 * Inicializa el widget de Userback cuando hay una sesión activa y lo
 * identifica con los datos del usuario autenticado. No renderiza UI: el
 * formulario se abre desde el menú de usuario o mediante el launcher.
 */
const UserbackProvider: FC = () => {
  const { user, profile } = useAuth();
  const userId = user?.id;
  const userEmail = user?.email ?? "";
  const userName = profile?.full_name || user?.email || "Usuario";
  const userRole = profile?.role;

  useEffect(() => {
    if (!userId || !isUserbackEnabled()) return;

    void initializeUserback({
      id: userId,
      info: {
        name: userName,
        email: userEmail,
        ...(userRole ? { role: userRole } : {}),
      },
    });
  }, [userId, userEmail, userName, userRole]);

  return null;
};

export default UserbackProvider;
