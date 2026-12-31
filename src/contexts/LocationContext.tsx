import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useLocation } from "react-router-dom";
import {
  obtenerUbicacionRuta,
  type DetalleUbicacionRuta,
  type UbicacionRuta,
} from "@/components/layout/breadcrumbs";

interface DetalleRegistrado extends DetalleUbicacionRuta {
  pathname: string;
}

interface LocationContextValue {
  ubicacion: UbicacionRuta;
  registrarDetalle: (pathname: string, detalle: DetalleUbicacionRuta) => void;
  limpiarDetalle: (pathname: string) => void;
}

const LocationContext = createContext<LocationContextValue | null>(null);

const normalizarRuta = (pathname: string): string => pathname.replace(/\/+$/, "") || "/";

interface LocationProviderProps {
  children: React.ReactNode;
}

/**
 * Mantiene la ubicación activa de la aplicación y permite que las vistas de
 * detalle publiquen su etiqueta e identificador para breadcrumbs y título.
 */
export const LocationProvider: React.FC<LocationProviderProps> = ({ children }) => {
  const { pathname } = useLocation();
  const rutaActual = normalizarRuta(pathname);
  const [registro, setRegistro] = useState<DetalleRegistrado | null>(null);

  const registrarDetalle = useCallback(
    (ruta: string, detalle: DetalleUbicacionRuta) => {
      setRegistro({
        pathname: normalizarRuta(ruta),
        etiqueta: detalle.etiqueta,
        copiar: detalle.copiar,
      });
    },
    [],
  );

  const limpiarDetalle = useCallback((ruta: string) => {
    const rutaNormalizada = normalizarRuta(ruta);
    setRegistro((anterior) =>
      anterior?.pathname === rutaNormalizada ? null : anterior,
    );
  }, []);

  const detalleActivo =
    registro?.pathname === rutaActual ? registro : undefined;

  const ubicacion = useMemo(
    () => obtenerUbicacionRuta(pathname, detalleActivo),
    [pathname, detalleActivo],
  );

  const value = useMemo<LocationContextValue>(
    () => ({ ubicacion, registrarDetalle, limpiarDetalle }),
    [ubicacion, registrarDetalle, limpiarDetalle],
  );

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
};

/**
 * Devuelve la ubicación resuelta. Si se usa fuera del provider (por ejemplo en
 * una prueba aislada), calcula la ruta directamente desde el pathname.
 */
export function useUbicacionApp(): UbicacionRuta {
  const contexto = useContext(LocationContext);
  const { pathname } = useLocation();

  if (contexto) return contexto.ubicacion;
  return obtenerUbicacionRuta(pathname);
}

/**
 * Publica la etiqueta y el identificador de la vista de detalle actual.
 * Se limpia automáticamente al desmontar o cambiar de ruta.
 */
export function useDetalleUbicacion(
  detalle: DetalleUbicacionRuta | null | undefined,
): void {
  const contexto = useContext(LocationContext);
  const { pathname } = useLocation();
  const ruta = normalizarRuta(pathname);
  const etiqueta = detalle?.etiqueta?.trim();
  const copiar = detalle?.copiar?.trim();
  const registrarDetalle = contexto?.registrarDetalle;
  const limpiarDetalle = contexto?.limpiarDetalle;

  useEffect(() => {
    if (!registrarDetalle || !limpiarDetalle) return;

    if (!etiqueta) {
      limpiarDetalle(ruta);
      return;
    }

    registrarDetalle(ruta, { etiqueta, copiar: copiar || undefined });
    return () => limpiarDetalle(ruta);
  }, [registrarDetalle, limpiarDetalle, ruta, etiqueta, copiar]);
}
