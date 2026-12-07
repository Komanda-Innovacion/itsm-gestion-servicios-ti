/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";
import { clientsClaim } from "workbox-core";

declare let self: ServiceWorkerGlobalScope;

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Activa el nuevo SW de inmediato tras cada deploy en lugar de esperar a que
// se cierren todas las pestañas (evita servir bundles viejos desde caché).
self.skipWaiting();
clientsClaim();

// Recarga las pestañas abiertas al activarse un SW nuevo para que toda la
// sesión corra sobre el mismo bundle (evita mezclar chunks de versiones).
self.addEventListener("activate", (event) => {
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) =>
      Promise.all(
        clientList
          .filter((client) => client.url.startsWith(self.location.origin))
          .map((client) => {
            if ("navigate" in client) {
              return client.navigate(client.url).catch(() => undefined);
            }
            return undefined;
          }),
      ),
    ),
  );
});

self.addEventListener("push", (event) => {
  console.log("[SW] Push event received", event);

  let data = {
    title: "ITSM",
    body: "Tienes una nueva notificación",
    icon: self.location.origin + "/icons/icon-192.png",
    badge: self.location.origin + "/icons/icon-192.png",
    data: {} as Record<string, unknown>,
  };

  if (event.data) {
    try {
      data = { ...data, ...event.data.json() };
      console.log("[SW] Parsed push data:", JSON.stringify(data));
    } catch (e) {
      console.error("[SW] Parse error:", e);
      try {
        data.body = event.data.text() || data.body;
      } catch {
        data.body = "Datos no disponibles";
      }
    }
  }

  const ticketId = (data.data as { ticketId?: string })?.ticketId || "default";
  const tag = `tp-${ticketId}-${Date.now()}`;

  const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean; data?: unknown } =
    {
      body: data.body,
      icon: data.icon,
      badge: data.badge,
      vibrate: [200, 100, 200],
      data: data.data,
      tag,
      renotify: true,
      silent: false,
    };

  event.waitUntil(
    Promise.resolve()
      .then(() => self.registration.showNotification(data.title, options))
      .then(() => console.log(`[SW] Notification shown: "${data.title}" tag=${tag}`))
      .catch((err: Error) => {
        console.error("[SW] showNotification failed:", err.name, err.message);
        return self.registration.showNotification(data.title, {
          ...options,
          tag: `fallback-${Date.now()}`,
        });
      }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  if (event.action === "close") {
    return;
  }

  const ticketId = (event.notification.data as { ticketId?: string })?.ticketId;
  const url = ticketId ? `/helpdesk/tickets/${ticketId}` : "/helpdesk/tickets";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && "focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(url);
      }
    }),
  );
});

self.addEventListener("notificationclose", () => {});
