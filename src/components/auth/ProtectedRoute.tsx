import React, { useEffect } from "react";
import { useNavigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

interface ProtectedRouteProps {
  requireAdmin?: boolean;
  requireEditPermission?: boolean;
  requireAuditView?: boolean;
  /** Rutas exclusivas del rol owner (propietario funcional) */
  requireOwner?: boolean;
  /** Junto a requireAdmin: permite el acceso también al rol owner */
  allowOwner?: boolean;
  allowReadOnly?: boolean;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  requireAdmin = false,
  requireEditPermission = false,
  requireAuditView = false,
  requireOwner = false,
  allowOwner = false,
  allowReadOnly = true,
}) => {
  const { user, isLoading, isAdmin, isReadOnly, isAuditor, isOwner, canEdit, canViewAudit } =
    useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!isLoading) {
      // Si el usuario no está autenticado, redirigir a la página de autenticación
      if (!user) {
        navigate("/auth");
        return;
      }

      if (requireAdmin && !isAdmin && !(allowOwner && isOwner)) {
        toast.error("Acceso denegado. Necesitas permisos de administrador.");
        navigate("/");
        return;
      }

      if (requireOwner && !isOwner) {
        toast.error("Acceso denegado. Esta sección es exclusiva del propietario del sistema.");
        navigate("/");
        return;
      }

      if (requireAuditView && !canViewAudit) {
        toast.error(
          "Acceso denegado. Solo administradores, propietarios o auditores pueden ver la auditoría.",
        );
        navigate("/");
        return;
      }

      if (requireEditPermission && !canEdit) {
        toast.error("Acceso denegado. No tienes permisos de edición.");
        navigate("/");
        return;
      }

      if (!allowReadOnly && isReadOnly) {
        toast.error("Acceso denegado. No tienes permisos para acceder a esta sección.");
        navigate("/");
        return;
      }
    }
  }, [
    user,
    isLoading,
    navigate,
    requireAdmin,
    requireEditPermission,
    requireAuditView,
    requireOwner,
    allowOwner,
    allowReadOnly,
    isAdmin,
    isAuditor,
    isOwner,
    canEdit,
    canViewAudit,
    isReadOnly,
    location.pathname,
  ]);

  // Mostrar un spinner o indicador de carga mientras se comprueba la autenticación
  if (isLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <div className="h-16 w-16 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
      </div>
    );
  }

  return user &&
    (!requireAdmin || isAdmin || (allowOwner && isOwner)) &&
    (!requireEditPermission || canEdit) &&
    (!requireAuditView || canViewAudit) &&
    (!requireOwner || isOwner) &&
    (allowReadOnly || !isReadOnly) ? (
    <Outlet />
  ) : null;
};

export default ProtectedRoute;
