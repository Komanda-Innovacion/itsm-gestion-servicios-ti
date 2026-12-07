import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

import { VAPID_PUBLIC_KEY } from "@/config/vapid";
import { describePushError, matchesVapidKey, type PushErrorInfo } from "@/utils/pushErrors";

/** Brave oculta su marca en el user-agent; solo se detecta por esta API. */
function esBrave(): boolean {
  return typeof navigator !== "undefined" && "brave" in navigator;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");

  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Devuelve el registro del service worker, registrándolo si no existe.
 *
 * `navigator.serviceWorker.ready` NO resuelve si no hay ningún registro: un
 * usuario nuevo se quedaba en «Activando…» para siempre. Por eso primero se
 * obtiene o se crea el registro y solo después se espera a que esté activo.
 */
async function obtenerRegistro(): Promise<ServiceWorkerRegistration> {
  const existente = await navigator.serviceWorker.getRegistration("/");
  const registro =
    existente ?? (await navigator.serviceWorker.register("/push-sw.js", { scope: "/" }));

  await esperarActivacion(registro);
  return registro;
}

function esperarActivacion(registration: ServiceWorkerRegistration): Promise<void> {
  if (registration.active) return Promise.resolve();

  const worker = registration.installing || registration.waiting;
  if (!worker) return Promise.resolve();
  if (worker.state === "activated") return Promise.resolve();

  return new Promise<void>((resolve) => {
    worker.addEventListener("statechange", () => {
      if (worker.state === "activated") resolve();
    });
  });
}

/**
 * Crea la suscripción push. Si el navegador responde con un error del servicio
 * de notificaciones, se reintenta una sola vez tras volver a registrar el
 * service worker (el registro previo puede estar dañado).
 *
 * En Brave no se reintenta: ese fallo significa que los servicios de Google
 * para push están desactivados, así que re-registrar solo destruiría un
 * service worker sano sin resolver nada.
 */
async function crearSuscripcion(
  registration: ServiceWorkerRegistration,
): Promise<PushSubscription> {
  const opciones: PushSubscriptionOptionsInit = {
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
  };

  try {
    console.log("Subscribing to push manager with VAPID key...");
    return await registration.pushManager.subscribe(opciones);
  } catch (error) {
    const texto = error instanceof Error ? error.message : String(error);
    if (esBrave() || !/push service|registration failed/i.test(texto)) throw error;

    console.warn("[push] Reintento tras volver a registrar el service worker…");
    await registration.unregister().catch(() => false);
    const fresh = await navigator.serviceWorker.register("/push-sw.js", { scope: "/" });
    await esperarActivacion(fresh);
    return fresh.pushManager.subscribe(opciones);
  }
}

export function usePushNotifications() {
  const { user } = useAuth();
  const [isSupported, setIsSupported] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [pushError, setPushError] = useState<PushErrorInfo | null>(null);

  // Check if push notifications are supported
  useEffect(() => {
    const supported =
      "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    setIsSupported(supported);

    if (supported) {
      setPermission(Notification.permission);
    }

    setIsLoading(false);
  }, []);

  /**
   * El estado se deriva de la suscripción real del navegador, no de banderas
   * locales: así la interfaz nunca muestra "Activo" sin suscripción ni deja el
   * botón apagado sin motivo visible.
   */
  const refreshSubscription = useCallback(async (): Promise<boolean> => {
    try {
      // Sin registro no hay suscripción posible: no se espera a `ready`, que
      // nunca resolvería y dejaría la tarjeta cargando.
      const registration = await navigator.serviceWorker.getRegistration("/");
      if (!registration) {
        setIsSubscribed(false);
        return false;
      }
      // Comprobar si hay una versión nueva del SW: una pestaña abierta durante
      // un despliegue seguiría sirviendo el bundle anterior indefinidamente.
      void registration.update().catch(() => undefined);
      const subscription = await registration.pushManager.getSubscription();
      setIsSubscribed(!!subscription);
      return !!subscription;
    } catch (error) {
      console.error("[push] Error checking subscription:", error);
      setIsSubscribed(false);
      return false;
    }
  }, []);

  // Register service worker and check subscription status
  useEffect(() => {
    if (!isSupported || !user) return;
    void refreshSubscription();
  }, [isSupported, user, refreshSubscription]);

  const subscribe = useCallback(async () => {
    if (!isSupported || !user) {
      console.error("Push not supported or no user:", { isSupported, user: !!user });
      toast.error("Las notificaciones push no están disponibles");
      return false;
    }

    setIsLoading(true);
    console.log("Starting push subscription process...");

    try {
      // Request notification permission
      console.log("Requesting notification permission...");
      const permissionResult = await Notification.requestPermission();
      setPermission(permissionResult);
      console.log("Permission result:", permissionResult);

      if (permissionResult !== "granted") {
        toast.error("Permiso de notificaciones denegado");
        setIsLoading(false);
        return false;
      }

      const registration = await obtenerRegistro();
      console.log("Service worker ready:", registration.active?.state);

      // Se reutiliza la suscripción local solo si fue creada con la clave VAPID
      // actual. Una suscripción hecha con otra pareja de claves es rechazada por
      // el proveedor con 403 en cada envío, así que se reemplaza. El borrado en
      // la base se hace DESPUÉS de tener la nueva: si el registro falla, no se
      // pierde la suscripción que la persona ya tenía.
      const existente = await registration.pushManager.getSubscription();
      let endpointViejo: string | null = null;
      let subscription: PushSubscription;

      if (existente && matchesVapidKey(existente.options?.applicationServerKey, VAPID_PUBLIC_KEY)) {
        console.log("[push] Reutilizando la suscripción existente (clave VAPID vigente)");
        subscription = existente;
      } else {
        if (existente) {
          endpointViejo = existente.endpoint;
          await existente.unsubscribe();
        }
        subscription = await crearSuscripcion(registration);
      }
      // Solo el dominio del proveedor: el endpoint completo identifica al
      // dispositivo y no debe quedar en la consola.
      console.log("[push] Suscripción creada · proveedor:", new URL(subscription.endpoint).host);

      // Extract keys from subscription
      const subscriptionJSON = subscription.toJSON();
      const p256dh = subscriptionJSON.keys?.p256dh || "";
      const auth = subscriptionJSON.keys?.auth || "";

      console.log("Subscription keys extracted:", { p256dh: !!p256dh, auth: !!auth });
      console.log("User ID for subscription:", user.id);

      // Save subscription to database
      console.log("Saving subscription to database...");
      const { error } = await supabase
        .from("push_subscriptions")
        .upsert(
          {
            user_id: user.id,
            endpoint: subscription.endpoint,
            p256dh,
            auth,
            device_info: {
              userAgent: navigator.userAgent,
              platform: navigator.platform,
              language: navigator.language,
            },
          },
          {
            onConflict: "user_id,endpoint",
          },
        )
        .select();

      // `data` incluye el endpoint de la suscripción: no se registra en consola.
      console.log("Subscription saved:", { ok: !error });

      if (error) {
        console.error("Error saving subscription:", error);
        setPushError({
          message: "El navegador creó la suscripción pero no se pudo guardar",
          hint: "Revisa tu conexión y vuelve a intentarlo. Si persiste, reporta el problema a soporte.",
        });
        toast.error(`No se pudo guardar la suscripción: ${error.message}`);
        setIsLoading(false);
        return false;
      }

      // La nueva suscripción ya está guardada: ahora sí se elimina el registro
      // de la anterior, que el proveedor rechazaría en cada envío.
      if (endpointViejo && endpointViejo !== subscription.endpoint) {
        const { error: errorBorrado } = await supabase
          .from("push_subscriptions")
          .delete()
          .eq("user_id", user.id)
          .eq("endpoint", endpointViejo);
        if (errorBorrado) {
          console.warn("[push] No se pudo borrar la suscripción anterior:", errorBorrado.message);
        }
      }

      console.log("Subscription saved successfully!");
      setPushError(null);
      setIsSubscribed(true);
      toast.success("Notificaciones push activadas");

      await new Promise((resolve) => setTimeout(resolve, 1000));
      setIsLoading(false);
      return true;
    } catch (error) {
      const info = describePushError(error, { isBrave: esBrave() });
      console.error("Error subscribing to push:", info.message, error);
      setPushError(info);
      setIsSubscribed(false);
      toast.error(info.message, { description: info.hint, duration: 10_000 });
      setIsLoading(false);
      return false;
    }
  }, [isSupported, user]);

  const unsubscribe = useCallback(async () => {
    if (!user) return false;

    setIsLoading(true);

    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();

      if (subscription) {
        await subscription.unsubscribe();

        // Remove from database
        await supabase
          .from("push_subscriptions")
          .delete()
          .eq("user_id", user.id)
          .eq("endpoint", subscription.endpoint);
      }

      setIsSubscribed(false);
      setPushError(null);
      toast.success("Notificaciones push desactivadas");
      setIsLoading(false);
      return true;
    } catch (error) {
      console.error("Error unsubscribing from push:", error);
      toast.error("Error al desactivar notificaciones push");
      setIsLoading(false);
      return false;
    }
  }, [user]);

  const testNotification = useCallback(async () => {
    if (!isSubscribed) {
      toast.error("Primero activa las notificaciones push");
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 500));

    try {
      const { error, data } = await supabase.functions.invoke("send-push-notification", {
        body: {
          userId: user?.id,
          title: "🔔 Prueba de notificación",
          body: "Las notificaciones push están funcionando correctamente",
          data: { test: true },
        },
      });

      console.log("[testNotification] Response:", { error, data });

      const enviadas = (data as { sent?: number } | null)?.sent ?? 0;

      if (error) {
        console.error("Error sending test notification:", error);
        toast.error("No se pudo enviar la notificación de prueba");
      } else if (enviadas > 0) {
        // `success` es false si alguna suscripción falla (p. ej. un dispositivo
        // viejo), pero basta con que una la haya recibido para confirmar.
        toast.success("Notificación de prueba enviada");
      } else {
        toast.error("Ningún dispositivo recibió la notificación", {
          description:
            "Revisa que las notificaciones estén activadas en este navegador y vuelve a intentarlo.",
        });
      }
    } catch (error) {
      console.error("Error testing push:", error);
      toast.error("Error al probar notificación");
    }
  }, [isSubscribed, user]);

  return {
    isSupported,
    isSubscribed,
    isLoading,
    permission,
    pushError,
    subscribe,
    unsubscribe,
    testNotification,
  };
}
