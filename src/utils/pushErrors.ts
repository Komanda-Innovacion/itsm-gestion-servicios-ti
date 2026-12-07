/**
 * Traduce los fallos de `PushManager.subscribe()` a mensajes accionables.
 *
 * El navegador lanza `DOMException` con textos en inglés y sin contexto: un
 * usuario de Brave veía únicamente "Registration failed - push service error"
 * y el botón se quedaba apagado sin explicación. Aquí se clasifica la causa y
 * se indica qué hacer, sin exponer detalles internos del navegador.
 */
export interface PushErrorInfo {
  /** Resumen del problema, en español. */
  message: string;
  /** Qué puede hacer la persona para resolverlo. */
  hint?: string;
}

interface ContextoNavegador {
  /** Brave oculta "Brave" en el user-agent: hay que detectarlo con `navigator.brave`. */
  isBrave?: boolean;
}

function nombre(error: unknown): string {
  if (error instanceof Error) return error.name;
  return "";
}

function detalle(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "";
}

/**
 * Brave sin servicios de Google para push: el registro con FCM es imposible
 * hasta que la persona active la opción en sus preferencias.
 */
const ES_PUSH_SERVICE = /push service|registration failed/i;

export function describePushError(error: unknown, contexto: ContextoNavegador = {}): PushErrorInfo {
  const tipo = nombre(error);
  const texto = detalle(error);

  if (tipo === "AbortError" && ES_PUSH_SERVICE.test(texto)) {
    if (contexto.isBrave) {
      return {
        message: "Brave no pudo registrarse con el servicio de notificaciones",
        hint: "Activa «Usar los servicios de Google para la mensajería push» en brave://settings/privacy, reinicia Brave por completo y vuelve a intentarlo.",
      };
    }
    return {
      message: "El navegador no pudo registrarse con el servicio de notificaciones",
      hint: "Revisa que el navegador tenga habilitados los servicios de notificaciones, reinícialo por completo y vuelve a intentarlo.",
    };
  }

  if (tipo === "NotAllowedError" || /permission|denied/i.test(texto)) {
    return {
      message: "El navegador bloqueó el permiso de notificaciones para este sitio",
      hint: "Habilita las notificaciones para este dominio en la configuración del navegador y recarga la página.",
    };
  }

  if (tipo === "InvalidStateError" || tipo === "InvalidAccessError") {
    return {
      message: "La clave de notificaciones no es válida para este navegador",
      hint: "Recarga la página e inténtalo de nuevo. Si persiste, reporta el problema a soporte.",
    };
  }

  if (tipo === "SecurityError") {
    return {
      message: "El navegador exige una conexión segura (HTTPS) para notificaciones",
      hint: "Abre el sistema con https:// y vuelve a intentarlo.",
    };
  }

  return {
    message: "No se pudieron activar las notificaciones push",
    hint: texto ? `Detalle del navegador: ${texto}` : undefined,
  };
}

/**
 * Compara la clave con la que se creó una suscripción existente con la clave
 * pública actual. Una suscripción firmada con otra pareja VAPID es rechazada
 * por el proveedor con 403 en cada envío, así que hay que reemplazarla.
 */
export function matchesVapidKey(
  applicationServerKey: ArrayBuffer | null | undefined,
  vapidPublicKeyB64Url: string,
): boolean {
  if (!applicationServerKey) return false;

  const padding = "=".repeat((4 - (vapidPublicKeyB64Url.length % 4)) % 4);
  const base64 = (vapidPublicKeyB64Url + padding).replace(/-/g, "+").replace(/_/g, "/");

  let esperada: Uint8Array;
  try {
    const raw = atob(base64);
    esperada = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  } catch {
    return false;
  }

  const actual = new Uint8Array(applicationServerKey);
  if (actual.length !== esperada.length) return false;
  return actual.every((byte, i) => byte === esperada[i]);
}
