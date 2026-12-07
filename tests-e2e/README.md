# Prueba E2E real de Web Push

Harness para verificar de extremo a extremo las notificaciones Web Push del ITSM
contra el proyecto real (`oveqaxavcsskanbsrrzx`). **No simula la recepción**: el
navegador se suscribe a FCM y la Edge Function `send-push-notification` desplegada
envía el mensaje cifrado con RFC 8291.

## Requisitos

- Chromium de Playwright instalado (`npx playwright install chromium`).
- Puerto `8090` libre (configurable con `E2E_PORT`). El harness compila y sirve
  el build de producción con `vp preview`; **no** usa el dev server porque en dev
  no existe `/push-sw.js`.
- Una cuenta real del sistema. El acceso es con **código OTP enviado por correo**,
  así que el inicio de sesión es manual. El harness guarda el perfil de Chromium en
  `/tmp/tp-push-e2e-profile` (`E2E_PROFILE_DIR` para cambiarlo), por lo que las
  corridas siguientes reutilizan la sesión y **no vuelven a pedir el código**.
  Usa `E2E_FRESH=1` para empezar con un perfil limpio.
- Permiso de notificaciones de Chromium a nivel sistema operativo (macOS:
  Ajustes → Notificaciones → Chromium; Windows: Configuración → Notificaciones).

## Ejecución

```bash
# Opcional: precarga el correo; el código OTP lo escribes tú en la ventana.
E2E_EMAIL=tu.correo@dominio.com npm run test:e2e:push

# Login desde cero (borra el perfil guardado)
E2E_FRESH=1 E2E_EMAIL=tu.correo@dominio.com npm run test:e2e:push

# Sin tocar la ventana: el harness lee el código de un archivo
E2E_OTP_FILE=/tmp/otp.txt E2E_EMAIL=tu.correo@dominio.com npm run test:e2e:push
# …y en otra terminal, cuando llegue el correo:
echo 123456 > /tmp/otp.txt
```

Al abrirse la ventana de Chromium:

1. Inicia sesión (correo + código OTP). El test continúa solo.
2. El test activa las notificaciones push, envía mensajes y verifica la recepción.

El harness imprime un latido cada 30 s mientras espera el login (`… esperando
inicio de sesión (Ns restantes) — pestañas: …`), así se distingue «esperando al
usuario» de «colgado».

> Al instalarse/activarse el Service Worker, `push-sw.ts` recarga las pestañas
> abiertas (comportamiento intencional). El harness readquiere la pestaña viva,
> por lo que esa recarga no interrumpe la prueba.

Salida esperada al final:

```
✓ Fase A: proveedor sent=1/1; evento push + showNotification observados
✓ Fase B: proveedor sent=1/1; push recibido en segundo plano
✓ Fase C: proveedor sent=1/1; notificación registrada por el SW
✓ Limpieza: suscripción eliminada desde la UI
1 passed
```

## Qué prueba

| Fase     | Escenario                                            | Evidencia                                                                                                                                            |
| -------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| A        | Pestaña visible, envío desde la UI (`Enviar prueba`) | HTTP 200 de la función, evento `push` con datos en el SW, `showNotification` llamado con título/cuerpo esperados, `getNotifications()` del navegador |
| B        | App en segundo plano                                 | Igual que A, con otra pestaña enfocada                                                                                                               |
| C        | Sin pestaña de la app abierta                        | Función responde `sent>=1`; al reabrir, `getNotifications()` confirma que el SW mostró la notificación                                               |
| Limpieza | Baja desde la UI                                     | La suscripción de prueba se elimina                                                                                                                  |

## Qué NO prueba (limitaciones)

- **Pintura del aviso por el sistema operativo**: Playwright no puede observar el
  centro de notificaciones. Debe confirmarse visualmente.
- **Clic sobre la notificación del SO**: no es automatizable de forma fiable; el
  handler `notificationclick` se revisa por separado.
- **Cifrado**: esta prueba verifica entrega, no criptografía. Eso lo cubre
  `tests/pushCrypto.test.ts` (vector oficial RFC 8291).

## Datos que toca

- Crea una suscripción real en `push_subscriptions` con la cuenta usada y la
  elimina al final del test.
- Si el test falla antes de la limpieza, la fila puede quedar huérfana; se puede
  borrar desde Perfil → Notificaciones Push → Desactivar.

## Diagnóstico

- Traza y captura en `test-results/` (solo en fallo).
- Si la función responde `403`/`410`, el problema está en VAPID o en la
  suscripción, no en el cifrado; adjunta el código HTTP y el mensaje del
  proveedor (sin la URL completa de la suscripción).

### Corrida fallida del 2026-10-22 (causa raíz)

El login se completó correctamente (sesión en `localStorage` a las 22:11), pero el
test se quedó 15 min hasta agotar el tiempo. La traza
(`test.trace`) muestra dos defectos del harness, ya corregidos:

1. `page.evaluate` para detectar la sesión quedó pendiente 120 s y solo terminó
   cuando la navegación del login destruyó el contexto; el `catch` se lo tragó.
2. Al no detectar sesión, el harness intentó `fill('#email')` con `timeout: 0`.
   Como la página ya era el dashboard, ese locator nunca apareció y la espera fue
   infinita: el `catch` no llegó a ejecutarse.

Correcciones: la sesión se detecta por la respuesta de `POST /auth/v1/verify`
(y `context.storageState()`, ambos con tiempo límite), toda llamada de protocolo
lleva `withTimeout`, y `actionTimeout: 20 s` evita que un locator ausente cuelgue
el test. Además se registran los diálogos nativos en lugar de bloquear la página.

### Corrida exitosa del 2026-10-23 (referencia)

Primera pasada completa de las tres fases: A, B y C con `sent=1/2`, y baja de la
suscripción desde la UI. La única suscripción que falla es una fila del
2026-03-23 creada con una pareja VAPID anterior; el proveedor responde
`403: the VAPID credentials ... do not correspond to the credentials used to
create the subscriptions`. Es esperado: esa fila debe volver a suscribirse desde
su dispositivo y, mientras exista, `total` será mayor que `sent`.

Hallazgos de la prueba real (corregidos en la Edge Function):

1. **Formato de la clave VAPID**: el secreto de producción no está en PKCS#8; se
   aceptan PEM, SEC1 y escalar crudo de 32 bytes.
2. **Deno rechaza PKCS#8 sin clave pública**: `crypto.subtle.sign` lanza
   `InvalidEncoding` aunque `importKey` funcione (ring/aws-lc exige PKCS#8 v2).
   La clave se reconstruye con el punto público embebido antes de firmar.
3. **H10 confirmado**: la suscripción creada por la app acepta la firma hecha con
   `VAPID_PRIVATE_KEY_B64`, es decir, la clave privada del servidor corresponde a
   la pública que usa el frontend.

### Entrega tardía: es un resultado válido

En la verificación del 2026-10-23 se enviaron tres notificaciones seguidas. Solo
apareció la primera y las otras dos se recibieron **5 min 27 s después, en el
mismo instante** (tags `...837888` y `...838064`, separados por 176 ms).

No es un fallo de la función ni de FCM: los tres envíos respondieron `201` y los
tres eventos `push` llegaron al service worker. El navegador tenía el service
worker suspendido (ahorro de memoria/energía de Brave, o suspensión de Windows) y
liberó la cola al reanudar, dentro del `TTL` de 24 h.

Cómo distinguirlo de una pérdida real:

- **Llegó tarde** → existe `[SW] Push event received` en la consola del service
  worker (Application → Service Workers → `push-sw.js`), aunque el banner del
  sistema aparezca minutos después.
- **Se perdió** → no hay evento `push`; hay que revisar el log de la función
  (`Push SUCCESS`/`Push failed`) y el `status` de la respuesta.

Para reducir la espera, la función envía `Urgency: high` (RFC 8030), que pide al
push service entrega inmediata en lugar de agrupar. No despierta un navegador
suspendido por el sistema operativo.
