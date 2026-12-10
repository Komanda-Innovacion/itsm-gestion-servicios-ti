import React, { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useModules } from "@/hooks/useModules";
import { esRutaHabilitada, obtenerModuloPorRuta } from "@/config/modules";

/**
 * Guardián de acceso por módulo: si la ruta actual pertenece a un módulo
 * deshabilitado (Configuración → Módulos), avisa y redirige al panel
 * principal. Aplica a todos los roles; los módulos núcleo y las rutas sin
 * módulo asignado (perfil) siempre pasan. Mientras la configuración carga
 * o si falla la lectura, no bloquea (fail-open).
 */
const ModuleAccessGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { mapa } = useModules();
  const location = useLocation();
  const navigate = useNavigate();
  const rutaAvisadaRef = useRef<string | null>(null);

  const pathname = location.pathname;
  const bloqueada = mapa !== null && !esRutaHabilitada(pathname, mapa);

  useEffect(() => {
    if (!bloqueada) return;
    if (rutaAvisadaRef.current !== pathname) {
      rutaAvisadaRef.current = pathname;
      const modulo = obtenerModuloPorRuta(pathname);
      toast.error(
        modulo
          ? `El módulo ${modulo.nombre} está deshabilitado. Pide a un administrador que lo reactive en Configuración → Módulos.`
          : "Este módulo está deshabilitado.",
      );
    }
    navigate("/", { replace: true });
  }, [bloqueada, pathname, navigate]);

  if (bloqueada) return null;
  return <>{children}</>;
};

export default ModuleAccessGuard;
