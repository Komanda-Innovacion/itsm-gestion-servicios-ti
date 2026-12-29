# PLAN DE RECUPERACIÓN P0.8 – RECUPERACIÓN CONTROLADA DEL TRABAJO PERDIDO

**Fecha:** 2026-12-28
**Worktree afectado:** `/home/elitetechmx/.t3/worktrees/itsm-gestion-servicios-ti/t3-ebf63ba5-669b82241fa51bd3`
**Documento complementario:** `docs/incidente-recuperacion-worktree-h01.md`

## 1. Objetivo

Recuperar de forma controlada el trabajo perdido identificado en el informe forense P0.8, preservando los 96 archivos untracked, inspeccionando commits inalcanzables y proponiendo una reconciliación manual del módulo de correo de tickets que respete la validación Svix de H-01 ya integrada en `main`.

## 2. Fase 1 — Preservación de los 96 archivos untracked (completada)

| Elemento | Detalle |
|---|---|
| Respaldo | `/tmp/opencode/recuperacion-p08/respaldo-untracked/` (copia con `cp --parents -p`, preserva estructura y binarios) |
| Inventario | `/tmp/opencode/recuperacion-p08/inventory.csv` (ruta, tamaño, SHA-256) |
| Verificación | `/tmp/opencode/recuperacion-p08/inventory-verification/backup.csv` — `diff` sin diferencias contra el inventario original |
| Recuento | 96 archivos, 1,449,761 bytes (~1.38 MiB) totales |
| Origen de la lista | `git ls-files --others --exclude-standard` |

**Verificaciones realizadas:**
- Los 96 archivos existen en el respaldo.
- Ruta, tamaño y SHA-256 coinciden exactamente entre originales y respaldo.
- Los originales no se eliminaron ni movieron.
- No se ejecutó `git add` ni `git commit`.

## 3. Fase 2 — Inspección de commits inalcanzables (completada)

Operaciones de solo lectura (`git cat-file`, `git show`, `git diff`, `git log`). No se crearon ramas ni se restauraron commits.

### 3.1. `6d76eb31bfb1dd6684c847bf7f5126e5254467c8`

- **Mensaje:** `feat: canal de correo de tickets con dominios reales de Komanda`
- **Autor:** Komanda-Innovacion <eavalos@komanda.mx> · **Fecha:** 1797879948 (-0700)
- **Padre:** `65baf78d71588a58e94b01a1913b250ad48fc42e` · **Árbol:** `7a9ed13bf55b3b164c002131025a4d6d38aeb720`
- **Cambios (4 archivos, +27/−11):**

| Archivo | Cambio |
|---|---|
| `.env.example` | `FROM_EMAIL=soporte@komanda.mx`; `REPLY_TO_EMAIL=soporte@inbound.komanda.mx`; `SYSTEM_EMAILS=soporte@komanda.mx,noreply@komanda.mx,no-reply@komanda.mx`; `PUBLIC_SITE_URL`/`APP_URL=https://itsm.komanda.mx` |
| `supabase/functions/_shared/ticket-email.ts` | `DEFAULT_SITE_URL` → `https://itsm.komanda.mx`; `supportEmail()` fallback `soporte@komanda.mx` |
| `supabase/functions/receive-ticket-email/index.ts` | Rewiring de remitente/Reply-To para Resend Inbound (hilo TCK-) |
| `supabase/functions/send-ticket-email/index.ts` | Rewiring de remitente visible |

**Aporte:** dominios reales de Komanda para el canal de correo, con anti-bucle y encuesta vía `publicSiteUrl()`.

### 3.2. `f27ef5b4e5d9b1c1f7005f0e21721db6613cfb35`

- **Mensaje:** `index on usuario: 617b1fd fix: usar el nombre de la organización configurada en los correos de tickets`
- **Autor:** Komanda-Innovacion <eavalos@komanda.mx> · **Fecha:** 1798056414 (-0700)
- **Padre:** `617b1fd6c619172ad593b6a886fda9c557e4c0a0` · **Árbol:** `5d1b5929ac27a6785a45684c5463d76f8475d01c`
- **Cambios (10 archivos, +463/−37):** `scripts/aplicar-pendientes-supabase.sh`, `src/components/helpdesk/settings/b2b/PoliciesManagement.tsx`, `src/integrations/supabase/types.ts`, `src/pages/Settings.tsx`, `src/pages/helpdesk/HelpdeskSettings.tsx`, `src/services/notificationService.ts`, `src/services/servicePolicyService.ts`, `supabase/functions/receive-ticket-email/index.ts`, `supabase/functions/send-ticket-email/index.ts`, `tests/notificationService.test.ts`.

**Aporte:** uso del nombre de la organización configurada en los correos, con ajustes de UI, servicios, funciones de correo y pruebas.

### 3.3. ¿Aportan trabajo no presente en stashes ni untracked?

Sí, parcialmente:
- `6d76eb31` introduce la configuración de dominios reales de Komanda (`.env.example`, `ticket-email.ts`) que no está en `origin/main` ni en los archivos untracked.
- `f27ef5b4` introduce el uso del nombre de organización en correos; `origin/main` ya incluye el commit padre `617b1fd` con el fix equivalente en el historial, pero los ajustes del índice (`f27ef5b4`) no están integrados.
- Ninguno sobrescribe la validación Svix de H-01 (`resend-webhook.ts`).

## 4. Fase 3 — Recuperación del módulo de correo (propuesta)

### 4.1. Estado del módulo en cada fuente

| Archivo | `stash@{0}` | `stash@{2}` | `stash@{0}^1` (base `f4e6137`) | `HEAD` (`017e1e8`) |
|---|---|---|---|---|
| `src/components/settings/TicketEmailSettings.tsx` | ❌ eliminado | ❌ inexistente | ✅ 271 líneas | ✅ 271 líneas (idéntico) |
| `src/hooks/useTicketEmailSettings.ts` | ❌ eliminado | ❌ inexistente | ✅ 58 líneas | ✅ 58 líneas (idéntico) |
| `src/services/ticketEmailSettingsService.ts` | ❌ eliminado | ❌ inexistente | ✅ 126 líneas | ✅ 126 líneas (idéntico) |
| `supabase/functions/_shared/ticket-email-settings.ts` | ❌ eliminado | ❌ inexistente | ✅ 87 líneas | ✅ 87 líneas (idéntico) |
| `supabase/migrations/20261223120000_ticket_email_settings.sql` | ❌ eliminado | ❌ inexistente | ✅ 83 líneas | ✅ 83 líneas (idéntico) |
| `tests/ticketEmailSettings.test.ts` | ❌ eliminado | ❌ inexistente | ✅ 106 líneas | ✅ 106 líneas (idéntico) |
| `supabase/functions/receive-ticket-email/index.ts` | ✅ modificado | ✅ modificado | ✅ | ✅ (diff de 215 líneas vs `stash@{0}`) |
| `supabase/functions/send-ticket-email/index.ts` | ✅ modificado | ✅ modificado | ✅ | ✅ (diff de 95 líneas vs `stash@{0}`) |
| `src/integrations/supabase/types.ts` | ✅ modificado | ✅ modificado | ✅ | ✅ (diff de 47 líneas vs `stash@{0}`) |
| `.env.example` | ✅ modificado | ❌ inexistente | ✅ | ✅ (idéntico a `stash@{0}`) |

### 4.2. Hallazgos clave

1. **Cambios opuestos:** `stash@{0}` elimina el módulo completo de configuración de correos (6 archivos) mientras modifica funciones, tipos, páginas y servicios; `stash@{2}` nunca creó esos archivos.
2. **Versión más completa y coherente:** la base de `stash@{0}` (`f4e6137497fb5e15714c2b9f9f07c1b007c22d1b`) contiene el módulo completo, y es idéntico byte a byte al estado actual de `HEAD`. Hoy no falta ningún archivo del módulo en el worktree.
3. **Riesgo de `stash@{0}`:** aplicarlo completo (`git stash pop`) eliminaría el módulo de correos y regresaría funciones/tipos/páginas a un estado anterior al de `HEAD`, pudiendo afectar la coherencia con H-01.
4. **H-01:** la validación Svix del webhook Resend ya está integrada en `main` (merge `4aed3a8`). Ninguna recuperación debe sobrescribir `supabase/functions/_shared/resend-webhook.ts`.

### 4.3. Propuesta de recuperación por archivo

| # | Archivo | Acción propuesta | Fuente | Riesgo |
|---|---|---|---|---|
| 1 | `src/components/settings/TicketEmailSettings.tsx` | Mantener versión actual | `HEAD` (= `stash@{0}^1`) | Bajo |
| 2 | `src/hooks/useTicketEmailSettings.ts` | Mantener versión actual | `HEAD` (= `stash@{0}^1`) | Bajo |
| 3 | `src/services/ticketEmailSettingsService.ts` | Mantener versión actual | `HEAD` (= `stash@{0}^1`) | Bajo |
| 4 | `supabase/functions/_shared/ticket-email-settings.ts` | Mantener versión actual | `HEAD` (= `stash@{0}^1`) | Bajo |
| 5 | `supabase/migrations/20261223120000_ticket_email_settings.sql` | Mantener versión actual; **no aplicar** | `HEAD` (= `stash@{0}^1`) | Bajo |
| 6 | `tests/ticketEmailSettings.test.ts` | Mantener versión actual | `HEAD` (= `stash@{0}^1`) | Bajo |
| 7 | `supabase/functions/receive-ticket-email/index.ts` | Revisión funcional manual y fusión selectiva | `HEAD` + `6d76eb31` + `f27ef5b4` | Medio (H-01) |
| 8 | `supabase/functions/send-ticket-email/index.ts` | Revisión funcional manual y fusión selectiva | `HEAD` + `6d76eb31` + `f27ef5b4` | Medio (H-01) |
| 9 | `src/integrations/supabase/types.ts` | Revisión manual; solo añadir tipos que existan en migración coherente | `HEAD` + stashes | Medio |
| 10 | `.env.example` | Mantener versión actual (ya incluye dominios Komanda) | `HEAD` | Bajo |
| 11 | `src/components/helpdesk/settings/b2b/PoliciesManagement.tsx` | Revisión manual (difiere en ambos stashes) | `HEAD` + stashes | Medio |
| 12 | `src/pages/Settings.tsx`, `src/pages/helpdesk/HelpdeskSettings.tsx` | Revisión manual | `HEAD` + stashes | Medio |
| 13 | `src/services/notificationService.ts`, `src/services/servicePolicyService.ts` | Revisión manual | `HEAD` + stashes | Medio |
| 14 | `scripts/aplicar-pendientes-supabase.sh` | Revisión manual | `HEAD` + stashes | Medio |
| 15 | `supabase/functions/_shared/resend-webhook.ts` | **No tocar** (validación Svix H-01 en main) | `origin/main` | Bloqueado |
| 16 | `scripts/activar-cron-imap.sql` | No habilitar (restricción P0.8) | — | Bloqueado |

### 4.4. Reglas de conciliación

- No aplicar `stash@{0}` ni `stash@{2}` completos de forma automática.
- No eliminar `TicketEmailSettings.tsx` ni ningún archivo del módulo.
- No sobrescribir la validación Svix de H-01 ni `resend-webhook.ts`.
- No perder los cambios posteriores documentados en `stash@{0}` (`.env.example`, scripts, servicios): extraerlos con revisión archivo por archivo.
- Mantener coherencia entre migración (`20261223120000`), tipos (`types.ts`), servicios, funciones edge y frontend.
- Mantener los 4 stashes intactos.

## 5. Fase 4 — Plan de integración (clasificación)

| Clasificación | Elementos | Notas |
|---|---|---|
| **Ya integrados** | `TicketEmailSettings.tsx`, `useTicketEmailSettings.ts`, `ticketEmailSettingsService.ts`, `_shared/ticket-email-settings.ts`, `migrations/20261223120000_ticket_email_settings.sql`, `tests/ticketEmailSettings.test.ts`, `.env.example` | Idénticos entre `HEAD` y `stash@{0}^1`; presentes en el worktree |
| **Deben recuperarse** | Rewiring de remitente/Reply-To de `receive-ticket-email`/`send-ticket-email` de `6d76eb31`; ajustes de `f27ef5b4` (políticas, notificaciones, Settings) | Requieren reconciliación manual con HEAD |
| **Obsoletos** | `scripts/activar-cron-imap.sql` y habilitación de Cron IMAP | Restricción P0.8 |
| **Contradictorios** | `stash@{0}` elimina el módulo de correos; `stash@{2}` no lo tiene | No aplicar ninguno completo |
| **Requieren revisión funcional** | `receive-ticket-email/index.ts`, `send-ticket-email/index.ts`, `types.ts` | Posible conflicto con H-01/Svix |

**Criterio:** no se asume que la versión más reciente por fecha sea la correcta; se prioriza la coherencia migración ↔ tipos ↔ servicios ↔ funciones ↔ frontend y la compatibilidad con H-01.

## 6. Fase 5 — Validación (propuesta, no ejecutada)

| Prueba | Objetivo | Comando / alcance |
|---|---|---|
| Integridad del respaldo | Confirmar SHA-256 | Comparar `/tmp/opencode/recuperacion-p08/inventory.csv` vs `backup.csv` (ya verificada: sin diferencias) |
| Integridad de archivos recuperados | Confirmar que toda copia futura coincida con su hash | `sha256sum` por archivo contra inventario |
| Dependencias del módulo de correo | Importaciones entre servicio/hook/shared/funciones | `npx tsc -p tsconfig.app.json --noEmit` |
| Compatibilidad con H-01 y Svix | No modificar `resend-webhook.ts` ni validación Svix | `git diff origin/main -- supabase/functions/_shared/resend-webhook.ts` debe quedar vacío |
| Consistencia de migraciones y tipos | `20261223120000_ticket_email_settings.sql` ↔ `types.ts` | Lectura cruzada manual; no aplicar migraciones |
| Tests unitarios afectados | `tests/ticketEmailSettings.test.ts`, `tests/notificationService.test.ts` | `npx vitest run tests/ticketEmailSettings.test.ts tests/notificationService.test.ts` |
| Lint | Sin errores nuevos | `npm run lint` |

## 7. Riesgos

| Riesgo | Nivel | Mitigación |
|---|---|---|
| Aplicar `stash@{0}` completo elimina el módulo de correos | Alto | Prohibido aplicar; recuperación solo archivo por archivo |
| Cambios en `receive/send-ticket-email` rompen validación Svix H-01 | Alto | Revisión funcional obligatoria; no tocar `resend-webhook.ts` |
| `types.ts` divergente provoca errores de compilación | Medio | Fusión manual verificada con `tsc --noEmit` |
| Objetos Git inalcanzables eliminados por GC | Bajo | Respaldo externo de los 96 archivos; hashes documentados |
| Conflicto con el segundo worktree | Bajo | Ninguna operación sobre WT2 |

## 8. Restricciones respetadas

- No modificar WT2.
- No eliminar stashes; no `git stash pop/drop`.
- No `git reset` ni `git clean`.
- No commit ni push; no merge.
- No desplegar funciones ni aplicar migraciones.
- No habilitar Cron IMAP; no importar históricos.
- No sobrescribir archivos sin respaldo verificado.
- No modificar archivos ajenos al alcance sin autorización.

## 9. Próximos pasos (pendientes de autorización)

1. Crear branch temporal de trabajo a partir de `HEAD` para la reconciliación manual.
2. Fusionar selectivamente los cambios de `6d76eb31` y `f27ef5b4` en `receive-ticket-email/index.ts`, `send-ticket-email/index.ts` y archivos de soporte, validando compatibilidad con H-01.
3. Ejecutar las pruebas de Fase 5 (typecheck, vitest, lint).
4. Solicitar autorización antes de escribir cualquier archivo recuperado o sobrescribir archivos existentes.

---

## 10. Fase 6 — Análisis y revisión selectiva de cambios funcionales (completada)

**Fecha:** 2026-12-28
**Alcance:** análisis exclusivamente de solo lectura sobre commits inalcanzables, stashes y archivos untracked. **No se aplicaron cambios funcionales, no se ejecutaron migraciones/SQL de escritura, no se desplegaron Edge Functions, no se modificaron stashes y no se tocó el segundo worktree.**
**Nota:** esta fase precisa y corrige la clasificación preliminar de las Fases 2–5. En particular, confirma que `6d76eb31` y `f27ef5b4` no contienen cambios funcionales únicos pendientes en `HEAD`; el hallazgo crítico es que `HEAD` ya depende de un archivo untracked (`attachment-policy.ts`) y de RPC definidas solo en migraciones untracked.

### 10.1. Validaciones de solo lectura ejecutadas

| Validación | Método | Resultado |
|---|---|---|
| Estado del worktree | `git status --short --branch` | Rama `fix/h01-resend-webhook-svix` sincronizada con `origin`; solo archivos untracked; sin cambios en archivos rastreados |
| Ancestría de commits | `git merge-base --is-ancestor` | `f4e6137`, `4aed3a8`, `59afc2b` son ancestros de `HEAD`; `6d76eb3` y `f27ef5b4` **no** son ancestros |
| Contenido de `HEAD` frente a `origin/main` | `git diff --stat origin/main HEAD` | Solo `docs/imap-git-cierre-h01-p08.md`; archivos H-01 (`resend-webhook.ts`, `receive-ticket-email/index.ts`, `tests/resendWebhook.test.ts`) idénticos a `origin/main` |
| Revisión de commits | `git diff --stat 6d76eb3 HEAD`, `git diff --stat f27ef5b4 HEAD`, `git diff` por archivo | `6d76eb3` y `f27ef5b4` ya están integrados o superados por `HEAD`; sin cambios únicos pendientes |
| Revisión de stashes | `git diff <base> stash@{n}`, `git ls-tree stash@{n}^3`, comparación de hashes de blobs | `stash@{0}` es regresivo (14 borrados, 26 modificaciones, 0 altas); `stash@{1}`/`stash@{3}` fuera de alcance; `stash@{2}` duplicado de `HEAD`/f27 sin contenido único |
| Integridad del respaldo | SHA-256 de `/tmp/opencode/recuperacion-p08/inventory.csv` contra originales y respaldo | 96/96 entradas del inventario coinciden en el respaldo; en originales solo difiere `docs/incidente-recuperacion-worktree-h01.md` por actualizaciones posteriores de este esfuerzo (su versión original está íntegra en el respaldo) |
| Dependencias de código | `git grep` de imports en `HEAD`, búsqueda de RPC/tablas y revisión de migraciones | `HEAD:receive-ticket-email/index.ts` importa `../_shared/attachment-policy.ts` (UNTRACKED) y llama RPC `claim_inbound_message`/`complete_inbound_message` definidas solo en migraciones UNTRACKED |
| Colisión de versiones de migración | Detección de prefijos duplicados en `supabase/migrations` | `20261223120000` duplicado entre `20261223120000_ticket_email_settings.sql` (tracked) y `20261223120000_agregar_nvidia_nim.sql` (untracked) |
| Recuento untracked | `git ls-files --others --exclude-standard` | 97 archivos: 96 del inventario + `docs/plan-recuperacion-p08.md`; respaldo físico contiene 97 (incluye el plan) |

**No ejecutado (pendiente de autorización):** `tsc --noEmit`, `vitest`, `npm run lint`, pruebas Deno/Edge, `supabase db push --dry-run`, migraciones, despliegues y cualquier consulta a Supabase. No se declara PASS de ninguna prueba no ejecutada.

### 10.2. Resultado de la revisión selectiva de commits inalcanzables

| Fuente | Archivos revisados | Ya presente en `HEAD` | Cambios únicos pendientes | Dictamen |
|---|---|---|---|---|
| `6d76eb31` | `.env.example`, `_shared/ticket-email.ts`, `receive-ticket-email/index.ts`, `send-ticket-email/index.ts` | `.env.example` idéntico; `ticket-email.ts` superado (organización dinámica vía `organizacion.ts`); `receive`/`send` conservan remitente Komanda, `reply_to`, anti-bucle `SYSTEM_EMAILS` y encuesta | **Ninguno**; las diferencias `6d76eb31 → HEAD` son funcionalidad posterior ya integrada (H-01 Svix, configuración de correos, adjuntos, B2B, organización) | **Archivo histórico.** No hacer cherry-pick ni recuperar |
| `f27ef5b4` | 10 archivos tracked | 7 idénticos a `HEAD` (`scripts/aplicar-pendientes-supabase.sh`, `PoliciesManagement.tsx`, `types.ts`, `Settings.tsx`, `HelpdeskSettings.tsx`, `servicePolicyService.ts`, `send-ticket-email/index.ts`); `notificationService.ts`, `tests/notificationService.test.ts` y `receive-ticket-email/index.ts` tienen los cambios de f27 **más** correcciones posteriores ya presentes en `HEAD` (correo de asignación sin nombres, cierre como `ticket_closed`, H-01, contexto B2B, claims, política de adjuntos) | **Ninguno**; no se detecta eliminación de comportamiento de f27 | **Archivo histórico.** No recuperar; no aplicar stash equivalente |

### 10.3. Resultado de la revisión por archivo de stashes

| Stash | Base | Contenido propio | Archivos untracked (3.er padre) | Cambios únicos pendientes | Dictamen |
|---|---|---|---|---|---|
| `stash@{0}` (`07e9560`) | `f4e6137` (ancestro de `HEAD`) | 14 borrados + 26 modificaciones, 0 altas: **elimina 14 archivos del módulo de correo/pólizas/tests/H-01** (`TicketEmailSettings.tsx`, hook, servicio, `_shared/ticket-email-settings.ts`, migración `ticket_email_settings`, `resend-webhook.ts`, tests, `policyErrors`, `imap-connectivity-test`, doc precommit) y revierte arreglos posteriores | Solo `.agents/` y artefactos `rust/app/target/`; sin archivos funcionales | **Ninguno**; el cierre directo de correo en `TicketComments.tsx` fue reemplazado en `HEAD` por `ticketService.updateTicket` → `ticketCrudService` → `notifyTicketClosed`; el resto es versión obsoleta | **Regresivo. Prohibido aplicar/pop/drop.** No es fuente de recuperación |
| `stash@{1}` (`29da547`) | `9324784` | 4 archivos: poda de diagnósticos en `e2e/statistics-helpdesk-animation.e2e.ts` + cambios Rust (`select.rs`, `HANDOFF.md`, `MAP.md`) | Solo `.agents/` y `rust/app/target/` | Ninguno funcional de P0.8; limpieza menor de prueba E2E no integrada | **Fuera de alcance.** No recuperar en P0.8 |
| `stash@{2}` (`933e9b9`) | `59afc2b` | 10 archivos tracked (variante temprana de f27; `receive`/`send` con interruptores de configuración de correo) | 9 archivos del módulo de correo/pólizas, **idénticos byte a byte a `HEAD`** | **Ninguno**; todo su contenido ya está en `HEAD` o superado por `HEAD` | **Duplicado/superado. No aplicar** |
| `stash@{3}` (`b7e9acc`) | `33fdba2` | Solo `rust/app/src/components/ui/select.rs` (+268/−15), versión anterior al `select.rs` de `HEAD` | Solo `.agents/` | Ninguno de P0.8 | **Fuera de alcance. No aplicar** |

**Regla común:** los 4 stashes permanecen intactos; no se ejecutó `apply`, `pop`, `drop`, `reset`, `clean`, `checkout`, rebase, merge ni cherry-pick.

### 10.4. Matriz de recuperación por archivo

#### 10.4.1. Archivos rastreados en `HEAD` (módulo de correo, H-01 y archivos relacionados)

| Archivo | Fuente | Estado actual | Cambio identificado | Dependencias | Riesgo | Recomendación |
|---|---|---|---|---|---|---|
| `supabase/functions/_shared/resend-webhook.ts` | `HEAD` / `origin/main` (H-01) | Integrado; idéntico a `origin/main` | Verificación de firma Svix HMAC-SHA-256, headers `svix-id`/`svix-timestamp`/`svix-signature`, ventana 300 s, rechazo de firma inválida y secreto ausente | `receive-ticket-email`, `tests/resendWebhook.test.ts` | Alto si se sobrescribe | **Conservar `HEAD`; prohibido modificar** |
| `tests/resendWebhook.test.ts` | `HEAD` / `origin/main` | Integrado; idéntico a `origin/main` | Pruebas de validación Svix H-01 | `resend-webhook.ts` | Bajo | Conservar |
| `supabase/functions/receive-ticket-email/index.ts` | `HEAD` / `origin/main` | Integrado; idéntico a `origin/main` | Svix + reclamación de mensajes + política de adjuntos + configuración de correos + contexto B2B + nombre de organización; conserva rewiring Komanda de `6d76eb31` | **`_shared/attachment-policy.ts` (UNTRACKED)**, `ticket-email-settings.ts`, `resend-webhook.ts`, `organizacion.ts`, RPC `claim_inbound_message`/`complete_inbound_message` (migraciones UNTRACKED) | **Crítico:** un clon limpio no puede empaquetar/desplegar la función sin `attachment-policy.ts`; sin las RPC la deduplicación falla de forma silenciosa | **No sobrescribir con stashes/commits; preservar H-01.** Recuperar `attachment-policy.ts` y migraciones relacionadas solo con autorización |
| `supabase/functions/send-ticket-email/index.ts` | `HEAD` | Integrado | Remitente, Reply-To, configuración de correos, encuesta; idéntico a f27 | `ticket-email-settings.ts`, `ticket-email.ts` | Bajo | Conservar `HEAD` |
| `supabase/functions/_shared/ticket-email.ts` | `HEAD` | Integrado | Nombre de organización dinámico; supera el placeholder de `6d76eb31` | `organizacion.ts` | Bajo | Conservar `HEAD` |
| `.env.example` | `HEAD` | Integrado; idéntico a `6d76eb31` | Variables Komanda (`FROM_EMAIL`, `REPLY_TO_EMAIL`, `SYSTEM_EMAILS`, `PUBLIC_SITE_URL`, `APP_URL`) | Funciones de correo | Bajo | Conservar |
| `src/integrations/supabase/types.ts` | `HEAD` | Integrado; incluye `ticket_email_settings`; idéntico a f27 | Tipos de configuración de correos | Migración `ticket_email_settings` | Bajo | Conservar |
| `src/components/settings/TicketEmailSettings.tsx`, `src/hooks/useTicketEmailSettings.ts`, `src/services/ticketEmailSettingsService.ts`, `supabase/functions/_shared/ticket-email-settings.ts`, `tests/ticketEmailSettings.test.ts` | `HEAD` (idénticos a `stash@{0}^1` y `stash@{2}^3`) | Integrados y versionados | UI/configuración de envío de correos de tickets | Migración `20261223120000_ticket_email_settings.sql`, `types.ts` | Bajo | Conservar; **no extraer de stashes** |
| `supabase/migrations/20261223120000_ticket_email_settings.sql` | `HEAD` | Versionada, presente en worktree; aplicación en DB no verificada en esta fase | Crea `ticket_email_settings`, RLS y una fila inicial | `types.ts`, servicios, frontend, funciones edge | **Medio:** comparte versión `20261223120000` con migración untracked de NVIDIA | Conservar; **no aplicar** hasta resolver colisión de versión y contar con autorización |
| `src/services/notificationService.ts`, `tests/notificationService.test.ts` | `HEAD` | Integrados; contienen cambios de f27 + correcciones posteriores | Correo de asignación aunque falten nombres; cierre como `ticket_closed` | `send-ticket-email` | Bajo | Conservar `HEAD` |
| `PoliciesManagement.tsx`, `policyErrors.ts/.test.ts`, `servicePolicyService.ts/.test.ts`, `Settings.tsx`, `HelpdeskSettings.tsx`, `scripts/aplicar-pendientes-supabase.sh` | `HEAD` | Integrados; f27 idéntico a `HEAD`; `stash@{0}` es versión obsoleta | UI de pólizas/correos, validación de errores y verificación de tabla `ticket_email_settings` en script | Módulo de correos/pólizas | Bajo | Conservar `HEAD`; no recuperar desde stashes |
| `TicketComments.tsx`, `ticketCrudService.ts`, `ticketCommentService.ts`, `ticketMassService.ts`, `phoneAttentionService.ts`, `send-monthly-report/index.ts`, `send-weekly-summary/index.ts` | `HEAD` | Versión más reciente que `stash@{0}` | Cierre de ticket y notificaciones movidos al servicio (`notifyTicketClosed`), correos de asignación/cierre en todos los flujos | `notificationService.ts` | Bajo | Conservar `HEAD`; `stash@{0}` no aporta |
| `supabase/config.toml` | `HEAD` | Versionado; incluye `imap-connectivity-test` con `verify_jwt = true`; **sin** entradas para `upload-ticket-attachment` ni `poll-imap-tickets` | Configuración de funciones | Nuevas Edge Functions untracked | Medio al integrar funciones | Añadir entradas explícitas al integrar esas funciones (fuera de esta fase) |
| `rust/app/src/components/ui/select.rs`, docs de versión (`VERSION`, `CHANGELOG.md`, `index.html`, `AppSidebar.tsx`, `AGENTS.md`, `rust/*`) | `HEAD` | Versión más reciente que stashes 0/1/3 | Sin relación con P0.8 | — | Bajo | No recuperar versiones de stashes |

#### 10.4.2. Archivos untracked funcionales (código y pruebas)

| Archivo | Fuente | Estado actual | Cambio identificado | Dependencias | Riesgo | Recomendación |
|---|---|---|---|---|---|---|
| `supabase/functions/_shared/attachment-policy.ts` | Worktree untracked + respaldo | Existe en disco, **no versionado**; sin imports externos | Fuente única de política de adjuntos WEB/INBOUND_MAIL (MIME, tamaño, extensión, firma de contenido) | Importado por `HEAD:receive-ticket-email/index.ts` (línea 13), `attachment-upload.ts`, `imap-limits.ts`, `imap-mime.ts`; reexportado por `src/services/attachmentPolicy.ts` | **Crítico:** sin este archivo `receive-ticket-email` no empaqueta/despliega desde un clon limpio | **Recuperar/versionar con prioridad 0** cuando se autorice; conservar contenido y hash del inventario |
| `supabase/functions/_shared/attachment-upload.ts` | Worktree untracked | No importado por código tracked actual | Subida validada de adjuntos para Edge Function | `attachment-policy.ts`, `cloudinary-upload.ts` | Medio | Integrar junto con la función de carga y pruebas |
| `supabase/functions/upload-ticket-attachment/index.ts` | Worktree untracked | Existe; sin entrada en `config.toml`; el frontend actual **no la invoca** (sigue subiendo directo a Storage) | Edge Function de carga con autorización y validación server-side | `attachment-upload.ts`, `attachment-policy.ts`, `edge-auth.ts`, `cloudinary-upload.ts`; migración `20261228120000` | Alto si se aplica el cierre de escritura directa sin desplegarla y adaptar el frontend | Integrar en fase de adjuntos (código + config + frontend + despliegue + pruebas) |
| `src/services/attachmentPolicy.ts` | Worktree untracked | Fachada de reexportación; no importada por código tracked actual (sí por tests) | Unifica validación web con la política compartida | `attachment-policy.ts` | Bajo/Medio | Integrar con el módulo de adjuntos y sus pruebas |
| `tests/attachmentPolicyParity.test.ts`, `tests/cloudinaryUpload.test.ts`, `tests/ticketAttachmentService.test.ts`, `tests/uploadTicketAttachment.test.ts` | Worktree untracked | No ejecutados | Pruebas de paridad/política/carga/adjuntos | `attachment-policy.ts`, `imap-limits.ts`, `imap-mime.ts`, `attachment-upload.ts`, `cloudinary-upload.ts` | Bajo | Ejecutar tras autorización (no declarar PASS hasta ejecutar) |
| `supabase/functions/_shared/imap-client.ts`, `imap-cutover.ts`, `imap-limits.ts`, `imap-mime.ts`, `inbound-attachment-receipts.ts`, `supabase/functions/poll-imap-tickets/index.ts` | Worktree untracked | Existen; sin entrada en `config.toml`; sin Cron activado | Motor de recepción IMAP, parser MIME, límites, corte autorizado y receipts | `attachment-policy.ts`, `edge-auth.ts`, migraciones `20261224004703`, `20261224005000`, `20261224203004`–`20261224203006` | Alto si se despliega o activa sin autorización; **no habilitar Cron IMAP** | Conservar como código inerte; recuperar/desplegar solo en fase IMAP separada con autorización explícita |
| `tests/imap-cutover-authorization.test.ts`, `tests/imapMime.test.ts`, `tests/imapMimeBoundaryCase.test.ts`, `tests/imapProtocol.integration.test.ts`, `tests/inboundAttachmentReceipts.test.ts` | Worktree untracked | No ejecutados | Pruebas unitarias/integración IMAP | Módulos IMAP untracked | Medio (algunos requieren entorno aislado) | Ejecutar en fase posterior con entorno aislado; nunca contra producción |

#### 10.4.3. Migraciones untracked pendientes (9)

| Archivo | Fuente | Estado actual | Cambio identificado | Dependencias | Riesgo | Recomendación |
|---|---|---|---|---|---|---|
| `supabase/migrations/20261223120000_agregar_nvidia_nim.sql` | Worktree untracked | Pendiente; **fuera del alcance P0.8** | Configuración de proveedor NVIDIA NIM y RPC `obtener_config_proveedores_ia` | No depende del módulo de correo | **Alto si se sube junto:** colisión de versión `20261223120000` con `ticket_email_settings.sql` (tracked) | **Excluir de esta recuperación**; si se requiere, renumerar en cambio separado autorizado |
| `supabase/migrations/20261224000000_helpdesk_service_role_grants.sql` | Worktree untracked | Pendiente | Grants de `service_role` sobre `ticket_comments`, `ticket_history`, `ticket_attachments`, `contacts`, `helpdesk_clients` | Requerido por operaciones de `service_role` de funciones de correo/adjuntos/IMAP | Medio | Aplicar en bloque DB autorizado antes de desplegar funciones que escriben con `service_role` |
| `supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql` | Worktree untracked | Pendiente | Repara deriva de esquema: `storage_backend`/`external_url` en `ticket_attachments` e `invoice_files`, restricciones/índices y RPC `insert_invoice_file_metadata` | Código actual de `ticketAttachmentService` inserta `storage_backend`/`external_url`; Cloudinary | Medio/Alto (incluye reemplazo de RPC `SECURITY DEFINER`) | Revisión funcional y `dry-run` antes de aplicar; no aplicar en esta fase |
| `supabase/migrations/20261224004703_imap_recepcion_persistencia.sql` | Worktree untracked | Pendiente; **no crea Cron ni importa mensajes** | Crea tablas IMAP (`imap_sync_cursor`, `imap_processed_messages`, `imap_excluded_message_ids`, `inbound_message_claims`, `imap_run_log`), altera `tickets` y define RPC `claim_inbound_message`, `complete_inbound_message`, `fail_inbound_message`, `process_imap_message`, entre otras | Requerida por `HEAD:receive-ticket-email` (RPC claim/complete); de ella dependen `20261224005000`, `20261224203004`, `20261224203005`, `20261224203006` | Alto (DDL amplio, cambios de funciones) | Incluir en bloque DB autorizado con `dry-run`; necesaria para deduplicación persistente de `receive-ticket-email` |
| `supabase/migrations/20261224005000_inbound_attachment_receipts.sql` | Worktree untracked | Pendiente | Crea `inbound_attachment_receipts`; redefine `complete_inbound_message(text,text,uuid,uuid)` con verificación de receipts y crea `diagnose_inbound_attachment_storage` | **Depende de `20261224004703`** | Medio | Aplicar inmediatamente después de `20261224004703` en el mismo bloque autorizado |
| `supabase/migrations/20261224203004_imap_cutover_authorizations.sql` | Worktree untracked | Pendiente | Tabla de autorizaciones de corte de un solo uso, eventos UIDVALIDITY y RPC de autorización/consumo/recuperación | **Depende de `20261224004703`** | Medio | Fase IMAP separada; no aplicar ahora |
| `supabase/migrations/20261224203005_imap_cutover_p01_correcciones.sql` | Worktree untracked | Pendiente | Correcciones P0.1 de seguridad del corte IMAP (token hash, consumo transaccional, privilegios) | **Depende de `20261224203004` y `20261224004703`** | Medio | Fase IMAP separada, en cadena después de `203004` |
| `supabase/migrations/20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql` | Worktree untracked | Pendiente | P0.4: reintentos idempotentes, destinatarios en metadata, revocación de privilegios de `anon` | **Depende de `20261224004703`, `20261224000000` y `20261209153052`** | Medio | Fase IMAP separada, después de `20261224000000` |
| `supabase/migrations/20261228120000_cerrar_escritura_directa_adjuntos.sql` | Worktree untracked | Pendiente | Cierra políticas de escritura directa de `authenticated`/`anon` en `storage.objects` del bucket `ticket-attachments`; toda carga pasaría por `upload-ticket-attachment` | **Prerrequisito operativo:** desplegar `upload-ticket-attachment` y adaptar el frontend **antes**; hoy `ticketAttachmentService` sube directo | **Alto:** aplicarla sola rompe la carga de adjuntos desde la web | **No aplicar** hasta completar integración y despliegue de la ruta Edge + frontend + pruebas |

**Grafo de dependencias resumido:**
- `20261224000000` es base de permisos para `20261224000000`/funciones y requisito citado por `20261224203006`.
- `20261224004703` → `20261224005000`; `20261224004703` → `20261224203004` → `20261224203005`; `20261224004703` + `20261224000000` + `20261209153052` → `20261224203006`.
- `20261228120000` depende operativamente de desplegar `upload-ticket-attachment` y adaptar el frontend.
- `20261223120000_agregar_nvidia_nim.sql` es independiente y colisiona en versión con la migración tracked de correos.

#### 10.4.4. Pruebas SQL, scripts, laboratorio y documentación untracked

| Archivo / grupo | Fuente | Estado actual | Uso identificado | Riesgo si se ejecuta indebidamente | Recomendación |
|---|---|---|---|---|---|
| `scripts/activar-cron-imap.sql` | Worktree untracked | No ejecutado | Activación deliberada de Cron IMAP | **Prohibido** por restricción P0.8: habilitaría procesamiento programado | **No ejecutar**; mantener inerte hasta autorización go-live explícita |
| `scripts/lab-p02/` (16 archivos: Dockerfile, dovecot, escenarios, gateway, scripts `up/down/apply/validate`, SQL de stubs) | Worktree untracked | No ejecutado | Laboratorio IMAP/Svix aislado en Docker | Puede levantar servicios locales/redes; no usar contra producción | Conservar; solo ejecutar en entorno aislado y con autorización |
| `scripts/test-adjuntos-aislado.sh`, `scripts/test-imap-cutover-isolated.sh` | Worktree untracked | No ejecutados | Orquestación de pruebas aisladas | No ejecutar sin entorno aislado | Conservar; fase de pruebas autorizada |
| `scripts/estado-previo-r4-r5.sql`, `scripts/verificacion-posterior-r4-r5.sql` | Worktree untracked | No ejecutados | Evidencia previa/posterior de solo lectura para R4+R5 | Requieren conexión a DB; no ejecutar en esta fase | Conservar; usar solo en ventana autorizada |
| `scripts/revertir-r4-r5.sql` | Worktree untracked | No ejecutado | Reversión manual destructiva de R4+R5 | **Alto:** reabre vulnerabilidad de RPC y revierte cambios | Conservar únicamente como procedimiento de emergencia; no ejecutar |
| `scripts/auditar-deriva-esquema.sh` | Worktree untracked | No ejecutado | Auditoría de solo lectura de deriva de esquema | Bajo (solo lectura, requiere credenciales) | Conservar; útil en fase previa a migraciones con autorización |
| `tests/sql/adjuntos/00_stub_storage_schema.sql`, `10_politicas_previas.sql`, `20_acceptance.sql`; `tests/sql/imap-cutover/00_stub_app_schema.sql`, `20_acceptance.sql` | Worktree untracked | No ejecutados | Stubs y aceptación en PostgreSQL aislado; **no son para producción** | Alto si se apuntan a base real | Conservar; ejecutar solo en PostgreSQL aislado |
| `docs/*.md` untracked (37 documentos IMAP/P0.8 + 2 documentos de recuperación) | Worktree untracked + respaldo | Presentes; docs de recuperación actualizados en este esfuerzo | Evidencia y diseño de P0.8 | Bajo (documentación) | Conservar; versionar cuando se autorice; no ejecutar procedimientos descritos sin revisión |
| `deno.lock`, `local_versions.txt` | Worktree untracked | Presentes; no verificados contra Deno/DB | Lock de dependencias Deno y listado auxiliar de versiones aplicadas | `local_versions.txt` incluye versiones `20261223*`–`20261224*` y **no** constituye prueba del estado real de producción | Conservar como referencia; verificar con `supabase migration list`/`dry-run` antes de cualquier migración |

**Clasificación cuantitativa de los 97 untracked actuales:** 39 docs (37 preexistentes + 2 de recuperación), 18 en `supabase/` (9 migraciones + 7 módulos `_shared` + 2 Edge Functions), 14 tests (9 TS + 5 SQL), 23 scripts (7 raíz + 16 `lab-p02`), 1 `src/services/attachmentPolicy.ts`, `deno.lock` y `local_versions.txt`.

### 10.5. Orden de integración recomendado (propuesta; NO ejecutado)

| Orden | Acción propuesta | Precondición / compuerta | Resultado esperado |
|---|---|---|---|
| 0 | Autorización explícita del usuario y creación de rama temporal de trabajo | Usuario autoriza salir de Fase 6 | Espacio seguro para cambios, sin tocar stashes ni WT2 |
| 1 | Versionar `supabase/functions/_shared/attachment-policy.ts` (contenido íntegro del respaldo) | Hash coincide con inventario | `HEAD` deja de depender de un archivo untracked; `receive-ticket-email` empaqueta desde clon limpio; H-01 intacto |
| 2 | Ejecutar validaciones estáticas y unitarias autorizadas: `tsc --noEmit`, `vitest` de correo/notificaciones/paridad, `npm run lint` | Cambios de paso 1 aplicados | Evidencia de compilación/pruebas; no avanzar si falla |
| 3 | Resolver la colisión de versión `20261223120000`: conservar `ticket_email_settings.sql` (tracked) y **excluir/renumerar** `agregar_nvidia_nim.sql` en cambio separado | Decisión explícita sobre NVIDIA | Evitar que `supabase db push` omita o rechace migraciones |
| 4 | Bloque DB autorizado de correo/adjuntos: `20261224000000`, `20261224000001`, `20261224004703`, `20261224005000` | `supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz` revisado, respaldo y aprobación explícita | Tablas/RPC/grants listos; `receive-ticket-email` con deduplicación persistente y escritura `service_role` correcta |
| 5 | Verificar/desplegar funciones de correo solo si se requiere y tras revisar secretos (`RESEND_WEBHOOK_SECRET`, etc.) | Bloque DB aplicado y H-01 sin cambios | Webhook Resend con validación Svix operativa y configuración de correos respetada |
| 6 | Fase adjuntos: integrar `attachment-upload.ts`, `upload-ticket-attachment/index.ts`, `src/services/attachmentPolicy.ts`, pruebas, entrada en `config.toml` y cambio del frontend para invocar la Edge Function | Función desplegada y probada en entorno no productivo | Toda carga web pasa por validación server-side |
| 7 | Aplicar `20261228120000_cerrar_escritura_directa_adjuntos.sql` | Paso 6 completado y verificado; sin escritura directa en frontend | Cierre del bypass de Storage sin romper adjuntos |
| 8 | Fase IMAP separada: versionar módulos `imap-*`, `poll-imap-tickets`, migraciones `20261224203004`–`20261224203006` y pruebas | Autorización específica; sin Cron | Código y esquema listos en modo frío, sin procesar correo |
| 9 | Go-live IMAP (solo con autorización explícita): Vault + `activar-cron-imap.sql` + pruebas controladas | Expediente de aprobación y ventana autorizada | Recepción IMAP programada; **fuera del alcance P0.8 actual** |
| 10 | Documentación y laboratorio: versionar docs/tests/scripts aislados revisados | Revisión de contenido | Evidencia reproducible sin ejecutar nada contra producción |

### 10.6. Riesgos y mitigaciones

| Riesgo | Nivel | Evidencia | Mitigación |
|---|---|---|---|
| `HEAD` no es autocontenido: `receive-ticket-email/index.ts` importa `attachment-policy.ts` untracked | **Crítico** | `git grep` en `HEAD` línea 13; archivo ausente de `HEAD` | Versionar `attachment-policy.ts` como paso 1 antes de cualquier despliegue/build |
| `receive-ticket-email` depende de RPC/tablas solo definidas en migraciones untracked | Alto | Llamadas `claim_inbound_message`/`complete_inbound_message` en `HEAD`; definiciones en `20261224004703`/`20261224005000`; errores RPC no propagados | Aplicar bloque DB autorizado; verificar deduplicación con pruebas; no asumir cobertura si faltan RPC |
| Colisión de versión `20261223120000` entre migración tracked de correos y untracked de NVIDIA | Alto | Dos archivos con el mismo prefijo | Excluir NVIDIA de P0.8; renumerar en cambio separado si se requiere |
| Aplicar `20261228120000` (cierre de escritura directa) antes de desplegar `upload-ticket-attachment` y adaptar frontend | Alto | Frontend `ticketAttachmentService` aún usa `supabase.storage.from(...).upload`; función no invocada | Respetar orden 6→7; no aplicar la migración en aislamiento |
| Aplicar/pop de `stash@{0}` elimina 14 archivos del módulo y H-01 | Alto | `git diff --diff-filter=D f4e6137 stash@{0}` = 14 borrados | Prohibido aplicar stashes; recuperación solo archivo por archivo |
| Sobrescribir validación Svix H-01 con versiones de stashes/commits | Alto | `resend-webhook.ts` y `receive-ticket-email/index.ts` idénticos a `origin/main` | Prohibido modificar; verificar `git diff origin/main -- <archivos H-01>` vacío tras cada paso |
| Estado real de producción respecto a migraciones untracked no verificado en esta fase | Medio | `local_versions.txt` es solo referencia local; no se consultó Supabase | Ejecutar `supabase migration list`/`dry-run` con autorización antes de aplicar |
| Scripts de laboratorio o `activar-cron-imap.sql` ejecutados por error | Alto | Archivos presentes en worktree | No ejecutar; mantener documentada la restricción y validar rutas antes de cualquier comando |
| Pérdida de untracked si se ejecuta `git clean`/`reset` | Medio | 97 archivos fuera de Git; respaldo íntegro en `/tmp/opencode/recuperacion-p08/` | No ejecutar comandos destructivos; verificar hashes antes/después de cambios |
| Falta de entradas en `supabase/config.toml` para `upload-ticket-attachment` y `poll-imap-tickets` | Medio | `grep` sin entradas | Añadirlas explícitamente al integrar cada función, revisando `verify_jwt` y autorización interna |

### 10.7. Dictamen de Fase 6

1. **No hay cambios funcionales únicos pendientes de recuperar desde `6d76eb31`, `f27ef5b4` ni desde los stashes `0`, `1`, `2`, `3`.** `HEAD` (`017e1e8`, con `origin/main` en `4aed3a8`) contiene el trabajo de correo/pólizas/notificaciones y las versiones de stashes son anteriores, duplicadas o regresivas.
2. **No se debe aplicar ni eliminar ningún stash.** `stash@{0}` es especialmente peligroso porque borra 14 archivos del módulo de correo, H-01 y pruebas.
3. **La recuperación real pendiente está en archivos untracked**, no en commits/stashes: prioritariamente `supabase/functions/_shared/attachment-policy.ts` (dependencia dura de `HEAD`) y, en segundo lugar, las migraciones/RPC necesarias para `receive-ticket-email` y el módulo de adjuntos/IMAP.
4. **H-01 permanece íntegro:** `resend-webhook.ts`, `receive-ticket-email/index.ts` y `tests/resendWebhook.test.ts` son idénticos a `origin/main`; cualquier integración futura debe preservar la verificación Svix y el rechazo 401 sin secreto/firma inválida.
5. **No se aplicaron cambios funcionales, migraciones ni despliegues en esta fase.** Las únicas escrituras fueron la actualización de `docs/plan-recuperacion-p08.md` y `docs/incidente-recuperacion-worktree-h01.md`.
6. **Queda prohibido continuar sin autorización explícita del usuario.** El siguiente paso autorizable es el orden 0–2 (rama temporal, versionar `attachment-policy.ts` y ejecutar validaciones), no la aplicación de migraciones ni stashes.

### 10.8. Acciones ejecutadas vs. pendientes

**Ejecutadas (solo lectura y documentación):**
- Comandos Git de inspección (`status`, `log`, `diff`, `show`, `ls-tree`, `merge-base`, `grep`, `ls-files`).
- Verificación SHA-256 del respaldo y de los originales contra `/tmp/opencode/recuperacion-p08/inventory.csv`.
- Análisis de dependencias estáticas y de migraciones.
- Actualización de este documento y de `docs/incidente-recuperacion-worktree-h01.md`.

**Pendientes (requieren autorización explícita):**
- Versionar/recuperar archivos untracked (`attachment-policy.ts` primero).
- Resolver colisión de migraciones y aplicar migraciones en Supabase (con `dry-run` previo).
- Desplegar Edge Functions.
- Ejecutar typecheck/vitest/lint/pruebas Deno y pruebas aisladas.
- Cualquier operación sobre stashes, ramas, commits o el segundo worktree.

---

## 11. Fase 7.1 — Recuperación controlada de `attachment-policy.ts` (completada)

**Fecha:** 2026-12-28
**Alcance ejecutado:** preservación/verificación del respaldo, auditoría del archivo, revisión de dependencias y consumidores, ejecución de validaciones locales/estáticas sin producción, incorporación exclusiva al índice de Git mediante `git add` de la ruta autorizada y actualización documental. **No se ejecutó** commit, push, migraciones, SQL, despliegues, secretos, Cron IMAP, conexión al buzón real ni operaciones sobre stashes, WT2, `resend-webhook.ts` o la migración `20261228120000`.

### 11.1. Preservación e integridad

| Elemento | Valor |
|---|---|
| Original | `supabase/functions/_shared/attachment-policy.ts` (17584 bytes, 479 líneas) |
| Respaldo | `/tmp/opencode/recuperacion-p08/respaldo-untracked/supabase/functions/_shared/attachment-policy.ts` (17584 bytes) |
| SHA-256 original | `0bfd4b71531077a8e685ebcddbed98973ba5c91a2219bf7256cccae28aaa1264` |
| SHA-256 respaldo | `0bfd4b71531077a8e685ebcddbed98973ba5c91a2219bf7256cccae28aaa1264` |
| Comparación | `cmp` = **IDÉNTICOS** |
| Blob Git preparado | `13f0932acf14822155c0a6aeeda86817cf434c84` (igual al `hash-object` del archivo en disco) |
| Respaldo | Intacto; no se modificó ni eliminó |
| Segundo worktree | No tocado |

El hash coincide con el registrado para esta fuente en `docs/imap-cierre-bypass-adjuntos-p08.md` (`0bfd4b71531077a8`) y `docs/imap-revision-final-adjuntos-p08.md`.

### 11.2. Auditoría del archivo

- **Dependencias externas:** ninguna. No tiene `import`; es TypeScript puro apoyado en APIs estándar (`TextDecoder`, `Uint8Array`, y tipos `Blob`/`File` en las funciones web). Compatible con Deno y navegador.
- **Constantes/perfiles exportados:** `ATTACHMENT_MAX_BYTES` (20 MB), `INBOUND_MAIL_MAX_BYTES` (10 MB), `ATTACHMENT_ALLOWED_MIME_TYPES` (14 MIME), `INBOUND_MAIL_ALLOWED_MIME_TYPES` (13 MIME, subconjunto estricto), `ATTACHMENT_BLOCKED_EXTENSIONS` (26 extensiones ejecutables/script), `ATTACHMENT_EXTENSION_MIME`, `WEB_ATTACHMENT_POLICY`, `INBOUND_MAIL_ATTACHMENT_POLICY`, `ATTACHMENT_ERROR_MESSAGES`.
- **Tipos exportados:** `AttachmentPolicyProfile`, `AttachmentValidationCode`, `AttachmentValidationResult`, `AttachmentMetadata`.
- **Funciones exportadas:** `normalizeMimeType`, `attachmentExtensionSegments`, `attachmentExtension`, `validateAttachmentMetadata`, `hasExpectedSignature`, `validateAttachmentContent`, `validateAttachmentFile`, `validateAttachmentBytes`, `sanitizeAttachmentName`, `sanitizeStorageSegment`, `buildAttachmentStoragePath`, `isUuid`.
- **Validaciones:** orden MIME en lista blanca del perfil → tamaño (`>` límite, límite inclusivo) → extensión (segmentos NFKC, sin ruta, puntos finales; bloqueo de ejecutables en **todos** los segmentos; extensión obligatoria y lista blanca solo en perfil web; coherencia extensión↔MIME) → firma de contenido (PDF en offset 0, PNG, JPEG, GIF, WEBP, ZIP/OOXML, OLE2 para Office legado; `txt`/`csv` sin firma). Códigos de rechazo estables del contrato T5.
- **Archivos peligrosos:** bloquea por extensión ejecutable en cualquier segmento (doble extensión, extensión oculta), por MIME no permitido, por incoherencia extensión/MIME y por firma de contenido no correspondiente (ejecutable renombrado a `.pdf`). Sanea nombres y construye ruta canónica `tickets/<ticket_id>/<token>-<segmento>`; `sanitizeStorageSegment` elimina separadores, secuencias `..` y puntos iniciales.
- **Errores:** devuelve `{ ok: false, code, message }` con el primer rechazo; no lanza excepciones para rechazos de política. `validateAttachmentContent`/`validateAttachmentFile` son asíncronas por lectura de `Blob`.
- **Duplicación/contradicción:** el módulo es la fuente única; `src/services/attachmentPolicy.ts` reexporta (fachada) y `imap-limits.ts` delega. No se encontró lógica duplicada dentro del archivo. Observaciones de documentación (no bloqueantes, no afectan al archivo):
  - `docs/imap-diseno-bypass-adjuntos-p08.md` nombra el perfil como `IMAP_ATTACHMENT_POLICY`; la implementación usa `INBOUND_MAIL_ATTACHMENT_POLICY`.
  - Esa misma sección menciona "27 extensiones" bloqueadas; el conjunto real tiene 26 entradas (`adp`, `app`, … `wsh`), sin ausencia detectada de las categorías habituales de ejecutables.
  - El comentario de cabecera indica que en correo un adjunto bloqueado implica descartar el correo entero (regla F5-13, aplicada en IMAP); en el webhook `receive-ticket-email` el comportamiento aceptado y documentado (`docs/imap-revision-final-adjuntos-p08.md`) es omitir el adjunto y conservar el ticket.
- **Compatibilidad con la política P0.8:** coincide con los perfiles documentados (WEB 20 MB/14 MIME/extensión obligatoria/lista blanca; INBOUND_MAIL 10 MB/13 MIME/extensión opcional), con las firmas endurecidas (PDF en offset 0, Office legado con firma) y con la suite de paridad.

### 11.3. Dependencias y consumidores

| Consumidor | Estado | Uso de `attachment-policy.ts` |
|---|---|---|
| `supabase/functions/receive-ticket-email/index.ts` | Rastreado (`HEAD`, sin cambios en esta fase) | `buildAttachmentStoragePath`, `INBOUND_MAIL_ATTACHMENT_POLICY`, `validateAttachmentBytes` |
| `supabase/functions/_shared/attachment-upload.ts` | Untracked (no importado por código rastreado) | `buildAttachmentStoragePath`, `isUuid`, `normalizeMimeType`, `validateAttachmentBytes`, `WEB_ATTACHMENT_POLICY`, `type AttachmentValidationCode` |
| `supabase/functions/_shared/imap-limits.ts` | Untracked | Constantes, perfil de correo, `validateAttachmentMetadata`, `sanitizeAttachmentName`, `hasExpectedSignature` |
| `supabase/functions/_shared/imap-mime.ts` | Untracked | `INBOUND_MAIL_ATTACHMENT_POLICY`, `validateAttachmentBytes`, `type AttachmentValidationCode` |
| `supabase/functions/upload-ticket-attachment/index.ts` | Untracked | `sanitizeStorageSegment` (vía `attachment-policy.ts`) |
| `src/services/attachmentPolicy.ts` | Untracked | Fachada que reexporta 18 símbolos y 4 tipos (no reexporta `isUuid`; no requerido por el código rastreado) |
| `tests/attachmentPolicyParity.test.ts` | Untracked | Pruebas de paridad web↔correo, firmas y ruta canónica |

Todas las importaciones resuelven a la ruta existente y los nombres importados existen en el módulo.

### 11.4. Compatibilidad con `receive-ticket-email`

- La importación en la línea 13 resuelve a `../_shared/attachment-policy.ts`; los tres símbolos importados están exportados con firmas compatibles (`validateAttachmentBytes(name, contentType, bytes, profile)` recibe `Uint8Array` del `atob`, `INBOUND_MAIL_ATTACHMENT_POLICY` y `buildAttachmentStoragePath(ticketId, uuid, fileName)`).
- El rechazo de política se maneja con `veredicto.ok` falso → registro `console.warn` y `continue` (se omite el adjunto, sin subir a Cloudinary ni a Storage ni insertar metadatos).
- No hay escrituras de adjuntos antes de la validación: la verificación ocurre tras crear el ticket y antes de `uploadToCloudinary`/`supabase.storage.upload`/`ticket_attachments.insert`.
- La validación Svix H-01 permanece intacta: `resend-webhook.ts` y `receive-ticket-email/index.ts` conservan su hash de `HEAD` (`resend-webhook.ts` sin diff contra `HEAD`/`origin/main`); la validación de firma y el rechazo 401 sin secreto/firma inválida siguen antes del parseo y del procesamiento de adjuntos.
- Recibos de adjuntos (`inbound-attachment-receipts.ts`): sin cambios; no se tocó ni se desplegó nada.

### 11.5. Pruebas y validaciones ejecutadas

| Validación | Comando / alcance | Resultado real |
|---|---|---|
| SHA-256 + `cmp` original vs respaldo | `sha256sum`, `stat`, `cmp` | **PASS** — hashes idénticos, 17584 bytes |
| Typecheck del archivo aislado (estricto) | `npx tsc --noEmit --target ES2022 --lib ES2022,DOM --module ESNext --moduleResolution bundler --strict supabase/functions/_shared/attachment-policy.ts` | **PASS** (exit 0) |
| Typecheck app | `npx tsc -p tsconfig.app.json --noEmit` | **FAIL — 127 errores preexistentes ajenos** en componentes/servicios; ninguno en `src/services/attachmentPolicy.ts` ni en módulos de adjuntos; `tsconfig.app.json` solo incluye `src` |
| Lint dirigido | `npx oxlint supabase/functions/_shared/attachment-policy.ts supabase/functions/receive-ticket-email/index.ts` | **PASS** (exit 0) |
| `tests/attachmentPolicyParity.test.ts` | `npx vitest run tests/attachmentPolicyParity.test.ts` | **PASS — 31/31** |
| `tests/inboundAttachmentReceipts.test.ts` + paridad | `npx vitest run tests/attachmentPolicyParity.test.ts tests/inboundAttachmentReceipts.test.ts` | **PASS — 34/34** (2 archivos) |
| `tests/uploadTicketAttachment.test.ts` | `npx vitest run tests/uploadTicketAttachment.test.ts` | **30/36 PASS, 6 FAIL** — fallos por cambios de fases posteriores aún no integrados: `supabase/config.toml` sin entrada `upload-ticket-attachment`, frontend/servicio aún con subida directa, `create-portal-ticket` sin política |
| `tests/ticketAttachmentService.test.ts` | `npx vitest run tests/ticketAttachmentService.test.ts` | **9/28 PASS, 19 FAIL** — `src/services/ticketAttachmentService.ts` rastreado aún es la versión anterior (subida directa/sin Edge Function ni validación), pendiente de fase web/adjuntos |
| Deno checks/tests | `deno` | **NO EJECUTADO** — `deno` no disponible en el entorno |
| `resend-webhook.ts` sin cambios | `git diff`, `git status`, hash vs `HEAD` | **PASS** — sin cambios |
| `receive-ticket-email/index.ts` sin cambios | `git hash-object` vs `HEAD` | **PASS** — idéntico |
| Único archivo preparado | `git diff --cached --name-status` / `--stat` | **PASS** — solo `A supabase/functions/_shared/attachment-policy.ts` (479 inserciones) |

No se declara PASS de las validaciones no ejecutadas (Deno) ni de las suites con fallos ajenos al archivo. No se modificaron archivos ajenos para hacer pasar pruebas.

### 11.6. Incorporación controlada

- Ejecutado: `git add -- supabase/functions/_shared/attachment-policy.ts`.
- Estado tras la incorporación: `A  supabase/functions/_shared/attachment-policy.ts`; 1 archivo en índice; sin commit ni push.
- No se agregó ningún otro archivo (los 77 untracked restantes permanecen untracked; los documentos de recuperación se actualizan en disco sin `git add`).

### 11.7. Archivos modificados en esta fase

1. `supabase/functions/_shared/attachment-policy.ts` — solo incorporado al índice (contenido sin modificar).
2. `docs/plan-recuperacion-p08.md` — esta sección §11.
3. `docs/incidente-recuperacion-worktree-h01.md` — sección Fase 7.1.

### 11.8. Riesgos pendientes (fuera de esta fase)

- `receive-ticket-email` sigue dependiendo de RPC definidas solo en migraciones untracked (`claim_inbound_message`/`complete_inbound_message`) y de módulos `_shared` rastreados (`resend-webhook.ts`, etc.).
- Fases posteriores pendientes: bloque DB autorizado, entrada en `config.toml`, versión nueva de `ticketAttachmentService.ts` y `create-portal-ticket`, integración de `attachment-upload.ts`/`upload-ticket-attachment`, y pruebas Deno/Edge en entorno disponible.
- Deriva menor de documentación sobre nombre de perfil IMAP y conteo de extensiones bloqueadas (no afecta el comportamiento).
- No se validó empaquetado/despliegue real de la Edge Function (requiere autorización y Deno/CLI de Supabase).

### 11.9. Dictamen de Fase 7.1

1. **Integridad:** el archivo es íntegro y coincide byte a byte con el respaldo y con el hash aprobado en la documentación P0.8.
2. **Dependencias:** completas; el módulo no tiene dependencias externas y todos los consumidores referencian símbolos existentes.
3. **Compatibilidad:** compatible con `receive-ticket-email` y con la validación Svix H-01 (sin tocar `resend-webhook.ts` ni el consumidor).
4. **Pruebas:** la suite de política/paridad (31/31) y receipts (34/34 acumuladas) pasan; typecheck aislado y oxlint pasan; las suites de UI/carga fallan por cambios de fases posteriores no integrados, no por `attachment-policy.ts`; Deno no está disponible.
5. **Estado Git:** preparado únicamente `supabase/functions/_shared/attachment-policy.ts` con `git add`; **sin commit ni push**.
6. **Bloqueos:** ninguno para la incorporación de este archivo. Quedan bloqueos conocidos de fases posteriores (migraciones/RPC, config, frontend/Edge, entorno Deno).
7. **Siguiente fase:** conforme al plan §10.5, continuar con validaciones en entorno con Deno, resolver colisión de versión de migraciones y avanzar al bloque DB/adjuntos solo con autorización explícita.

---

## 12. Fase 7.2 — Auditoría de dependencias DB, migraciones, colisión de timestamps, arquitectura de adjuntos y reproducibilidad (completada, solo lectura)

**Fecha:** 2026-12-28  
**Referencia/evidencia detallada:** `docs/auditoria-dependencias-db-adjuntos-p08.md`  
**Alcance:** auditoría de solo lectura sobre Git, archivos locales, hashes, documentación existente y pruebas locales sin credenciales productivas. **Sin cambios funcionales, sin commit/push, sin `git add`, sin migraciones, sin SQL de escritura, sin despliegues, sin secretos, sin Cron IMAP, sin tocar stashes ni WT2.**

### 12.1 Respuestas de la auditoría

| Punto | Resultado |
|---|---|
| **RPC vs código** | `receive-ticket-email` llama `claim_inbound_message` y `complete_inbound_message` ignorando `error`/resultado; `complete` se invoca antes de adjuntos, sin receipts y sin completar en la rama de correo hilado; no llama `fail_inbound_message`. `poll-imap-tickets` sí verifica error/claimed/resultado, usa receipts y solo avanza cursor tras `complete = true`; ante error llama `fail_inbound_message`. |
| **Definiciones SQL** | `claim_inbound_message` (`20261224004703`), `complete_inbound_message` (redefinida en `20261224005000` con bloqueo si hay receipts ≠ `metadata_saved`) y `fail_inbound_message` (`20261224004703`) están definidas localmente, con `SECURITY DEFINER`, `search_path` fijado y `EXECUTE` solo para `service_role`. |
| **Permisos/RLS** | `inbound_attachment_receipts` tiene RLS, `REVOKE` de `anon`/`authenticated` y solo `service_role`; únicos `(message_id, attachment_key)` y `(ticket_id, storage_path)`, estados/backend con CHECK; índice único adicional en `ticket_attachments(ticket_id, file_path)`. Depende de R4 (`20261224000000`) para grants e R5 (`20261224000001`) para columnas. |
| **Estado remoto** | **NO VERIFICADO.** `docs/imap-verificacion-remota-p061.md` (2026-12-25, con consultas de solo lectura) reporta `04703`, `05000`, `203004`–`203006` y `claim/complete_inbound_message` **ausentes**, R4/R5 aplicadas y `ticket_email_settings` clase B (`20261223202120`). `docs/imap-ejecucion-controlada-p08.md` §7 afirma A–E **aplicadas**, sin evidencia de consulta y en contradicción con su propio encabezado. No se consultó producción en esta fase. |
| **Colisión de timestamps** | `20261223120000_ticket_email_settings.sql` (tracked, `fff03b4`) y `20261223120000_agregar_nvidia_nim.sql` (untracked, ajeno a P0.8) comparten versión `20261223120000`. NVIDIA debe excluirse/renumerarse en cambio separado; no se tocó. |
| **Migraciones locales** | 181 archivos: 172 tracked y 9 untracked. Cadena `R4 24000000` → `R5 24000001` → `04703` → `05000`; cadena IMAP `04703` → `203004` → `203005` → `203006`; cierre `20261228120000` depende operativamente de desplegar `upload-ticket-attachment` y adaptar el frontend, y de R4 para la verificación de grants. |
| **`config.toml`** | Idéntico a `origin/main`; sin `[functions.upload-ticket-attachment]` ni `[functions.poll-imap-tickets]`. El contrato de pruebas exige `verify_jwt = true` explícito para `upload-ticket-attachment`. |
| **Arquitectura de adjuntos** | La ruta tracked `src/services/ticketAttachmentService.ts` sigue subiendo directo a Storage (`tickets/<id>/<timestamp>-<name>`) e insertando directo en `ticket_attachments`; su variante Cloudinary sube directo vía `get-cloudinary-signature` solo con validación cliente. `upload-ticket-attachment` (untracked) sí valida en servidor con política compartida, ruta UUID y compensación, pero no es invocada por el frontend. `create-portal-ticket` (tracked) usa lista MIME local y `service_role` sin política compartida. `receive-ticket-email` valida con política de correo; `poll-imap-tickets` valida, usa receipts y ruta determinista; `slim-html` inserta imágenes inline Cloudinary sin política compartida. |
| **Riesgos del cierre de Storage** | Aplicar `20261228120000` ahora **rompe la carga web** (borra `INSERT` de `storage.objects` y de `ticket_attachments`), no cierra la subida directa a Cloudinary ni la validación débil del portal (`service_role` omite RLS), puede abortar por `file_path` no canónicos o por falta de grants, y su reversión reabre el bypass. El test SQL aislado `test-adjuntos-aislado.sh` pasa (A1–A11), pero no sustituye la integración desplegada. |
| **Untracked necesarios / reproducibilidad** | `HEAD` no es reproducible: `receive-ticket-email/index.ts` (L13) importa `_shared/attachment-policy.ts`, que solo está en índice y **no existe en `HEAD` ni en `origin/main`**. Faltan además 9 migraciones, 6 módulos `_shared`, 2 Edge Functions, 14 pruebas, scripts, `deno.lock`, etc. El worktree local funciona solo con los untracked presentes; un clon limpio no puede empaquetar la función ni reproducir las pruebas. |
| **Índice y H-01** | Índice intacto: solo `A  supabase/functions/_shared/attachment-policy.ts`. `resend-webhook.ts` y `receive-ticket-email/index.ts` sin cambios vs `HEAD`/`origin/main`; `tests/resendWebhook.test.ts` 2/2 PASS. |

### 12.2 Validaciones locales ejecutadas en Fase 7.2

| Validación | Resultado |
|---|---|
| `tests/attachmentPolicyParity.test.ts` | **PASS — 31/31** |
| `tests/inboundAttachmentReceipts.test.ts` | **PASS — 3/3** |
| `tests/resendWebhook.test.ts` | **PASS — 2/2** |
| `tests/imapMime.test.ts` / `tests/imapMimeBoundaryCase.test.ts` | **PASS — 4/4** y **3/3** |
| `tests/imap-cutover-authorization.test.ts` | **PASS — 43/43** |
| `tests/uploadTicketAttachment.test.ts` | **FAIL — 6 fallos / 30 PASS** (config, frontend directo, portal sin política) |
| `tests/ticketAttachmentService.test.ts` | **FAIL — 19 fallos / 9 PASS** (servicio tracked aún sin Edge Function) |
| `tests/cloudinaryUpload.test.ts` | **FAIL — 1 fallo / 1 PASS** (`uploadToCloudinary` sin `public_id` determinista/`overwrite=false`) |
| `scripts/test-adjuntos-aislado.sh` | **PASS — exit 0** (PostgreSQL 16 efímero; A1–A11) |
| `scripts/test-imap-cutover-isolated.sh` | **PASS — exit 0** (PostgreSQL 16 efímero; `04703`+`203004`+`203005`; E1–E10 y purga) |
| `npx tsc -p tsconfig.app.json --noEmit` | **FAIL — 127 errores preexistentes ajenos**; sin errores atribuidos a los módulos de adjuntos auditados |
| `deno check` / pruebas Deno | **NO EJECUTADO** — `deno` no instalado |
| Consultas remotas / `db push --dry-run` | **NO EJECUTADO** — prohibido en esta fase |

### 12.3 Orden de integración recomendado (propuesta, NO ejecutado)

1. Autorizar versión en Git del manifiesto P0.8 (empezando por `attachment-policy.ts` y resolviendo el import roto de `HEAD`), sin mezclar cambios funcionales no revisados.
2. Resolver la colisión `20261223120000`: conservar `ticket_email_settings.sql` tracked y excluir/renumerar `agregar_nvidia_nim.sql` en cambio separado.
3. Verificación remota de solo lectura contra `rpcivoqkuwwkyfmqprcz` y `db push --dry-run --include-all`; resolver la contradicción documental antes de migrar.
4. Bloque DB: R4 → R5 → `04703` → `05000` (si faltan), con preverificación de `file_path` duplicados/no canónicos. Cadena IMAP `203004`–`203006` en fase separada, sin Cron.
5. Integrar y desplegar `upload-ticket-attachment` + `verify_jwt = true` + adaptación del frontend; alinear `create-portal-ticket` con la política compartida; decidir/cerrar la ruta Cloudinary directa y revisar `slim-html`; poner en verde las suites de contrato.
6. Solo después aplicar `20261228120000` con los controles y reversión documentados.
7. Validar reproducibilidad desde clon limpio (Deno incluido) y mantener `poll-imap-tickets`/Cron inactivos.

### 12.4 Dictamen de Fase 7.2

- **No apto para aplicar migraciones, desplegar ni cerrar el bypass con el estado actual.** Bloqueos críticos: import roto en `HEAD`, dependencias untracked, colisión `20261223120000`, estado remoto no verificado/contradictorio, frontend sin adaptar y rutas que evaden la política compartida.
- **Sí hay base local sólida:** RPC/receipts bien definidos y con permisos correctos, pruebas aisladas de SQL y paridad en verde, H-01 intacto.
- **Archivos modificados en esta fase:** únicamente `docs/auditoria-dependencias-db-adjuntos-p08.md` (nuevo), este documento y `docs/incidente-recuperacion-worktree-h01.md`; sin `git add`.
- **Estado del índice:** solo `A  supabase/functions/_shared/attachment-policy.ts`.
- **Detenerse aquí.** Cualquier commit, versión, migración, despliegue, cambio de configuración o activación requiere autorización explícita posterior.

---

## 13. Fase 7.3 — Plan acelerado de remediación y recuperación operativa (completada, solo documentación)

**Fecha:** 2026-12-28  
**Referencia principal:** `docs/plan-remediacion-acelerada-p08.md`  
**Alcance:** línea base Git, plan por bloques, matriz de migraciones, flujo correcto de recepción de correo, arquitectura única de adjuntos, priorización y dictamen. **Sin cambios funcionales, sin `git add`, sin commit/push, sin migraciones, sin SQL de escritura, sin despliegues, sin secretos, sin Cron IMAP, sin tocar H-01/stashes/WT2.**

### 13.1 Línea base confirmada

- Rama `fix/h01-resend-webhook-svix`, `HEAD` `017e1e8`, worktree principal `main` en `4aed3a8`.
- Único archivo preparado en índice: `A  supabase/functions/_shared/attachment-policy.ts` (479 líneas, ausente en `HEAD` y en `origin/main`).
- 97 archivos untracked al inicio (98 tras crear el documento de fase); H-01 sin cambios.

### 13.2 Conclusiones del plan acelerado

| Tema | Resultado |
|---|---|
| **Bloqueo de compilación** | Conjunto mínimo para que `receive-ticket-email` compile desde clon limpio: **solo `supabase/functions/_shared/attachment-policy.ts`** (todos los demás imports están rastreados). Para `upload-ticket-attachment`: añadir `_shared/attachment-upload.ts`, `upload-ticket-attachment/index.ts` y `[functions.upload-ticket-attachment] verify_jwt = true` en `supabase/config.toml`. |
| **Recepción de correo** | Flujo correcto: Svix H-01 intacto → claim → validar resultado (error = fail-closed sin efectos; `claimed=false` = duplicado) → procesar ticket/hilo → adjuntos con política de correo, clave/ruta determinista y receipts → metadata → `complete` verificando `true` → `fail_inbound_message` en error. Corrige: errores silenciados, `complete` antes de adjuntos, hilado sin `complete`/adjuntos, ausencia de `fail`. |
| **Migraciones** | `04703` y `05000` no verificadas en remoto (contradicción P0.6.1 vs `imap-ejecucion-controlada-p08.md` §7); R4/R5 clase A en P0.6.1; `203004`–`203006` se difieren a fase IMAP fría; `20261228120000` solo al final tras desplegar Edge + frontend + portal. Colisión `20261223120000`: conservar `ticket_email_settings.sql`, retirar `agregar_nvidia_nim.sql` de P0.8 en ejecución (no renombrado ahora). |
| **Adjuntos** | Camino único: navegador → `ticketAttachmentService` → `upload-ticket-attachment` (validación servidor, ruta UUID, compensación). Portal con política compartida; `get-cloudinary-signature` sin `itsm-images/tickets/*`; `cloudinaryUpload` con `public_id` determinista/`overwrite=false`; `slim-html` acotado; Storage cerrado solo al final (`20261228120000`). |
| **Bloques** | 1 Repositorio/compilación · 2 Contrato RPC/recepción · 3 Migraciones/SQL · 4 Frontend/adjuntos · 5 Pruebas integrales · 6 Producción (gated). Paralelizables tras el commit de `attachment-policy.ts`: versionado de migraciones + verificación remota de solo lectura, cambios de correo (post-Svix) y cambios web/adjuntos, con dueño único para `config.toml` y `cloudinary-upload.ts`. |
| **Prioridad** | P0: compilación en `HEAD`, estado remoto/claims no verificados, colisión y migraciones fuera de Git, cierre `20261228120000` inaplicable con frontend/portal directos, reproducibilidad/pruebas en rojo y Deno ausente. P1: portal/Cloudinary/`slim-html`/config/IMAP. P2: endurecimientos y deuda no bloqueante. |

### 13.3 Dictamen de Fase 7.3

- **Plan acelerado listo para autorización.** Camino más corto: commit `attachment-policy.ts` → verificación remota solo lectura + `dry-run` + retirar NVIDIA de P0.8 → aplicar base faltante (`R5/R4/04703/05000`) → adaptar/desplegar Edge `upload-ticket-attachment` + config + frontend/portal/Cloudinary → desplegar `receive-ticket-email` corregido (H-01 intacto) → verificar web/portal/Resend/receipts → aplicar `20261228120000` → monitoreo 48 h; IMAP/Cron apagados.
- **Archivos modificados:** `docs/plan-remediacion-acelerada-p08.md` (nuevo), este documento (§13) y `docs/incidente-recuperacion-worktree-h01.md` (Fase 7.3); sin `git add`.
- **Índice preservado:** solo `A  supabase/functions/_shared/attachment-policy.ts`.
- **Detenerse aquí y esperar autorización explícita** para ejecutar cualquiera de los bloques de implementación.

### 13.4 Resultados de la implementación local (28 de diciembre de 2026)

**Archivos modificados (funcionales):**

| Archivo | Cambio |
|---|---|
| `supabase/functions/receive-ticket-email/index.ts` | Bloque 2: `claim_inbound_message` valida `error` (500 + `fail_inbound_message`); `complete_inbound_message` se ejecuta **después** de procesar adjuntos y verifica el booleano; `fail_inbound_message` en error/false; rama hilada captura `threadCommentId`, procesa adjuntos con receipts y completa con `p_ticket_id` + `p_ticket_comment_id`; helper `procesarAdjuntosEntrantes()` reutilizable; eliminados `.catch(() => {})` sobre `supabase.rpc(...)`; corrección de sintaxis `};` → `});` en bloque de fallo. Svix H-01 intacto. |
| `src/services/ticketAttachmentService.ts` | Bloque 3: `addAttachment`/`addAttachmentCloudinary` invocan `supabase.functions.invoke("upload-ticket-attachment")` con FormData `{ticket_id, backend, file}` (file con nombre); validación cliente con `validateAttachmentFile` de la política compartida; eliminadas la escritura directa a Storage y la subida directa a Cloudinary desde el navegador; propaga `mensajeDelServidor` al usuario. |
| `supabase/functions/create-portal-ticket/index.ts` | Bloque 3: eliminada la allowlist local (`const ALLOWED_MIME`), validación con `validateAttachmentFile`/`WEB_ATTACHMENT_POLICY`; ruta de objeto construida por el servidor con `buildAttachmentStoragePath(ticketId, UUID, fileName)`. |
| `supabase/functions/_shared/cloudinary-upload.ts` | Bloque 3: `uploadToCloudinary` acepta `publicId` opcional; cuando se provee envía `public_id` + `overwrite=false` (contrato de `tests/cloudinaryUpload.test.ts`). |
| `supabase/config.toml` | Bloque 3: añadida `[functions.upload-ticket-attachment]` con `verify_jwt = true` (contrato de `tests/uploadTicketAttachment.test.ts`). |
| `supabase/migrations-extra/20261223120000_agregar_nvidia_nim.sql` | Bloque 4: `agregar_nvidia_nim.sql` movido fuera de `supabase/migrations/` a `supabase/migrations-extra/` (cuarentena documentada, sin borrar) para eliminar la colisión `20261223120000` con `ticket_email_settings.sql`. |

**Resultados reales de pruebas (vitest, ejecutadas en esta sesión):**

- `attachmentPolicyParity` 31/31 · `inboundAttachmentReceipts` 3/3 · `uploadTicketAttachment` 36/36 · `ticketAttachmentService` 28/28 · `cloudinaryUpload` 2/2 · `resendWebhook` 2/2 · `imapMime` 4/4 · `imapMimeBoundaryCase` 3/3 · `imap-cutover-authorization` 43/43.
- Suite completa: **482 aprobadas / 2 fallidas** (`ticketEmailTemplates` 1 y `transferService` 1) — fallas preexistentes, sin relación con los bloques implementados (verificadas por archivos no tocados por esta sesión).
- `npm run build` exitoso. `npx tsc -p tsconfig.app.json --noEmit`: sin errores nuevos introducidos por estos cambios (los preexistentes de `transferService`/`transferStatsService` se mantienen).

**Errores pendientes (preexistentes, no introducidos por esta sesión):**

- Deno `TS7022` (`pattern`/`regex` implicit any) en `receive-ticket-email/index.ts:110-111`.
- Deno `TS2322` (`Uint8Array` → `BlobPart`) en `_shared/cloudinary-upload.ts:48` y `TS2769` en `_shared/slim-html.ts:98`.
- Fallas de pruebas `ticketEmailTemplates` (enlace a detalle del ticket) y `transferService` (ESCALADA vs CRÍTICA).

**Dependencias de producción (no aplicadas en esta sesión):**

- Despliegue de `upload-ticket-attachment` + `config push` de `config.toml` (`verify_jwt = true`).
- Despliegue de `receive-ticket-email` corregido (H-01 intacto).
- Migraciones `R5/R4/04703/05000` si faltan en `rpcivoqkuwwkyfmqprcz` (verificación de solo lectura pendiente) y `20261228120000` **solo al final**.
- Secretos Cloudinary (`CLOUDINARY_ENABLED`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) solo si se usa ese backend.

**Riesgos:**

- El estado remoto de las migraciones sigue **sin verificar** (se requiere acceso de solo lectura).
- El frontend ya no escribe directo al bucket; mientras `20261228120000` no se aplique, la política de Storage aún permite escritura directa (la barrera real es la Edge Function ya integrada en el cliente).
- `cloudinary-upload.ts` y `config.toml` quedaron modificados en el working tree: coordinar con dueño único antes de commit.

**Orden de despliegue recomendado (con autorización):**

1. Commit de `attachment-policy.ts` (+ archivos de esta sesión por bloques coherentes).
2. Verificación remota de solo lectura + `supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz`.
3. Aplicar base faltante (`R5/R4/04703/05000`) si la verificación lo indica.
4. Desplegar `upload-ticket-attachment` + `config push` + desplegar frontend (ticketAttachmentService) y portal.
5. Desplegar `receive-ticket-email` corregido (Svix intacto).
6. Verificación funcional web/portal/Resend/receipts.
7. Aplicar `20261228120000` (cierre de escritura directa) y monitoreo 48 h. IMAP/Cron siguen apagados.

**Veredicto de preparación para producción:** el trabajo **local** de P0.8 está completo y verificado por pruebas (Bloques 1–5). No hay bloqueadores de código pendientes en el scope local. Los pasos restantes son exclusivamente de autorización (Git push, migraciones, despliegues) y de verificación remota.

### 13.5 Ejecución IMAP controlada (28 de diciembre de 2026)

- **Verificación remota solo lectura:** migraciones IMAP/R4/R5 aplicadas; tabla/RPC IMAP presentes y vacías; deriva detectada: remoto `20261228090000` sin archivo local (bloquea `db push`; no se tocó), local `20261228120000` sin aplicar.
- **Secrets:** `IMAP_*` y `RESEND_WEBHOOK_SECRET` presentes; sin `CLOUDINARY_*`. Creado Vault `imap_service_role_key`.
- **Despliegues:** `poll-imap-tickets` v6, `imap-connectivity-test` v7 (endurecido: anon → 401), `receive-ticket-email` v12. `upload-ticket-attachment` sigue sin desplegar.
- **Conectividad/cold:** INBOX 6,833 EXISTS; `UIDVALIDITY 1676679274`, `UIDNEXT 10983`; cold run con 0 mensajes procesados; cursor sin inicializar.
- **Corte y activación (28-dic):** autorización owner consumida (`cutoff=10981`, `mode=uid`, `from_uid=1`); 6832 históricos excluidos en BD; UID 10982 (correo de hoy) procesado → `TCK-000015` con 1 adjunto `metadata_saved`; cursor `is_initialized=true`, `last_processed_uid=10982`; cron `poll-imap-tickets-every-minute` activo y ejecutando OK; `poll-imap-tickets` v7 con filtro `UID n:*`. Sin marcar leídos (EXAMINE + BODY.PEEK).
- **Ruta web de adjuntos cerrada (28-dic tarde):** backend **Supabase Storage**; migración de adjuntos renombrada a `20261228230000_cerrar_escritura_directa_adjuntos.sql` por colisión del timestamp `20261228120000` con migración remota `grant_service_role_reportes_b2b`; espejos locales `20261228090000`/`20261228120000` versionados; `upload-ticket-attachment` v1, `create-portal-ticket` v9 y `get-cloudinary-signature` v9 (solo facturas) desplegadas; frontend commit `5abb790` (rama `fix/adjuntos-web-storage`) promovido a producción; migración aplicada y verificada (sin `INSERT` directo en Storage/tabla, constraint de ruta, bucket privado 20 MB, subida directa anónima rechazada).
- **Pendientes H-03/H-05/H-07 cerrados (28-dic):** `receive-ticket-email` v13 y `create-portal-ticket` v10 con compensación Storage↔metadata; `deleteTicket` elimina objetos Storage/Cloudinary; migración `20261228233000_adjuntos_politica_borrado_owner.sql` (`is_admin()` para DELETE); rama mergeada por fast-forward a `main` (`b91f089`), producción Vercel `dpl_94ZbNX2QcLdm67bz2rBr6cXhShJY`; bundle verificado. Pendiente único: prueba manual UI/portal.
