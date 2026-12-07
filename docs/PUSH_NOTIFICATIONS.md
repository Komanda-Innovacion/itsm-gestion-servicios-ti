# Push Notifications - ITSM - Gestión de Servicios de TI

Sistema de notificaciones push basado en Web Push API con Firebase Cloud Messaging (FCM) y VAPID authentication.

## Arquitectura

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐     ┌────────────────┐
│  Frontend   │────▶│  Supabase   │────▶│    FCM     │────▶│   Browser SW   │
│  (Vite PWA)│     │ Edge Func   │     │ (Google)   │     │  (showNotif)  │
└─────────────┘     └──────────────┘     └─────────────┘     └────────────────┘
     │                    │                                        │
     │  1. subscribe()    │                                        │
     │  2. save to DB     │                                        │
     │                    │                                        │
     │  userId + endpoint │  3. invoke()                           │
     │  p256dh + auth    │  4. JWT sign + encrypt                │
     │                    │  5. POST to FCM endpoint              │
```

## Componentes

### 1. Frontend (PWA + Service Worker)

- **Archivo**: `src/sw.ts` (PWA injectManifest)
- **Fallback**: `public/sw.js` (manual)
- **Hook**: `src/hooks/usePushNotifications.ts`
- **Config**: `src/config/vapid.ts`
- **UI**: `src/components/profile/PushNotificationSection.tsx`

### 2. Supabase Edge Function

- **Archivo**: `supabase/functions/send-push-notification/index.ts`
- Maneja firma JWT VAPID y encryption RFC 8291

### 3. Base de Datos

- **Tabla**: `public.push_subscriptions`
- **Campos**: user_id, endpoint, p256dh, auth, device_info, created_at, updated_at

## Compatibilidad por Navegador y Sistema Operativo

### Desktop (Windows, macOS, Linux)

| Navegador    | Estado | Notas                   |
| ------------ | ------ | ----------------------- |
| Chrome 50+   | ✅     | Soporte completo        |
| Firefox 44+  | ✅     | Soporte completo        |
| Edge 79+     | ✅     | Basado en Chromium      |
| Safari 16.4+ | ✅     | Requiere macOS Ventura+ |

### Móvil (Android)

| Navegador        | Estado | Notas                          |
| ---------------- | ------ | ------------------------------ |
| Chrome 50+       | ✅     | Funciona con navegador cerrado |
| Firefox 50+      | ✅     | Funciona con navegador cerrado |
| Edge             | ✅     | Basado en Chromium             |
| Samsung Internet | ✅     | Basado en Chromium             |

### Móvil (iOS/iPadOS)

| Navegador    | Estado | Notas                              |
| ------------ | ------ | ---------------------------------- |
| Safari 16.4+ | ⚠️     | Solo funciona con Safari abierto   |
| Chrome       | ❌     | No soportado (Apple limita WebKit) |
| Firefox      | ❌     | No soportado                       |
| Edge         | ❌     | No soportado                       |

> **Importante**: Apple requiere que todo navegador en iOS use WebKit (el motor de Safari). Por esto, solo Safari puede registrar Service Workers para push en iOS.

## Flujo de Usuario

### Activar Notificaciones

1. Usuario accede a **Configuración → Notificaciones Push**
2. Presiona **"Activar notificaciones"**
3. Navegador solicita permiso
4. Service Worker se suscribe al PushManager con clave VAPID
5. Suscripción guardada en `public.push_subscriptions`

### Recepción de Notificaciones

**Cuando el sitio está abierto:**

- Service Worker recibe evento `push`
- Muestra notificación inmediatamente

**Cuando el sitio está cerrado (Desktop Android):**

- FCM entrega el push al Service Worker
- Service Worker muestra notificación
- Al hacer clic, abre la URL correspondiente

**Cuando el sitio está cerrado (iOS Safari):**

- Requiere que Safari esté abierto en segundo plano
- iOS no permite Service Workers en background indefinitely

## API del Backend

### Enviar Notificación

```bash
POST /functions/v1/send-push-notification
Content-Type: application/json
Authorization: Bearer <SUPABASE_SERVICE_KEY>

{
  "title": "Nuevo Ticket",
  "body": "Se asignó ticket #123",
  "userId": "uuid-del-usuario"    # Opcional: enviar solo a este usuario
  "userIds": ["uuid1", "uuid2"]    # Opcional: enviar a varios usuarios
  # Sin userId: envía a TODOS los usuarios suscritos
}
```

### Respuesta

```json
{
  "success": true,
  "sent": 5,
  "total": 10,
  "details": [
    { "endpoint": "...", "success": true },
    { "endpoint": "...", "success": false, "error": "Expired: 410" }
  ]
}
```

### Suscripciones

```bash
# Listar todas
GET /functions/v1/send-push-notification/subscriptions

# Listar por usuario
GET /functions/v1/send-push-notification/subscriptions?userId=<uuid>

# Eliminar suscripción
DELETE /functions/v1/send-push-notification/subscriptions?endpoint=<url-encoded-endpoint>

# Eliminar todas de un usuario
DELETE /functions/v1/send-push-notification/subscriptions?userId=<uuid>

# Eliminar TODAS
DELETE /functions/v1/send-push-notification/subscriptions?all=true
```

## Seguridad

### VAPID Keys

- Las claves VAPID se almacenan en **Supabase Secrets**
- `VAPID_PUBLIC_KEY`: Clave pública en formato base64url (sin saltos de línea)
- `VAPID_PRIVATE_KEY`: Clave privada en formato PEM PKCS#8 (sin saltos de línea)

### Encryption (RFC 8291)

- Payload encriptado con AES-128-GCM
- ECDH para intercambio de claves
- HKDF para derivación de claves simétricas

### Recomendaciones

- ❌ No exponer `VAPID_PRIVATE_KEY` en frontend
- ❌ No guardar suscripciones sin validar userId
- ✅ Usar siempre HTTPS
- ✅ Validar permisos de notificación

## Troubleshooting

### Problema: "VAPID credentials do not correspond"

**Causa**: La clave pública del frontend no coincide con la clave privada del backend.

**Solución**: Regenerar claves VAPID y actualizar en:

1. `src/config/vapid.ts` (frontend)
2. Supabase Secrets `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY`

### Problema: "Push subscription expired (410)"

**Causa**: El navegador invalidó la suscripción o las claves cambiaron.

**Solución**: El usuario debe re-suscribirse.

### Problema: Notificación no aparece en iOS

**Causa**: El navegador no soporta Web Push (Chrome/Firefox en iOS).

**Solución**: Usar Safari en iOS 16.4+.

### Problema: Service Worker no recibe push

**Causa**: El Service Worker está desactualizado o hay conflicto entre versiones.

**Solución**:

1. DevTools → Application → Service Workers
2. "skipWaiting" en la versión nueva
3. O "Unregister" y recargar la página

## Regenerar Claves VAPID

```bash
# Generar nueva clave privada en formato PEM
openssl ecparam -name prime256v1 -genkey | \
  openssl pkcs8 -topk8 -nocrypt | \
  tr -d '\n' > /tmp/vapid_private.pem

# Generar clave pública en formato base64url
openssl ec -in /tmp/vapid_private.pem -pubout -outform DER | \
  tail -c 65 | base64 | tr '+/' '-_' | tr -d '='

# Actualizar en Supabase
npx supabase secrets set VAPID_PRIVATE_KEY="$(cat /tmp/vapid_private.pem)"
npx supabase secrets set VAPID_PUBLIC_KEY="<clave-pública-base64url>"

# Actualizar en frontend
# Editar src/config/vapid.ts con la nueva clave pública
```

## Recursos

- [Web Push API - MDN](https://developer.mozilla.org/en-US/docs/Web/API/Push_API)
- [FCM Web Push](https://firebase.google.com/docs/cloud-messaging/js/client)
- [RFC 8291 - Message Encryption for Web Push](https://datatracker.ietf.org/doc/html/rfc8291)
- [VAPID - RFC 8292](https://datatracker.ietf.org/doc/html/rfc8292)
