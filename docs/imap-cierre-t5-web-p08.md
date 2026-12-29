# Cierre de validación T5 — adjuntos web (P0.8 ETAPA 3.2)

**Etapa**: P0.8 ETAPA 3.2 — cierre instrumentado de T5 (límite y política de adjuntos en la ruta web).
**Fecha de ejecución**: 2026-12-28.
**Ámbito**: repositorio local `itsm-gestion-servicios-ti` (worktree `t3-ebf63ba5-669b82241fa51bd3`), rama `main`.
**Entorno**: Node v26.13.0 · Vitest 5.0.5 (`vite-plus/test`) · sin conexión a Supabase, Storage, Cloudinary ni Resend.

---

## 1. Objetivo y alcance

### 1.1 Objetivo

Completar la validación instrumentada de `src/services/ticketAttachmentService.ts` (en adelante **T5**), resolver el riesgo de aceptación de archivos ejecutables mediante MIME falsificado y documentar los resultados con evidencia de ejecución real.

T5 estaba declarada **BLOCKED** en la ETAPA 3.1 (`docs/imap-ejecucion-controlada-p08.md` §10.3) por dos motivos: (a) el límite web vive en el cliente y no era ejecutable en el laboratorio IMAP; (b) los escenarios estaban preparados solo por inspección de código, sin suite instrumentada. Esta etapa ejecuta la suite con mocks de Supabase y cierra ambos motivos **a nivel de código**.

### 1.2 Alcance autorizado y su cumplimiento

| Alcance autorizado | Cumplimiento |
|---|---|
| Revisar `ticketAttachmentService.ts` | Sí — revisión completa del archivo (190 líneas, 6 métodos) |
| Crear y ejecutar pruebas unitarias con Vitest | Sí — `tests/ticketAttachmentService.test.ts`, 27 pruebas |
| Mocks de Supabase según patrón de `tests/portal.test.ts` | Sí — `vi.mock("@/integrations/supabase/client", ...)` + `vi.hoisted` |
| Verificar tamaño, MIME, extensión y combinaciones | Sí — 27 casos (§5) |
| Corregir la validación de extensiones si las pruebas confirman el bypass | Sí — **bypass confirmado** (15 pruebas fallan contra el código original) y corregido |
| Ejecutar pruebas relacionadas y verificar que no se afecten otros flujos | Sí — suite completa: 411/413 pasan; los 2 fallos son preexistentes y ajenos (§6.3) |

### 1.3 Restricciones y su cumplimiento

| Restricción | Cumplimiento | Evidencia |
|---|---|---|
| No modificar límites de tamaño | **Cumplido** — `ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024` (20,971,520 bytes), idéntico al original | Prueba «expone el límite web de 20 MB sin modificarlo» |
| No modificar producción, Supabase remoto, Storage remoto ni secrets | **Cumplido** — cero llamadas de red en toda la etapa; los mocks interceptan `supabase` y `fetch` | §6.1 |
| No desplegar Edge Functions | **Cumplido** — `supabase/functions/**` sin cambios | `git status` (§6.4) |
| No activar Cron ni polling | **Cumplido** — no se ejecutó `poll-imap-tickets` ni se activó ningún schedule | §6.4 |
| No procesar correos | **Cumplido** — no hubo conexão IMAP ni Resend | §6.4 |
| No realizar commits ni push | **Cumplido** — los cambios quedan en el working tree | `git log -1` sin commits nuevos (§6.4) |
| No cambiar otras funcionalidades fuera del alcance de T5 | **Cumplido** — 1 archivo de servicio modificado + 1 nuevo + 1 suite; 3 documentos actualizados | §2 |

---

## 2. Archivos revisados y modificados

### 2.1 Revisados (sin cambios)

| Archivo | Motivo de revisión |
|---|---|
| `src/services/ticketAttachmentService.ts` (versión original) | Objeto de T5: validación de `addAttachment` y `addAttachmentCloudinary` |
| `src/components/helpdesk/TicketAttachments.tsx` | Único consumidor de `addAttachment`; muestra toast genérico «Error al subir archivos» |
| `src/components/helpdesk/TicketComments.tsx`, `TicketSidebar.tsx` | Consumidores indirectos (`ticketService.addAttachment` es el mismo método por re-export) |
| `src/services/ticketService.ts` | Confirma que `ticketService.addAttachment` **es** `ticketAttachmentService.addAttachment` (una sola ruta de validación) |
| `src/utils/inputValidation.ts` | Contiene `validateFileUpload` (10 MB, sin extensiones) — **código muerto**, no usado por el flujo de tickets |
| `src/utils/fileUpload.ts` | Validación de facturas (10 MB) — fuera del alcance de T5, sin cambios |
| `supabase/functions/_shared/imap-limits.ts` | Política de la ruta IMAP (`IMAP_BLOCKED_EXTENSIONS`, `hasExpectedSignature`) usada como referencia de paridad |
| `tests/portal.test.ts` | Patrón de mocks de Supabase exigido para la suite |
| `tests/imapMime.test.ts` | Patrón de pruebas de la política IMAP (paridad de criterio) |

### 2.2 Modificados / creados

| Archivo | Acción | Hash SHA-256 |
|---|---|---|
| `src/services/attachmentPolicy.ts` | **Nuevo** — módulo de política de adjuntos web (sin dependencias) | `7c9ce22f39f55e8ae60a842024de96f9918522fd1387f5c4e819a18cff504d52` |
| `src/services/ticketAttachmentService.ts` | **Modificado** — delega la validación al módulo de política; añade validación también en `addAttachmentCloudinary` | `2e7e15c66f41fd31cc0d8a5b96b8856db8c0fae00d3986711755f8068fd9c40c` |
| `tests/ticketAttachmentService.test.ts` | **Nuevo** — suite instrumentada de T5 (27 pruebas) | `74ae81274d7f1a7cf61a08ebb5f90624df44906f09d75520223349d36d2f52a8` |
| `docs/imap-cierre-t5-web-p08.md` | **Nuevo** — este documento | — |
| `docs/imap-ejecucion-controlada-p08.md` | **Modificado** — §2, §3, §4, §5, §10.3, §10.5, §10.6 | — |
| `docs/imap-expediente-aprobacion-go-live-p08.md` | **Modificado** — §6, §7, §8, §13 | — |

---

## 3. Hallazgo de la revisión: el bypass era real

La versión original de `addAttachment` aplicaba **dos** controles y ninguno inspeccionaba el nombre del archivo:

```ts
const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED_TYPES = [ /* 14 MIME */ ];
if (!ALLOWED_TYPES.includes(file.type)) throw new Error("Tipo de archivo no permitido");
if (file.size > MAX_BYTES)               throw new Error("El archivo debe ser menor a 20MB");
```

Consecuencias confirmadas **por ejecución** (no por inspección):

1. `virus.exe` con `type: "application/pdf"` → **aceptado** y subido a Storage/Cloudinary.
2. `datos.xyz` con `type: "application/pdf"` → **aceptado** (no existe lista blanca de extensiones).
3. `factura.exe.pdf` / `factura.pdf.exe` → **aceptados** (doble extensión).
4. `README` (sin extensión) con `type: "text/plain"` → **aceptado** (no hay política para el caso sin extensión).
5. `factura.pdf` cuyo contenido es un ejecutable PE (`MZ…`) → **aceptado**: el nombre y el MIME son coherentes entre sí, pero el contenido no.

Los puntos 1–4 son subsanables en cliente. El punto 5 **no** es subsanable solo con nombre y MIME: exige verificar la firma del contenido. Por eso la política final incorpora una cuarta capa de control.

---

## 4. Política final de validación

Implementada en `src/services/attachmentPolicy.ts` (módulo puro, sin dependencias, importado por `ticketAttachmentService`).

### 4.1 Orden de aplicación (fail-closed, el primer incumplimiento corta el flujo)

| # | Control | Regla | Mensaje al usuario | Código interno |
|---|---|---|---|---|
| 1 | **MIME** | El tipo declarado (normalizado: minúsculas, sin parámetros `;`) debe estar en la lista blanca de 14 MIME | `Tipo de archivo no permitido` | `mime_no_permitido` |
| 2 | **Tamaño** | `file.size > 20,971,520` → rechazo. El límite es **inclusivo**: exactamente 20 MB se acepta | `El archivo debe ser menor a 20MB` | `tamano_excedido` |
| 3 | **Extensión** | (a) debe existir; (b) ningún segmento de extensión puede ser ejecutable; (c) la extensión efectiva debe estar en la lista blanca; (d) la extensión debe ser coherente con el MIME | `Extensión de archivo no permitida` · `El archivo debe incluir una extensión válida` · `El tipo de archivo no coincide con su extensión` | `extension_ausente` · `extension_bloqueada` · `extension_no_permitida` · `extension_mime_inconsistente` |
| 4 | **Contenido** | Los formatos con firma conocida (PDF, PNG, JPEG, GIF, WEBP, ZIP/OOXML) deben coincidir con el tipo declarado | `El contenido del archivo no corresponde con su tipo declarado` | `contenido_no_correspondiente` |

Los mensajes de los controles 1 y 2 se conservan **sin cambios** (compatibilidad con las expectativas documentadas en la ETAPA 3.1, T5-3 y T5-4).

### 4.2 Lista blanca de MIME (sin cambios respecto al original)

`image/png`, `image/jpeg`, `image/jpg`, `image/gif`, `image/webp`, `application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `application/vnd.ms-excel`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `text/plain`, `text/csv`, `application/zip`, `application/x-zip-compressed`.

### 4.3 Extensiones bloqueadas (ejecutables y scripts)

`ade, adp, app, application, bat, cmd, com, cpl, dll, exe, hta, jar, js, jse, msi, msp, mst, pif, ps1, scr, sh, sys, vbe, vbs, wsf, wsh`

Lista **alineada con `IMAP_BLOCKED_EXTENSIONS`** de `supabase/functions/_shared/imap-limits.ts` (paridad de política entre rutas web e IMAP). El bloqueo aplica a **cualquier** segmento de extensión del nombre, no solo al último: así `factura.exe.pdf` y `factura.pdf.exe` se rechazan por igual.

### 4.4 Lista blanca de extensiones y coherencia con el MIME

| Extensión | MIME aceptados |
|---|---|
| `pdf` | `application/pdf` |
| `png` | `image/png` |
| `jpg`, `jpeg` | `image/jpeg`, `image/jpg` |
| `gif` | `image/gif` |
| `webp` | `image/webp` |
| `txt` | `text/plain` |
| `csv` | `text/csv`, `text/plain`, `application/vnd.ms-excel` |
| `doc` | `application/msword` |
| `docx` | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` |
| `xls` | `application/vnd.ms-excel` |
| `xlsx` | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` |
| `zip` | `application/zip`, `application/x-zip-compressed` |

La unión de los MIME de esta tabla es **exactamente** la lista blanca de MIME: la extensión no introduce tipos nuevos ni elimina tipos admitidos previamente.

### 4.5 Normalización del nombre (anti-manipulación)

1. Se toma solo el **nombre base** (se descarta cualquier ruta: `/` y `\`).
2. Normalización **NFKC** (convierte, por ejemplo, el punto fullwidth `．` en `.`).
3. Recorte de espacios y puntos finales (`reporte.pdf ` → `reporte.pdf`; `reporte.` → `reporte` → sin extensión → rechazo).
4. Segmentos de extensión = todo lo que sigue al primer `.`, en minúsculas, sin segmentos vacíos (`.exe` → `["exe"]`).
5. Comparación sin sensible a mayúsculas (`factura.PDF` → `pdf`).
6. Los homoglifos Unicode (p. ej. `pеf` con «е» cirílico) **no** coinciden con la lista blanca → rechazo.

### 4.6 Política para casos ambiguos (escenario 7)

| Entrada | Decisión | Fundamento |
|---|---|---|
| `README` (sin extensión) | **Rechazar** (`extension_ausente`) | Sin extensión no hay forma de determinar el tipo; *fail-closed* |
| `reporte.` (punto final) | **Rechazar** (`extension_ausente`) | Extensión vacía tras normalizar |
| `respaldo.tar.gz` | **Rechazar** (`extension_no_permitida`) | La extensión efectiva es `gz`, no contemplada; los archivos comprimidos solo se admiten como `.zip` |
| `evidencia.pdf` con MIME `image/png` | **Rechazar** (`extension_mime_inconsistente`) | Extensión y MIME deben describir el mismo formato |

### 4.7 Reglas de firma de contenido

| MIME | Regla |
|---|---|
| `application/pdf` | La cadena `%PDF-` debe aparecer dentro de los primeros 1024 bytes (ISO 32000 admite preámbulo previo al encabezado) |
| `image/png` | `89 50 4E 47 0D 0A 1A 0A` |
| `image/jpeg`, `image/jpg` | `FF D8 FF` |
| `image/gif` | `GIF8` |
| `image/webp` | `RIFF` (bytes 0–3) y `WEBP` (bytes 8–11) |
| `application/zip`, `application/x-zip-compressed`, `docx`, `xlsx` | `PK 03 04` (contenedor ZIP) |
| `text/plain`, `text/csv`, `application/msword`, `application/vnd.ms-excel` | **Sin regla** (contenido libre) — ver limitaciones §7 |

Solo se leen los primeros 1024 bytes del archivo; no se carga el archivo completo en memoria.

### 4.8 Aplicación en el servicio

- `addAttachment` valida **antes** de cualquier efecto (antes de firmar con Cloudinary, antes de subir a Storage, antes de insertar en `ticket_attachments` y antes de registrar el historial).
- `addAttachmentCloudinary` **vuelve a validar**: es un punto de entrada invocable de forma directa y no debe permitir saltarse la política. El doble control es idempotente y de costo despreciable (≤1 KB leídos).

---

## 5. Casos de prueba y resultados individuales

Suite: `tests/ticketAttachmentService.test.ts` — **27 pruebas, 27 PASS** (§6.1).

### Escenario 1 — Archivo PDF válido menor de 20 MB → **aceptar**

| # | Caso | Entrada | Resultado |
|---|---|---|---|
| 1.1 | PDF válido se acepta y persiste | `evidencia.pdf`, `application/pdf`, contenido `%PDF-1.7…` | ✅ PASS — `upload` invocado 1 vez con ruta `tickets/ticket-1/<ts>-evidencia.pdf`; `log` de historial 1 vez |
| 1.2 | Sin regresión de formatos legítimos | `captura.png/jpg/gif/webp`, `notas.txt`, `datos.csv`, `hoja.xlsx`, `comprimido.zip` | ✅ PASS — los 8 se aceptan con su firma de contenido válida |

### Escenario 2 — Archivo de exactamente 20 MB → **comportamiento verificado y documentado**

| # | Caso | Entrada | Resultado |
|---|---|---|---|
| 2.1 | Exactamente 20 MB | `file.size = 20,971,520`, `application/pdf`, PDF válido | ✅ PASS — **se acepta**. Comportamiento vigente: la comparación es estricta (`size > MAX_BYTES`), por lo que el límite es inclusivo. Se mantiene sin cambios por la restricción «no modificar límites de tamaño» |

> **Nota de consistencia**: el mensaje de error dice «El archivo debe ser menor a 20MB» pero el archivo de exactamente 20 MB se acepta. El texto es preexistente y se conserva para no romper las expectativas documentadas en T5-3 (ETAPA 3.1); la discrepancia queda registrada como pendiente de decisión (§7 y §9, punto 3).

### Escenario 3 — Archivo mayor de 20 MB → **rechazar**

| # | Caso | Entrada | Resultado |
|---|---|---|---|
| 3.1 | 20 MB + 1 byte | `file.size = 20,971,521`, `application/pdf` | ✅ PASS — rechaza con `El archivo debe ser menor a 20MB`; **sin** `upload`, **sin** insercion, **sin** historial |

### Escenario 4 — Ejecutable `.exe` con MIME `application/pdf` → **rechazar**

| # | Caso | Entrada | Resultado |
|---|---|---|---|
| 4.1 | `.exe` declarado como PDF | `virus.exe`, `application/pdf`, bytes `MZ…` | ✅ PASS — rechaza con `Extensión de archivo no permitida`; sin efectos secundarios |
| 4.2 | Otras extensiones ejecutables | `virus.exe/.sh/.bat/.js/.cmd/.msi` con MIME PDF | ✅ PASS — las 6 rechazan con código `extension_bloqueada` |

### Escenario 5 — Extensión permitida con MIME no permitido → **rechazar**

| # | Caso | Entrada | Resultado |
|---|---|---|---|
| 5.1 | MIME fuera de la lista blanca | `reporte.pdf`, `application/x-msdownload` | ✅ PASS — rechaza con `Tipo de archivo no permitido` |
| 5.2 | MIME vacío (tipo no determinable) | `reporte.pdf`, `""` | ✅ PASS — rechaza con `Tipo de archivo no permitido` (código `mime_no_permitido`), fail-closed |

### Escenario 6 — Extensión no permitida con MIME aparentemente permitido → **rechazar**

| # | Caso | Entrada | Resultado |
|---|---|---|---|
| 6.1 | Extensión fuera de la lista blanca | `datos.xyz`, `application/pdf` | ✅ PASS — rechaza con `Extensión de archivo no permitida`; sin efectos secundarios |
| 6.2 | Extensión casi válida | `captura.pngx`, `image/png` | ✅ PASS — rechaza con código `extension_no_permitida` |

### Escenario 7 — Sin extensión o con extensión ambigua → **política explícita y probada**

| # | Caso | Entrada | Resultado |
|---|---|---|---|
| 7.1 | Sin extensión | `README`, `text/plain` | ✅ PASS — rechaza con `El archivo debe incluir una extensión válida` (código `extension_ausente`) |
| 7.2 | Punto final sin extensión efectiva | `reporte.`, `application/pdf` | ✅ PASS — rechaza con `extension_ausente` |
| 7.3 | Extensión compuesta no contemplada | `respaldo.tar.gz`, `application/zip` | ✅ PASS — rechaza con `extension_no_permitida` |
| 7.4 | Extensión y MIME incoherentes | `evidencia.pdf`, `image/png` | ✅ PASS — rechaza con `El tipo de archivo no coincide con su extensión` (código `extension_mime_inconsistente`) |

### Escenario 8 — Nombre manipulado o doble extensión → **no evade la validación**

| # | Caso | Entrada | Resultado |
|---|---|---|---|
| 8.1 | Doble extensión con ejecutable al inicio | `factura.exe.pdf`, `application/pdf` | ✅ PASS — rechaza con `extension_bloqueada` |
| 8.2 | Doble extensión con ejecutable al final | `factura.pdf.exe`, `application/pdf` | ✅ PASS — rechaza con `extension_bloqueada` |
| 8.3 | Ejecutable renombrado a `.pdf` (contenido PE) | `factura.pdf`, `application/pdf`, bytes `MZ…` | ✅ PASS — rechaza con `El contenido del archivo no corresponde con su tipo declarado` (código `contenido_no_correspondiente`) |
| 8.4 | Ruta relativa manipulada | `../../etc/cron.d/virus.exe`, `application/pdf` | ✅ PASS — rechaza con `extension_bloqueada` |
| 8.5 | Homoglifo de extensión | `factura.pеf` («е» cirílico), `application/pdf` | ✅ PASS — rechaza con `extension_no_permitida` |
| 8.6 | Nombres legítimos con ruido | `factura.PDF`, `factura.pdf `, `carpeta/reporte.pdf`, `carpeta\reporte.pdf`, `evidencia-final_2026.pdf` | ✅ PASS — los 5 se aceptan (sin falsos positivos) |
| 8.7 | Saneado de la ruta de Storage | `../../carpeta/reporte.pdf` | ✅ PASS — la ruta resultante tiene 3 segmentos (`tickets/<id>/<ts>-.._.._carpeta_reporte.pdf`); no hay traversal de ruta |

### Complementarios — ruta Cloudinary

| # | Caso | Entrada | Resultado |
|---|---|---|---|
| C.1 | Doble extensión contra `addAttachmentCloudinary` | `factura.exe.pdf` | ✅ PASS — rechaza **antes** de `functions.invoke` y **antes** de `fetch` |
| C.2 | Ejecutable renombrado contra `addAttachmentCloudinary` | `factura.pdf` con bytes `MZ…` | ✅ PASS — rechaza antes de firmar y subir |
| C.3 | Archivo válido contra `addAttachmentCloudinary` | `evidencia.pdf` | ✅ PASS — `invoke` 1 vez, `fetch` 1 vez, `log` 1 vez, fila devuelta |

### Auxiliares — metadatos

| # | Caso | Resultado |
|---|---|---|
| M.1 | `ATTACHMENT_MAX_BYTES === 20 * 1024 * 1024 === 20,971,520` | ✅ PASS (límite intacto) |
| M.2 | Extracción de extensión efectiva (mayúsculas, ruta, sin extensión) | ✅ PASS |
| M.3 | Enumeración de segmentos de extensión (doble extensión, archivo oculto, sin extensión) | ✅ PASS |

---

## 6. Evidencia de ejecución y comandos

### 6.1 Suite de T5 (implementación final)

```bash
$ npx vitest run tests/ticketAttachmentService.test.ts --reporter=verbose
```

```
 ✓ tests/ticketAttachmentService.test.ts > T5 — política de adjuntos web: metadatos > expone el límite web de 20 MB sin modificarlo 2ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — política de adjuntos web: metadatos > extrae la extensión efectiva en minúsculas 1ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — política de adjuntos web: metadatos > enumera todos los segmentos de extensión (doble extensión) 1ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 1: archivo válido menor de 20 MB > acepta un PDF válido y persiste el adjunto 2ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 1: archivo válido menor de 20 MB > acepta imágenes, texto y office legítimos (sin regresión) 2ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 2: archivo de exactamente 20 MB > acepta exactamente 20 MB (límite inclusivo, comportamiento actual) 11ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 3: archivo mayor de 20 MB > rechaza 20 MB + 1 byte antes de subir 12ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 4: ejecutable con MIME falsificado > rechaza un .exe declarado como application/pdf 0ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 4: ejecutable con MIME falsificado > rechaza otras extensiones ejecutables con MIME permitido 2ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 5: extensión permitida con MIME no permitido > rechaza cuando el MIME no está en la lista blanca 0ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 5: extensión permitida con MIME no permitido > rechaza MIME vacío (tipo no determinable) aunque la extensión sea válida 2ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 6: extensión no permitida con MIME aparentemente permitido > rechaza una extensión fuera de la lista blanca con MIME application/pdf 2ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 6: extensión no permitida con MIME aparentemente permitido > rechaza extensión no permitida con MIME de imagen 3ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 7: sin extensión o con extensión ambigua > rechaza archivos sin extensión (política explícita: fail-closed) 0ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 7: sin extensión o con extensión ambigua > rechaza archivos con punto final sin extensión efectiva 0ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 7: sin extensión o con extensión ambigua > rechaza extensiones compuestas no contempladas (tar.gz) 0ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 7: sin extensión o con extensión ambigua > rechaza la extensión si el MIME no corresponde a la extensión 0ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 8: nombre manipulado o doble extensión > rechaza doble extensión con ejecutable antes de la extensión real 0ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 8: nombre manipulado o doble extensión > rechaza doble extensión con ejecutable al final 0ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 8: nombre manipulado o doble extensión > rechaza un ejecutable renombrado a .pdf (firma de contenido incoherente) 0ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 8: nombre manipulado o doble extensión > rechaza nombres con ruta relativa manipulada y extensión ejecutable 0ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 8: nombre manipulado o doble extensión > rechaza homoglifos de extensión (e cirílico en lugar de 'e') 1ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 8: nombre manipulado o doble extensión > acepta nombres legítimos con ruta, mayúsculas y espacios sobrantes 0ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — Escenario 8: nombre manipulado o doble extensión > sanea la ruta de Storage cuando el nombre trae segmentos de ruta 1ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — ruta Cloudinary (punto de entrada addAttachmentCloudinary) > rechaza antes de solicitar la firma a Cloudinary 1ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — ruta Cloudinary (punto de entrada addAttachmentCloudinary) > rechaza un ejecutable renombrado antes de subir a Cloudinary 1ms
 ✓ tests/ticketAttachmentService.test.ts > T5 — ruta Cloudinary (punto de entrada addAttachmentCloudinary) > acepta y sube un archivo válido a Cloudinary 19ms

 Test Files  1 passed (1)
      Tests  27 passed (27)
   Duration  193ms
```

### 6.2 Evidencia de regresión: la suite **detecta** el bypass del código original

Se restauró la versión original de `ticketAttachmentService.ts` (`git checkout -- src/services/ticketAttachmentService.ts`) conservando la suite y el módulo de política, y se ejecutó la misma suite:

```bash
$ git checkout -- src/services/ticketAttachmentService.ts
$ npx vitest run tests/ticketAttachmentService.test.ts
```

```
 ❯ tests/ticketAttachmentService.test.ts (27 tests | 15 failed) 56ms
   × rechaza un .exe declarado como application/pdf
   × rechaza otras extensiones ejecutables con MIME permitido
   × rechaza una extensión fuera de la lista blanca con MIME application/pdf
   × rechaza extensión no permitida con MIME de imagen
   × rechaza archivos sin extensión (política explícita: fail-closed)
   × rechaza archivos con punto final sin extensión efectiva
   × rechaza extensiones compuestas no contempladas (tar.gz)
   × rechaza la extensión si el MIME no corresponde a la extensión
   × rechaza doble extensión con ejecutable antes de la extensión real
   × rechaza doble extensión con ejecutable al final
   × rechaza un ejecutable renombrado a .pdf (firma de contenido incoherente)
   × rechaza nombres con ruta relativa manipulada y extensión ejecutable
   × rechaza homoglifos de extensión (e cirílico en lugar de 'e')
   × rechaza antes de solicitar la firma a Cloudinary
   × rechaza un ejecutable renombrado antes de subir a Cloudinary

AssertionError: promise resolved "{ id: 'att-1', file_name: 'archivo' }" instead of rejecting

 Test Files  1 failed (1)
      Tests  15 failed | 12 passed (27)
```

**Interpretación**: contra el código original, 15 de las 27 pruebas fallan y el motivo es siempre el mismo — *«promise resolved instead of rejecting»*, es decir, el archivo inválido **era aceptado y persistido**. Esto prueba que el bypass existía y que la suite lo detecta. Las 12 pruebas que pasaban con el código original corresponden a los controles que ya existían (tamaño, MIME) y a los casos legítimos, que hoy siguen aceptándose.

Después de la evidencia se restauró la implementación corregida (`git diff` confirma el cambio en el servicio).

### 6.3 Suite completa (verificación de no afectación de otros flujos)

```bash
$ npx vitest run
```

```
 Test Files  2 failed | 40 passed (42)
      Tests  2 failed | 411 passed (413)
   Duration  3.41s
```

Los 2 fallos son **preexistentes y ajenos a T5**:

| Test | Motivo | Verificación de preexistencia |
|---|---|---|
| `tests/ticketEmailTemplates.test.ts` → «enlaza al detalle del ticket en el Portal de Sistemas» | El código espera `https://ejemplo.com/...` y el entorno resuelve `https://itsm.komanda.mx/...` (dependencia de `VITE_APP_URL`) | Se reproduce idéntico **sin** los cambios de T5 (`git stash push -- src/services/ticketAttachmentService.ts`) → 2 fallos en 21 pruebas |
| `tests/transferService.test.ts` → «prioriza ESCALADA sobre CRÍTICA» | `items[0]` indefinido en el mock de `transferService` (lógica de ordenamiento de transferencias) | Ídem comprobación anterior |

Comando de comprobación de preexistencia:

```bash
$ git stash push -- src/services/ticketAttachmentService.ts
$ npx vitest run tests/ticketEmailTemplates.test.ts tests/transferService.test.ts
 Test Files  2 failed (2)
      Tests  2 failed | 19 passed (21)
$ git stash pop
```

### 6.4 Otras verificaciones

```bash
$ npx tsc -p tsconfig.app.json --noEmit          # typecheck manual (el linter no chequea tipos)
total errores: 127
--- errores en archivos de T5 ---
NINGUNO

$ npx oxlint src/services/attachmentPolicy.ts src/services/ticketAttachmentService.ts tests/ticketAttachmentService.test.ts
(no output, exit code 0)

$ npm run build
✓ built in 3.60s
PWA v1.2.0 … precache 325 entries (6247.64 KiB) / files generated dist/push-sw.js

$ git status --short
 M src/services/ticketAttachmentService.ts
?? src/services/attachmentPolicy.ts
?? tests/ticketAttachmentService.test.ts
?? docs/imap-cierre-t5-web-p08.md
 M docs/imap-ejecucion-controlada-p08.md
 M docs/imap-expediente-aprobacion-go-live-p08.md
```

Los 127 errores de typecheck son preexistentes del repositorio (`src/components/acuerdos/*`, `src/components/meetings/*`, `src/components/helpdesk/settings/b2b/*`, etc.) y **ninguno** corresponde a los archivos de T5.

No se ejecutó ningún comando contra Supabase, Storage, Cloudinary, Resend ni IMAP. No hubo commits ni push.

---

## 7. Riesgos residuales y limitaciones

| # | Riesgo / limitación | Impacto | Mitigación aplicada / estado |
|---|---|---|---|
| R1 | **La validación es del lado del cliente**: un cliente modificado puede llamar a `supabase.storage.from("ticket-attachments").upload(...)` directamente y saltarse la política | Un usuario con sesión válida podría escribir un `.exe` en el bucket | **Abierto**. Requiere políticas de Storage y validación en backend (Edge Function). No se corrigió por restricción de alcance |
| R2 | **Sin firma para los formatos office legados** (`application/msword`, `application/vnd.ms-excel`): un `.xls` que en realidad sea un CSV/HTML o un `.doc` RTF se acepta | Renombrado a `.xls`/`.doc` no se detecta por contenido | **Abierto y declarado**. Se evita el falso positivo de rechazar `.xls` que son CSV (caso legítimo frecuente). Alternativa: aplicar firma OLE2 (`D0 CF 11 E0`) o RTF en una etapa posterior |
| R3 | **No hay verificación end-to-end con interfaz real**: la suite usa mocks; no se probó el selector de archivos en navegador ni una subida real a Storage/Cloudinary | Podrían existir diferencias de `File.type` entre navegadores y el harness (p. ej. `.csv` como `text/plain`, `.zip` como `application/x-zip-compressed`) | **Abierto**: requiere ambiente de pruebas con sesión. La política ya acepta `text/csv`, `text/plain` y `application/vnd.ms-excel` para `.csv`, y ambos MIME de ZIP para `.zip` |
| R4 | **La política de extensiones web y la de IMAP son copias gemelas, no un módulo compartido** | Divergencia futura entre `src/services/attachmentPolicy.ts` y `supabase/functions/_shared/imap-limits.ts` (Deno no puede importar de `src/` en el bundle de Edge) | **Abierto**: paridad verificada hoy por inspección comparada; conviene una prueba de paridad que compare ambas listas |
| R5 | **Límite 20 MB (web) vs 10 MB (IMAP)**: doble política vigente | Un archivo de 15 MB se acepta por web y se rechaza por IMAP | **Abierto (preexistente)**: no se modificó por la restricción «no modificar límites de tamaño». Requiere decisión de política unificada |
| R6 | **Mensaje «El archivo debe ser menor a 20MB» es impreciso**: exactamente 20 MB se acepta | Confusión del usuario final | **Abierto**: se conservó el texto por trazabilidad con T5-3/T5-4 de la ETAPA 3.1. Puede ajustarse en una etapa posterior |
| R7 | **La UI no distingue el motivo del rechazo**: `TicketAttachments.tsx` muestra siempre el toast «Error al subir archivos» | El usuario no sabe si falló por tamaño, MIME o extensión | **Abierto**: el motivo viaja en `error.message` (ya disponible para el toast). Mejora de UX fuera del alcance de T5 |
| R8 | **`validateFileUpload` en `src/utils/inputValidation.ts` (10 MB, sin control de extensión) es código muerto** | Si alguien lo reutiliza, reintroduce la brecha | **Abierto**: no se modificó por alcance. Recomendación: eliminarlo o alinearlo con la política (§9) |
| R9 | **Sin cobertura de la ruta Cloudinary activada por variables de entorno** (`VITE_CLOUDINARY_ENABLED`): en Vitest, `import.meta.env` se resuelve en tiempo de transformación y no es stubbable | La prueba del punto de entrada Cloudinary cubre el método, pero no la bifurcación de `addAttachment` | **Mitigado**: `addAttachment` valida antes de bifurcar, de modo que ninguna ruta puede saltarse la política |
| R10 | **Verificación de antivirus no existe** en ninguna capa | Un archivo no ejecutable pero malicioso (PDF con exploit, macro de Office) se acepta | **Abierto**: fuera del alcance de T5; requiere antivirus del lado del servidor o del bucket |

---

## 8. Dictamen

### **PASS CON PENDIENTES**

**Qué queda cerrado con evidencia de ejecución:**

- Los 8 escenarios obligatorios se ejecutaron con pruebas instrumentadas reales (no por inspección): **27/27 PASS**.
- El bypass de extensión/MIME falsificado **queda corregido** y la corrección está **probada en las dos direcciones**: 27/27 con el código corregido, 15/27 en fallo contra el código original.
- El límite de tamaño (20 MB, inclusivo) se mantiene **sin cambios**, verificado por prueba.
- No hay afectación de otros flujos: 411/413 pruebas de la suite completa pasan; los 2 fallos son preexistentes y ajenos a T5.
- Typecheck sin errores en los archivos de T5; `oxlint` sin hallazgos; `npm run build` correcto.

**Qué queda pendiente (no bloquea el cierre de T5, pero condiciona el go-live):**

1. Validación equivalente **en el servidor** (R1): la política del cliente no es un control de seguridad en la frontera.
2. Verificación end-to-end con interfaz real y sesión (R3).
3. Paridad mantenida entre la política web y la IMAP, con prueba de paridad (R4).
4. Decisión de política unificada de tamaño 10 MB vs 20 MB (R5) y precisión del mensaje (R6).
5. Firma de contenido para los formatos office legados (R2) y antivirus (R10).

> **Nota de alcance**: el dictamen se refiere **exclusivamente a T5 (ruta web de adjuntos)**. No modifica el dictamen de F5-13 (ruta IMAP) ni habilita por sí mismo el go-live IMAP, que sigue sujeto a los bloqueantes de la ETAPA 3.1 (`RESEND_WEBHOOK_SECRET` en producción, decisión Cloudinary/Storage, validación remota del Anexo A).

---

## 9. Recomendaciones y próximos pasos

| # | Recomendación | Responsable sugerido | Prioridad |
|---|---|---|---|
| 1 | **Validar en el servidor**: mover la política a una Edge Function (`storeAttachments`) y/o endurecer las políticas del bucket `ticket-attachments` para que rechacen MIME/extensiones no permitidas | Backend | Alta (R1) |
| 2 | **Prueba de paridad** entre `src/services/attachmentPolicy.ts` y `supabase/functions/_shared/imap-limits.ts` (lista de extensiones bloqueadas y reglas de firma), para detectar divergencias | QA | Alta (R4) |
| 3 | **Prueba end-to-end en ambiente de pruebas** con sesión real: subir un PDF de 1 MB, uno de 20 MB, uno de 20 MB + 1 byte y un `.exe` renombrado, en los navegadores objetivo | QA / Operador | Alta (R3) |
| 4 | **Decidir la política unificada de tamaño** (10 MB, recomendado por paridad con IMAP, o 20 MB documentando la diferencia) y alinear `IMAP_LIMITS.maxAttachmentBytes` o `ATTACHMENT_MAX_BYTES` | Arquitectura / Negocio | Media (R5) |
| 5 | **Ajustar el texto del mensaje** de tamaño para reflejar el límite inclusivo (p. ej. «El archivo no debe superar 20MB») cuando se cierre la decisión del punto 4 | Backend | Media (R6) |
| 6 | **Eliminar o alinear `validateFileUpload`** de `src/utils/inputValidation.ts` (código muerto con política de 10 MB y sin control de extensión) | Backend | Media (R8) |
| 7 | **Mostrar el motivo del rechazo** en el toast de `TicketAttachments.tsx` (`error.message`), para que el usuario final sepa si el fallo fue por tamaño, MIME o extensión | Frontend | Baja (R7) |
| 8 | **Evaluar firma OLE2/RTF** para `.doc`/`.xls` y antivirus a nivel de bucket | Seguridad / Backend | Media (R2, R10) |

---

*Documento generado en la P0.8 ETAPA 3.2 del ITSM - Gestión de Servicios de Komanda. No se realizaron commits ni push; no se tocaron Supabase remoto, Storage remoto, secrets, Edge Functions, Cron ni correo.*
