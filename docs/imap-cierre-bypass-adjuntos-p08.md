# Cierre del bypass de adjuntos — P0.8 ETAPA 3.4

**Etapa**: P0.8 ETAPA 3.4 — corrección de seguridad server-side para adjuntos.
**Fecha de ejecución**: 2026-12-28.
**Ámbito**: repositorio local `itsm-gestion-servicios-ti` (worktree `t3-ebf63ba5-669b82241fa51bd3`), rama `main`.
**Entorno**: Node v26.13.0 · Vitest 5.0.5 (`vite-plus/test`) · PostgreSQL 16.16 en contenedor efímero (`postgres:16-alpine`) · sin conexión a Supabase, Storage, Cloudinary ni Resend.

> **Documento de referencia ausente**: la tarea cita
> `docs/imap-auditoria-frontera-adjuntos-p08.md`, que **no existe en el
> repositorio**. El diseño de esta etapa se reconstruyó a partir del código
> real y está en `docs/imap-diseno-bypass-adjuntos-p08.md`.

---

## 1. Dictamen

**PASS CON BLOQUEOS ACOTADOS** — el bypass de validación de adjuntos queda
cerrado y demostrado por ejecución:

- **El bypass era real** y está **reproducido** en PostgreSQL aislado: en el
  estado previo, un staff y el cliente de un ticket **consiguen** insertar un
  `.exe` y una ruta arbitraria directamente en el bucket `ticket-attachments`.
- **Cerrado**: tras la migración, `authenticated` y `anon` **no pueden
  escribir** en el bucket por ninguna vía; la lectura y el borrado por admin
  se conservan; `service_role` (la Edge Function) sigue escribiendo.
- **La validación server-side** es ahora la única autoridad: MIME, tamaño,
  extensión y firma se comprueban en el servidor, con la identidad y la
  autorización sobre el ticket resueltas **antes** de cualquier operación
  privilegiada.
- **La paridad web ↔ correo entrante** está verificada por pruebas.

**No se autoriza producción** con este dictamen: no se ejecutó ningún comando
contra el proyecto remoto `rpcivoqkuwwkyfmqprcz`, no se desplegó ninguna Edge
Function ni se aplicó ninguna migración. El despliegue exige el orden del §6.

---

## 2. Qué se corrigió

| # | Hallazgo | Corrección |
|---|---|---|
| 1 | La política `storage.objects` "Portal: staff y cliente suben adjuntos a sus tickets" (`20261022000001:302-315`) admitía **cualquier objeto** para un usuario autenticado. La validación vivía **solo en el navegador** (`src/services/attachmentPolicy.ts`). | Se eliminan las políticas de `INSERT` sobre el bucket. Toda escritura pasa por la Edge Function `upload-ticket-attachment`. |
| 2 | `src/services/ticketAttachmentService.ts` subía el archivo **directo a Storage** con la sesión del usuario y luego insertaba la fila: dos escrituras no atómicas (archivo huérfano si falla el `insert`). | La función sube y registra; si el registro falla, **borra el objeto** (compensación). Nunca queda archivo sin metadatos ni metadatos sin archivo. |
| 3 | La ruta del objeto la calculaba el cliente (`Date.now()` + nombre saneado): predecible y colisionable. | La ruta la construye el **servidor**: `tickets/<uuid>/<uuid4>-<nombre saneado>`, con `upsert: false`. Dos cargas del mismo archivo no colisionan. |
| 4 | `create-portal-ticket` (Portal de Soporte, **ruta web**) validaba solo MIME y tamaño: un ejecutable renombrado a `.pdf` entraba por ahí. | Valida con el perfil web del módulo compartido (MIME, tamaño, extensión y firma). |
| 5 | `receive-ticket-email` (webhook de correo) **no validaba nada**: cualquier adjunto, incluido un ejecutable, entraba al bucket tal cual. | Valida con el perfil de correo entrante (MIME, tamaño, extensión, firma). |
| 6 | El criterio de adjuntos estaba **duplicado y divergente** entre la ruta web (`attachmentPolicy.ts`) y la ruta IMAP (`imap-limits.ts`): la web aceptaba `%PDF-` en cualquier lugar de los primeros 1024 bytes y no exigía firma en el office legado; la IMAP exigía `%PDF-` en el offset 0 y firmaba el office. | **Un solo módulo** (`_shared/attachment-policy.ts`) con dos perfiles explícitos y documentados. |
| 7 | La fila de metadatos podía insertarse directamente por `authenticated`, apuntando a rutas arbitrarias. | Se cierra el `INSERT` directo sobre `public.ticket_attachments`; solo `service_role` registra. |
| 8 | `ticket_attachments.file_path` no tenía ninguna restricción de forma. | `CHECK chk_ticket_attachments_file_path`: sin traversal, sin ruta absoluta, sin segmentos vacíos, longitud acotada. |
| 9 | El bucket no tenía tope de tamaño en la capa de Storage. | `file_size_limit = 20 MB` (capa de defensa en profundidad). |
| 10 | El frontend mostraba siempre «Error al subir archivos», sin el motivo real. | Se propaga el mensaje del servidor («Extensión de archivo no permitida», etc.). |

---

## 3. Diseño final

Documentado en `docs/imap-diseno-bypass-adjuntos-p08.md`. Resumen:

### 3.1 Arquitectura

```
Navegador                          Supabase (proyecto rpcivoqkuwwkyfmqprcz)
──────────                          ─────────────────────────────────────────
addAttachment(ticketId, file)
  ├─ validateAttachmentFile()  ← defensa en profundidad (cliente)
  └─ functions.invoke("upload-ticket-attachment", FormData)
                                    │
                                    ├─ gateway: verify_jwt = true
                                    ├─ autorizarLlamada()  → userId (rechaza anon)
                                    ├─ rpc portal_can_view_ticket(ticket) con el JWT del usuario
                                    ├─ ¿ticket existe? ─no→ 404
                                    ├─ validar archivo (perfil web, servidor)
                                    ├─ ruta canónica: tickets/<uuid>/<uuid>-<nombre>
                                    ├─ storage.upload(upsert:false)   ← service_role
                                    ├─ insert ticket_attachments       ← service_role
                                    │     └─ si falla → storage.remove() (compensación)
                                    └─ insert ticket_history

Escritura directa a Storage por un usuario normal
  └─ storage.objects: SIN política de INSERT → rechazo por RLS
```

### 3.2 El `service_role` no es atajo de autorización

La decisión de seguridad vive en `supabase/functions/_shared/attachment-upload.ts`
—módulo **puro**, sin dependencias de Deno ni de Supabase— y el orden es fijo
y está verificado por pruebas:

```
1. identidad (401) → 2. autorización sobre el ticket (403)
→ 3. existencia del ticket (404) → 4. política del archivo (400)
→ 5. subida → 6. metadatos (con compensación) → 7. historial
```

- El rol `anon` **y** el rol `service_role` se rechazan en el paso 1: este
  endpoint es de usuario; sin sesión no hay identidad que validar.
- La autorización sobre el ticket la decide **la base de datos**:
  `portal_can_view_ticket(uuid)` invocada **con el JWT del propio usuario**, de
  modo que `auth.uid()` y `auth.jwt()` ven los claims del solicitante y el
  veredicto es idéntico al de las políticas RLS de `tickets`,
  `ticket_attachments` y `storage.objects`.
- Nada se escribe (ni en Storage ni en la tabla) antes de los pasos 1 a 4.

### 3.3 Perfiles de la política compartida

| Criterio | Web | Correo entrante (IMAP / webhook) |
|---|---|---|
| MIME admitidos | 14 | 13 |
| Tope de tamaño | 20 MB | 10 MB |
| Extensión obligatoria | sí | no |
| Lista blanca de extensiones | sí | no |
| **Extensiones ejecutables bloqueadas** | **idéntica** | **idéntica** |
| **Firma del contenido** | **idéntica** | **idéntica** |

Las dos diferencias por perfil son restricciones de **producto**, no de
seguridad, y están justificadas: en las rutas de correo un adjunto bloqueado
implica **descartar el correo entero** (regla F5-13), de modo que exigir
extensión o una lista blanca cerrada rechazaría correos legítimos (`.log`,
`.bak`, adjuntos sin nombre) y el usuario se quedaría sin ticket.

### 3.4 Endurecimientos colaterales

- **Firma de PDF**: se unifica a la regla estricta (`%PDF-` en el offset 0).
  La regla anterior de la web (búsqueda en los primeros 1024 bytes) dejaba
  pasar un ejecutable cuyo primer kilobyte contuviera la cadena `%PDF-`. La
  tolerancia al preámbulo es una concesión del *lector* (ISO 32000-1 §7.5.2),
  no un requisito de almacenamiento.
- **Office legado** (`.doc`, `.xls`): se unifica a la regla de IMAP
  (OLE2 `D0 CF 11 E0` o paquete OOXML). Endurece la ruta web, que antes no
  exigía firma alguna para esos formatos.
- **Ruta IMAP**: ahora comprueba **todos** los segmentos de extensión (antes
  solo el último), de modo que `factura.pdf.exe` queda bloqueado.

---

## 4. Archivos

### 4.1 Nuevos

| Archivo | Contenido | SHA-256 (16) |
|---|---|---|
| `supabase/functions/_shared/attachment-policy.ts` | Política compartida: perfiles, firmas, saneo, ruta canónica | `0bfd4b71531077a8` |
| `supabase/functions/_shared/attachment-upload.ts` | Orquestación pura de la carga (orden, veredicto, compensación) | `38b65717e755c79e` |
| `supabase/functions/upload-ticket-attachment/index.ts` | Edge Function de carga (adaptador Deno/Supabase) | `14c71cb46fcbad16` |
| `supabase/migrations/20261228120000_cerrar_escritura_directa_adjuntos.sql` | Cierre de políticas de Storage + `CHECK` de `file_path` + tope del bucket | `f3450aa68e0a5ee8` |
| `tests/attachmentPolicyParity.test.ts` | Paridad web ↔ correo entrante + ruta canónica (31 pruebas) | `de4444292fb08dc7` |
| `tests/uploadTicketAttachment.test.ts` | Comportamiento del orquestador (17) + contract-locks (19) | `3ac9342e73f99ddf` |
| `tests/sql/adjuntos/00_stub_storage_schema.sql` | Stub de esquema para PostgreSQL aislado | — |
| `tests/sql/adjuntos/10_politicas_previas.sql` | Estado previo real + **demostración del bypass** | — |
| `tests/sql/adjuntos/20_acceptance.sql` | Aceptación del estado cerrado (A1–A11) | — |
| `scripts/test-adjuntos-aislado.sh` | Runner del laboratorio (contenedor efímero, sin puertos) | — |
| `docs/imap-diseno-bypass-adjuntos-p08.md` | Diseño de la etapa | — |

### 4.2 Modificados

| Archivo | Cambio | SHA-256 (16) |
|---|---|---|
| `src/services/attachmentPolicy.ts` | Fachada: reexporta el módulo compartido (misma API pública) | `506d5cda52cc5e20` |
| `src/services/ticketAttachmentService.ts` | Usa la Edge Function; propaga el mensaje del servidor | `e4ff78c2172d05d6` |
| `src/components/helpdesk/TicketAttachments.tsx` | Muestra el motivo real del rechazo | — |
| `src/components/helpdesk/TicketSidebar.tsx` | Ídem | — |
| `src/components/helpdesk/TicketComments.tsx` | Ídem | — |
| `supabase/functions/_shared/imap-limits.ts` | Delega en el módulo compartido (API conservada) | — |
| `supabase/functions/_shared/imap-mime.ts` | Aplica la política compartida; reporta el motivo por código | — |
| `supabase/functions/create-portal-ticket/index.ts` | Perfil web + ruta canónica | — |
| `supabase/functions/receive-ticket-email/index.ts` | Perfil de correo entrante + ruta canónica | — |
| `supabase/config.toml` | `[functions.upload-ticket-attachment] verify_jwt = true` | — |
| `tests/ticketAttachmentService.test.ts` | Adaptado al nuevo flujo (28 pruebas) | `111b198e9bb42bcc` |

---

## 5. Evidencia de ejecución

### 5.1 Laboratorio PostgreSQL aislado — el bypass, reproducido y cerrado

```
$ bash scripts/test-adjuntos-aislado.sh
==> Contenedor efímero adjuntos-34-1632278 (imagen postgres:16-alpine, sin puertos expuestos)
==> Stub del esquema (storage, auth, helpers del portal)
==> Estado previo de las políticas (demuestra el bypass)
NOTICE:  BYPASS reproducido en el estado previo: staff y cliente escriben libremente en el bucket.
==> Migración real de la ETAPA 3.4
NOTICE:  OK: 0 políticas de escritura directa sobre el bucket; bucket privado; SELECT=1 y DELETE=1
         políticas preservadas; file_path canónico restringido; service_role conserva INSERT
         sobre ticket_attachments.
==> Pruebas de aceptación (PostgreSQL aislado)
NOTICE:  A1/A2/A3 OK: la escritura directa al bucket está rechazada.
NOTICE:  A4 OK: el cliente ajeno no puede escribir.
NOTICE:  A5 OK: anon no puede escribir.
NOTICE:  A6 OK: service_role conserva la escritura (es la vía de la Edge Function).
NOTICE:  A7 OK: la lectura se conserva y sigue aislada por ticket.
NOTICE:  A8/A9 OK: metadatos solo vía service_role.
NOTICE:  A10 OK: file_path restringido a la forma canónica.
NOTICE:  A11 OK: políticas verificadas (escritura=0, lectura=1, borrado=1).
PASA: ETAPA 3.4 — el bypass de escritura directa al bucket está cerrado.
```

`exit = 0`.

**Qué demuestra cada escenario** (PostgreSQL 16.16 real, RLS evaluado por el
motor, con `SET ROLE` y los claims del JWT simulados por GUC):

| Escenario | Resultado |
|---|---|
| **Estado previo** — staff inserta `tickets/<id>/payload.exe` | **PERMITIDO** → bypass |
| **Estado previo** — cliente del ticket inserta `tickets/<id>/../../otro/atajo.exe` | **PERMITIDO** → bypass |
| A1 — staff escribe un `.exe` directamente | RECHAZADO (RLS) |
| A2 — carga directa con MIME falsificado | RECHAZADO (RLS) |
| A3 — carga directa con ruta arbitraria (`../../otro/atajo.exe`) | RECHAZADO (RLS) |
| A3b — cliente del ticket escribe directamente | RECHAZADO (RLS) |
| A4 — cliente de **otro** ticket escribe directamente | RECHAZADO (RLS) |
| A5 — `anon` escribe directamente | RECHAZADO (RLS) |
| A6 — `service_role` escribe (vía de la Edge Function) | PERMITIDO |
| A7 — staff y cliente del ticket **leen** (para firmar las URLs) | PERMITIDO |
| A7c — cliente de otro ticket lee | RECHAZADO |
| A8 — `authenticated` inserta metadatos directamente | RECHAZADO (RLS) |
| A9 — `service_role` registra metadatos | PERMITIDO |
| A10 — `file_path` con forma web / IMAP / Cloudinary | ACEPTADAS |
| A10 — `file_path` con traversal / absoluta / segmento vacío | RECHAZADAS (CHECK) |
| A11 — 0 políticas de escritura; SELECT y DELETE preservadas; bucket privado con `file_size_limit = 20 MB` | VERIFICADO |

El escenario A8 replica la ACL de producción (`authenticated` conserva todos
los privilegios sobre `public`, `anon` no tiene ninguno) para que el rechazo
lo cause la **política**, no un privilegio: es exactamente lo que hay que
demostrar.

### 5.2 Suite Vitest

```
$ npx vitest run
 Test Files  2 failed | 42 passed (44)
      Tests  2 failed | 479 passed (481)
```

- **481 pruebas** (413 previas + 68 nuevas).- **479 pasan**.
- Los **2 fallos son preexistentes y ajenos a esta etapa** (mismos que
  documentó la ETAPA 3.2 en `docs/imap-cierre-t5-web-p08.md` §6.3, que registró
  «411/413 pasan»):
  - `tests/ticketEmailTemplates.test.ts` → «enlaza al detalle del ticket en el
    Portal de Sistemas»: el código espera `https://ejemplo.com/...` y el
    entorno resuelve `https://itsm.komanda.mx/...` (dependencia de
    `VITE_APP_URL`).
  - `tests/transferService.test.ts` → «prioriza ESCALADA sobre CRÍTICA».
  - Ninguno toca los archivos modificados en esta etapa: ambos importan
    `supabase/functions/_shared/ticket-email.ts` y
    `src/services/transferService.ts`, que no se han tocado.

**Desglose de las 68 pruebas nuevas** (todas en verde):

| Suite | Pruebas | Qué cubren |
|---|---|---|
| `tests/attachmentPolicyParity.test.ts` | **31** (nueva) | Paridad de los criterios de seguridad entre web y correo entrante (13 casos), diferencias de perfil (4), el parser IMAP (5), ruta canónica (6) |
| `tests/uploadTicketAttachment.test.ts` | **36** (nueva) | Comportamiento del orquestador (17) + contract-locks de los artefactos reales (19) |
| `tests/ticketAttachmentService.test.ts` | **28** (adaptada) | T5 (escenarios 1–8, sin regresión) migrada al nuevo flujo; las 27 pruebas originales suben a 28 con el caso «no envía al servidor ninguna ruta calculada por el cliente» |

### 5.3 Build y lint

```
$ npm run build
✓ built in 3.23s          (PWA: 325 entradas en precache)

$ npm run lint
1 error (src/repositories/ProfileRepository.ts:138 — eslint(no-useless-catch))
```

- El build **pasa**: el frontend importa el módulo compartido desde
  `supabase/functions/_shared/` y Vite/Rolldown lo empaqueta sin problemas.
- El lint tiene **1 error, preexistente** (`src/repositories/ProfileRepository.ts`,
  archivo no tocado por esta etapa). Verificado por línea base: con el árbol
  limpio (`git stash --include-untracked`), el lint reporta el **mismo** error.
  Ningún archivo de esta etapa introduce errores ni advertencias nuevas.

### 5.4 Typecheck

```
$ npx tsc -p tsconfig.app.json --noEmit
127 errores  (ninguno en los archivos de esta etapa)
```

Los 127 errores son preexistentes y están en componentes ajenos
(`acuerdos`, `meetings`, `transfers`, `settings`, `stories`); el filtro por los
archivos de esta etapa (`attachmentPolicy`, `ticketAttachmentService`,
`supabase/functions/**`) no devuelve ninguno. El propio repositorio lo tiene
documentado: `lint.options.typeCheck=false` en `vite.config.ts`.

---

## 6. Orden de despliegue (obligatorio)

La migración cierra la escritura directa; si se aplica **antes** de desplegar
la Edge Function, los adjuntos dejan de subir. Orden:

1. **Desplegar** la Edge Function `upload-ticket-attachment`:
   ```bash
   supabase functions deploy upload-ticket-attachment --project-ref rpcivoqkuwwkyfmqprcz
   ```
   y empujar la configuración (`verify_jwt = true`):
   ```bash
   supabase config push --project-ref rpcivoqkuwwkyfmqprcz
   ```
2. **Desplegar el frontend** (el nuevo servicio invoca la función).
3. **Aplicar la migración**:
   ```bash
   supabase db push --include-all --project-ref rpcivoqkuwwkyfmqprcz
   ```
   Verificación previa obligatoria:
   ```bash
   supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz
   ```
4. **Verificar** en el proyecto remoto (consultas de solo lectura):
   ```sql
   -- 0 políticas de escritura sobre el bucket
   SELECT p.policyname, p.cmd, p.roles::text
   FROM pg_policies p
   WHERE p.schemaname='storage' AND p.tablename='objects'
     AND (p.qual LIKE '%ticket-attachments%' OR p.with_check LIKE '%ticket-attachments%');

   -- bucket privado y con tope de 20 MB
   SELECT public, file_size_limit FROM storage.buckets WHERE id='ticket-attachments';

   -- restricción activa
   SELECT conname FROM pg_constraint
   WHERE conname='chk_ticket_attachments_file_path'
     AND conrelid='public.ticket_attachments'::regclass;
   ```
   Lo esperado: **0** filas de escritura, `public = false`,
   `file_size_limit = 20971520` y la restricción presente.
5. **Pruebas manuales** (ver §7).

---

## 7. Escenarios de aceptación en producción (a ejecutar tras el despliegue)

| # | Escenario | Resultado esperado |
|---|---|---|
| 1 | Subir un PDF desde el detalle del ticket | 200; aparece en «Archivos Adjuntos»; se descarga |
| 2 | Subir un PDF desde un comentario | 200; el comentario se publica con el adjunto |
| 3 | `POST /storage/v1/object/ticket-attachments/tickets/<id>/payload.exe` con la sesión de un staff | **Rechazado** por la API de Storage |
| 4 | `POST /storage/v1/object/ticket-attachments/tickets/<id>/informe.pdf` con `content-type: application/pdf` | **Rechazado** |
| 5 | `POST /storage/v1/object/ticket-attachments/../../otro/x.pdf` con la sesión | **Rechazado** |
| 6 | Subir un `.exe` por la UI | Toast «Extensión de archivo no permitida»; no se sube nada |
| 7 | Subir un `.exe` renombrado a `.pdf` | Toast «El contenido del archivo no corresponde con su tipo declarado» |
| 8 | Cliente del portal intentando subir a un ticket ajeno | 403 «No autorizado para este ticket» |
| 9 | Petición sin sesión | 401 |
| 10 | Correo entrante con un `.exe` | El adjunto se descarta (log «Adjunto bloqueado por política»); el ticket **sí** se crea |
| 11 | Correo entrante con un PDF válido | Adjunto almacenado y registrado |
| 12 | Alta desde el Portal de Soporte con un `.exe` | 400; no se crea el ticket |

---

## 8. Riesgos residuales y pendientes

| # | Riesgo | Estado |
|---|---|---|
| R-1 | Techo efectivo del cuerpo de la Edge Function (20 MB de la plataforma + sobre multipart): un archivo justo en el límite de 20 MB puede ser rechazado por la plataforma | **Documentado**. El límite de política sigue siendo 20 MB (paridad con T5). Si en producción molesta, la decisión es bajar el límite del perfil web, no reintroducir la subida directa |
| R-2 | `migrate-ticket-images` (backfill puntual, fuera del flujo normal) escribe en una ruta que no empieza por `tickets/`, **no registra** fila en `ticket_attachments` y no está declarado en `config.toml`: deja huérfanos | **Fuera de alcance**. Recomendación: retirarlo en favor de `migrate-ticket-html-to-cloudinary`, que sí registra los metadatos |
| R-3 | La política de `DELETE` en `storage.objects` exige `role = 'admin'` **sin `owner`** (el `DO` block de `20261029000006` solo procesa `schemaname='public'`), mientras `is_admin()` sí incluye `owner` | **Observación heredada**, ajena al bypass. Corregirlo *afloja* una política de borrado: no se toca en esta etapa |
| R-4 | `ticketCrudService.deleteTicket` borra las filas de `ticket_attachments` pero **no los objetos** de Storage: huérfanos al borrar un ticket | **Preexistente**, ajeno al bypass. La nueva ruta de carga no lo empeora (y ahora garantiza que no haya filas sin objeto) |
| R-5 | La regla estricta de PDF y la firma de office legado **endurecen** la ruta web respecto a T5 | **Aceptado y documentado**. Los PDF legítimos empiezan con `%PDF-` en el offset 0; los `.doc`/`.xls` legítimos son OLE2 u OOXML |
| R-6 | El webhook de correo ahora **descarta** adjuntos > 10 MB o con MIME fuera de la lista (antes los guardaba sin control) | **Aceptado**: el correo **sigue generando ticket**; solo se omite el adjunto, con aviso en el log |
| R-7 | `src/types/database.ts` sigue desactualizado (no incluye `storage_backend` ni `external_url` en `ticket_attachments`), por eso el servicio usa `.from("ticket_attachments" as any)` | **Preexistente**, no bloquea nada |
| R-8 | La suite `tests/ticketAttachmentService.test.ts` ya no puede observar la ruta de Storage desde el cliente (la construye el servidor) | Sustituido por aserciones sobre el `FormData` enviado y sobre el contrato de la función |

---

## 9. Trazabilidad

| Documento | Contenido |
|---|---|
| `docs/imap-diseno-bypass-adjuntos-p08.md` | Diseño de la etapa (Fase A): diagnóstico, 12 decisiones, arquitectura, contrato, riesgos y plan de pruebas |
| `docs/imap-cierre-bypass-adjuntos-p08.md` | Este documento (Fases B y C): cierre con evidencia |
| `docs/imap-cierre-t5-web-p08.md` | ETAPA 3.2: cierre de T5 (validación de cliente). Este documento **no lo sustituye**: T5 pasa a ser defensa en profundidad y el control de seguridad es el server-side |
| `docs/imap-ejecucion-controlada-p08.md` | Registro de etapas; se añade la entrada de la ETAPA 3.4 |

### 9.1 Relación con T5

T5 (ETAPA 3.2) corrigió el bypass *dentro de la validación del cliente*: la
ruta web aceptaba un `.exe` con MIME `application/pdf`. Esta etapa corrige el
bypass *de la validación del cliente*: la validación no era una barrera porque
el cliente la controlaba.

| | T5 (ETAPA 3.2) | ETAPA 3.4 |
|---|---|---|
| Qué se valida | MIME, tamaño, extensión, coherencia y firma | Lo mismo, **en el servidor** |
| Dónde | Navegador (controlable por el usuario) | **Servidor** (no controlable) |
| Rol | Barrera principal | **Defensa en profundidad** |
| ¿Cierra el bypass? | No (el cliente puede omitir la validación) | **Sí** |

Los dos son necesarios: la validación de cliente da feedback inmediato y
económico; la de servidor es la que impide el bypass.
