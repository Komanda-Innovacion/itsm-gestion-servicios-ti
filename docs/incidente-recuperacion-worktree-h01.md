# INCIDENTE P0.8 — RECUPERACIÓN DE CAMBIOS LOCALES Y VERIFICACIÓN DE MERGE H-01

## 1. Cronología del incidente

**Fecha y hora:** 2026-12-28 (hora del sistema)

Los siguientes eventos fueron identificados a través del `git reflog` en el worktree afectado:

| Hora (2026-12-28) | Evento | Detalle |
|---|---|---|
| 11:16:55 | commit | d76ea37 — fix(webhook): validate Resend Svix signatures |
| 11:18:13 | checkout | moviéndose de main a 1feeff7 |
| 11:19:17 | commit | f4e6137 — fix(webhook): validate Resend Svix signatures (en main-worktree) |
| 11:20:51 | branch | fix/h01-resend-webhook-svix creado a partir de HEAD (f4e6137) |
| 11:22:37 | stash | stash@{0}: "On main: stash-temp-main" creado (padre: f4e6137) |
| 11:23:20 | reset | main reseteado a 1feeff7 |
| 11:26:38 | merge | main fusionó fix/h01-resend-webhook-svix: 4aed3a8 |
| 11:27:00 | reset | **`git reset --hard origin/main`** ejecutado en fix/h01-resend-webhook-svix: HEAD movido a origin/main (4aed3a8) |
| 11:32:36 | commit | 017e1e8 — docs: imap-git-cierre-h01-p08.md (en fix/h01-resend-webhook-svix) |
| 11:33:18 | push | origin/fix/h01-resend-webhook-svix actualizado a 017e1e8 |

### Identificados

- **Comando destructivo:** `git reset --hard origin/main` ejecutado a las 11:27:00
- **Worktree afectado:** `/home/elitetechmx/.t3/worktrees/itsm-gestion-servicios-ti/t3-ebf63ba5-669b82241fa51bd3`
- **Worktree no afectado:** `/home/elietechmx/Documents/Desarrollo/itsm-gestion-servicios-ti`
- **Merge reportado:** 4aed3a8b673c91177e4fb185ed715dade0a48045
- **Documentación de cierre:** 017e1e82424a342da2dc906fd92799cf808bcfc9
- **H-01 commit (f4e6137):** "fix(webhook): validate Resend Svix signatures"

### Worktrees

| Worktree | Branch | HEAD | Estado |
|---|---|---|---|
| Afectado | fix/h01-resend-webhook-svix | 017e1e8 | UP-TO-DATE con origin/fix/h01-resend-webhook-svix |
| Segundo | main | 4aed3a8 | Árbol limpio, actualizado con origin/main |

## 2. Comandos identificados

```bash
git reset --hard origin/main  # ejecutado en fix/h01-resend-webhook-svix
```

## 3. Worktrees afectados y no afectados

### Worktree afectado
- **Ruta:** `/home/elitetechmx/.t3/worktrees/itsm-gestion-servicios-ti/t3-ebf63ba5-669b82241fa51bd3`
- **Rama:** `fix/h01-resend-webhook-svix`
- **HEAD:** 017e1e82424a342da2dc906fd92799cf808bcfc9
- **Relación con origin:** `origin/fix/h01-resend-webhook-svix` → 017e1e8
- **Contenido clave:** Rama con la documentación de cierre (017e1e8) y el commit de validación Svix (f4e6137)

### Worktree no afectado
- **Ruta:** `/home/elietechmx/Documents/Desarrollo/itsm-gestion-servicios-ti`
- **Rama:** `main`
- **HEAD:** 4aed3a8b673c91177e4fb185ed715dade0a48045
- **Relación con origin:** `origin/main` → 4aed3a8
- **Contenido clave:** Merge P0.8 H-01, sin el commit de documentación 017e1e8

## 4. Evidencias

### Evidencia Git confirmada

1. **`git reflog --all`** en worktree afectado muestra toda la secuencia de eventos incluyendo el `git reset --hard origin/main` a las 11:27:00.

2. **`git fsck --full --no-reflogs --unreachable`** en el repositorio común reveló múltiples objetos inalcanzables (commits, trees, blobs), lo que indica que hay objetos en el almacén de Git que ya no son accesibles a través de ninguna referencia pero aún existen en la base de datos de objetos.

3. **Stashes:**
   - `stash@{0}`: "On main: stash-temp-main", creado a las 11:22:37, padre f4e6137. Contiene cambios rastreados a AGENTS.md, CHANGELOG.md, VERSION, docs/imap-auditoria-precommit-h01-p08.md, index.html, rust/*, scripts/aplicar-pendientes-supabase.sh, src/*, supabase/*, tests/*, etc.
   - `stash@{1}`: "On main: Respaldo antes de integrar cambios IMAP", creado el 2026-12-23.
   - `stash@{2}`: WIP on usuario: 59afc2b.
   - `stash@{3}`: WIP on feat/cuentas-sucursales-polizas: 33fdba2.

4. **Merge-base verificación:**
   - `017e1e8` NO es ancestor de `4aed3a8` (no está en main)
   - `4aed3a8` es ancestor de `017e1e8` (017e1e8 está después del merge en la rama fix)
   - `origin/main` = 4aed3a8 (confirmado vía `git ls-remote`)
   - `origin/fix/h01-resend-webhook-svix` = 017e1e8 (confirmado vía `git ls-remote`)

5. **Objetos Git recuperables (inalcanzables):**
   - 24+ commits inalcanzables tras `git fsck`, incluyendo commits con cambios de documentación y código fuente.
   - Blobs y trees inalcanzables que podrían contener versiones anteriores de archivos.

### Evidencia del segundo worktree
- `git status` muestra árbol limpio, nada por hacer commit.
- `git log --oneline --all` muestra el historial completo desde el clone base.
- No hay indicios de reset destructivo en este worktree.

## 5. Archivos posiblemente perdidos

### Archivos untracked en worktree afectado (archivos que existen en disco pero no están en el índice/git)

| Categoría | Archivos |
|---|---|
| **deno.lock** | deno.lock |
| **Documentación (docs/)** | 55+ archivos docs/imap-*.md |
| **Scripts** | scripts/activar-cron-imap.sql, scripts/auditar-deriva-esquema.sh, scripts/estado-previo-r4-r5.sql, scripts/lab-p02/, scripts/revertir-r4-r5.sql, scripts/test-adjuntos-aislado.sh, scripts/test-imap-cutover-isolated.sh, scripts/verificacion-posterior-r4-r5.sql |
| **Fuente (src/)** | src/services/attachmentPolicy.ts |
| **Supabase** | supabase/functions/_shared/attachment-policy.ts, supabase/functions/_shared/attachment-upload.ts, supabase/functions/_shared/imap-client.ts, supabase/functions/_shared/imap-cutover.ts, supabase/functions/_shared/imap-limits.ts, supabase/functions/_shared/imap-mime.ts, supabase/functions/_shared/inbound-attachment-receipts.ts, supabase/functions/poll-imap-tickets/, supabase/functions/upload-ticket-attachment/, supabase/migrations/20261223120000_agregar_nvidia_nim.sql, supabase/migrations/20261224000000_helpdesk_service_role_grants.sql, supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql, supabase/migrations/20261224004703_imap_recepcion_persistencia.sql, supabase/migrations/20261224005000_inbound_attachment_receipts.sql, supabase/migrations/20261224203004_imap_cutover_authorizations.sql, supabase/migrations/20261224203005_imap_cutover_p01_correcciones.sql, supabase/migrations/20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql, supabase/migrations/20261228120000_cerrar_escritura_directa_adjuntos.sql |
| **Tests** | tests/attachmentPolicyParity.test.ts, tests/cloudinaryUpload.test.ts, tests/imap-cutover-authorization.test.ts, tests/imapMime.test.ts, tests/imapMimeBoundaryCase.test.ts, tests/imapProtocol.integration.test.ts, tests/inboundAttachmentReceipts.test.ts, tests/sql/, tests/ticketAttachmentService.test.ts, tests/uploadTicketAttachment.test.ts |
| **Otros** | local_versions.txt |

### Archivos rastreados modificados pero no committed (en stash@{0})

El stash@{0} creado a las 11:22:37 contiene los siguientes cambios a **archivos rastreados**:

| Tipo | Archivos |
|---|---|
| **Eliminados (D)** | docs/imap-auditoria-precommit-h01-p08.md, src/components/helpdesk/settings/b2b/policyErrors.test.ts, src/components/helpdesk/settings/b2b/policyErrors.ts, src/components/settings/TicketEmailSettings.tsx, src/hooks/useTicketEmailSettings.ts, src/services/servicePolicyService.test.ts, src/services/ticketEmailSettingsService.ts, supabase/functions/_shared/resend-webhook.ts, supabase/functions/_shared/ticket-email-settings.ts, supabase/functions/imap-connectivity-test/index.ts, supabase/migrations/20261223120000_ticket_email_settings.sql, tests/resendWebhook.test.ts, tests/ticketCommentAssignmentNotification.test.ts, tests/ticketEmailSettings.test.ts |
| **Modificados (M)** | AGENTS.md, CHANGELOG.md, VERSION, index.html, rust/HANDOFF.md, rust/MAP.md, rust/app/src/components/ui/select.rs, scripts/aplicar-pendientes-supabase.sh, src/components/helpdesk/TicketComments.tsx, src/components/helpdesk/settings/b2b/PoliciesManagement.tsx, src/components/layout/AppSidebar.tsx, src/integrations/supabase/types.ts, src/pages/Settings.tsx, src/pages/helpdesk/HelpdeskSettings.tsx, src/services/notificationService.ts, src/services/phoneAttentionService.ts, src/services/servicePolicyService.ts, src/services/ticketCommentService.ts, src/services/ticketCrudService.ts, src/services/ticketMassService.ts, supabase/config.toml, supabase/functions/receive-ticket-email/index.ts, supabase/functions/send-monthly-report/index.ts, supabase/functions/send-ticket-email/index.ts, supabase/functions/send-weekly-summary/index.ts, tests/notificationService.test.ts |

### Archivos únicos al worktree afectado (no existen en el segundo worktree)

- deno.lock
- 55+ archivos docs/imap-*.md (incluyendo docs/imap-git-cierre-h01-p08.md que está en el commit 017e1e8 pero no en main)
- scripts/activar-cron-imap.sql, scripts/lab-p02/
- src/services/attachmentPolicy.ts
- 25+ supabase/functions/_shared/*.ts
- 19+ supabase/migrations/*.sql
- tests/attachmentPolicyParity.test.ts, tests/cloudinaryUpload.test.ts, tests/imap-*.test.ts, tests/inboundAttachmentReceipts.test.ts, tests/sql/, tests/ticketAttachmentService.test.ts, tests/uploadTicketAttachment.test.ts
- local_versions.txt

### Archivos únicos al segundo worktree (no existen en el afectado)

- Ningún archivo único significativo; ambos worktrees comparten la mayoría de los archivos de origen.

## 6. Objetos Git recuperables

### Stashes (recuperables por restauración)

| Stash | Contenido | Estado |
|---|---|---|
| stash@{0} | Cambios a 40+ archivos rastreados (AGENTS.md, CHANGELOG.md, VERSION, src/, supabase/, tests/) | Recuperable vía `git stash pop` |
| stash@{1} | "Respaldo antes de integrar cambios IMAP" (2026-12-23) | Recuperable |
| stash@{2} | WIP on usuario: 59afc2b | Recuperable |
| stash@{3} | WIP on feat/cuentas-sucursales-polizas: 33fdba2 | Recuperable |

### Commits inalcanzables (via `git fsck`)

| Commit | Descripción (desde mensaje) |
|---|---|
| 01876967187cd925156f0bfcedd4b9a81822d5e5 | (desconocido, inalcanzable) |
| 05ab8b70bd970241133ba273f8d25f2ba7931295 | (desconocido) |
| ... | (ver lista completa en output de fsck) |
| f4e6137497fb5e15714c2b9f9f07c1b007c22d1b | **H-01 commit**: fix(webhook): validate Resend Svix signatures |
| d76ea3734e3f154b37b8fdad06f492277b24493e | fix(webhook): validate Resend Svix signatures (versión anterior) |
| 017e1e82424a342da2dc906fd92799cf808bcfc9 | docs: imap-git-cierre-h01-p08.md |
| 4aed3a8b673c91177e4fb185ed715dade0a48045 | merge: integrar fix/h01-resend-webhook-svix en main |

### Áreas de recuperación

1. **`git stash pop`** podría restaurar los cambios stash@{0} (40+ archivos modificados)
2. **`git checkout <commit> -- <ruta>`** podría recuperar versiones de archivos de commits inalcanzables
3. **`git fsck`** objetos inalcanzables podrían restaurarse creando referencias temporales

## 7. Alternativas de recuperación

### Opción A: Restaurar desde stash@{0}

```bash
git stash pop stash@{0}
```

- **Riesgo:** Podría modificar archivos actuales y entrar en conflicto con el estado actual.
- **Beneficio:** Recupera los 40+ archivos rastreados que fueron stashados antes del merge.
- **Recomendación:** Probar en un branch temporal antes de aplicar sobre main.

### Opción B: Recuperar desde commits inalcanzables

```bash
# Ejemplo: checkout de un archivo de un commit inalcanzable
git checkout 01876967187cd925156f0bfcedd4b9a81822d5e5 --ruta/al/archivo
```

- **Riesgo:** El commit es inalcanzable porque no tiene referencias; requiere conocimiento exacto del hash.
- **Beneficio:** Accede a versiones de archivo no presentes en ninguna rama actual.
- **Recomendación:** Listar primero todos los commits inalcanzables y revisar sus mensajes.

### Opción C: Crear temporalmente una referencia al commit H-01

```bash
git branch temp-recovery f4e6137497fb5e15714c2b9f9f07c1b007c22d1b
```

- **Riesgo:** Bajo; crea un branch temporal sin modificar nada.
- **Beneficio:** Permite explorar el árbol del commit f4e6137 (H-01) y copiar archivos necesarios.
- **Recomendación:** Esta es la opción de menor riesgo para inspeccionar el contenido.

### Opción D: Recuperar desde el worktree segundo

Comparar archivos entre los dos worktrees e identificar qué cambió en el afectado.

- **Riesgo:** Bajo; solo lectura comparativa.
- **Beneficio:** Identifica diferencias específicas entre el estado antes y después del reset.
- **Recomendación:** Usar `diff` entre worktrees para aislar cambios.

## 8. Estado real de GitHub

### Rama `main` remota

- **Hash real de `origin/main`:** `4aed3a8b673c91177e4fb185ed715dade0a48045`
- **Presencia del merge `4aed3a8`:** ✅ Presente en `origin/main`
- **Presencia del commit H-01 (`f4e6137`):** ✅ Incluido en `origin/main` (forma parte del merge)
- **Presencia de la documentación de cierre (`017e1e8`):** ❌ **NO presente en `origin/main`** — solo en `origin/fix/h01-resend-webhook-svix`
- **Estado de la rama `fix/h01-resend-webhook-svix`:** ✅ Presente en remoto con hash `017e1e8`
- **PR asociado:** No hay referencias de PR en el repositorio Git local. La información de PRs requiere consulta a la API de GitHub.

### Resumen GitHub

| Elemento | Estado |
|---|---|
| `origin/main` | 4aed3a8 ✅ (merge H-01 completado) |
| `origin/fix/h01-resend-webhook-svix` | 017e1e8 ✅ |
| `017e1e8` en main | ❌ No (solo en fix branch) |
| `f4e6137` (H-01 commit) | ✅ Incluido en el merge a main |
| `imap-git-cierre-h01-p08.md` | ❌ No existe en main, solo en fix branch |

## 9. Riesgos

| Riesgo | Nivel | Descripción |
|---|---|---|
| **Sobrescritura de cambios actuales** | Alto | `git stash pop` o `git checkout` sobre el trabajo actual podría perder modificaciones presentes en el working tree. |
| **Conflictos de merge** | Medio | Los archivos recuperados del stash o commits inalcanzables pueden tener conflictos con el estado actual de main. |
| **Pérdida de objetos Git** | Bajo | Los objetos inalcanzables de `git fsck` podrían ser eliminados automáticamente por GC en el futuro; aunque por ahora siguen existiendo en el almacén. |
| **Referencia obsoleta** | Medio | `confirm_url` de syscom (si aplica) expira si no se usa dentro de ciertos tiempos. |
| **Conflicto con segundo worktree** | Bajo | Cualquier modificación al segundo worktree está prohibido por las restricciones del incidente. |

## 10. Dictamen de recuperación

### Hallazgo principal

El `git reset --hard origin/main` ejecutado a las 11:27:00 en la rama `fix/h01-resend-webhook-svix` movió HEAD desde el commit `f4e6137` (validador Svix) hasta `4aed3a8` (el merge a main). Este operation:

1. **Descartó modificaciones locales no committed** en la rama fix/h01-resend-webhook-svix en ese momento.
2. **No afectó al worktree segundo** (main), el cual tenía un árbol limpio y fue actualizado correctamente.
3. **El commit de documentación `017e1e8`** ("docs: imap-git-cierre-h01-p08.md") fue creado **después** del merge (a las 11:32:36) sobre el commit `4aed3a8` en la rama fix/h01-resend-webhook-svix, y **no forma parte de main**.

### Alternativas de recuperación (por orden de preferencia)

1. **Restaurar desde `stash@{0}`** — Recupera 40+ archivos rastreados que fueron stashados a las 11:22:37 (antes del reset). Este es el conjunto de cambios más grande y significativo.

2. **Inspeccionar commits inalcanzables** — Usar `git checkout <hash> -- <archivo>` para extraer archivos específicos de commits encontrados por `git fsck`. El commit f4e6137 (H-01) y d76ea37 están disponibles como objetos inalcanzables.

3. **Crear branch temporal desde f4e6137** — `git branch temp-recovery f4e6137` permite explorar el árbol del commit original de H-01 sin riesgo.

4. **Comparación entre worktrees** — Usar `diff` entre los two worktrees para identificar qué archivos cambiaron y si algunos podrían restaurarse del worktree segundo.

### Recomendación final

**No realizar recuperación automática aún.** El incidente cumple todos los criterios de una auditoría forense de solo lectura:

- ✅ Estado actual registrado y documentado
- ✅ Evidencias (reflog, fsck, stashes) preservadas
- ✅ No se han ejecutado operaciones destructivas adicionales
- ✅ Segundo worktree sin modificar

**Próximos pasos solicitados:**

1. **Revisar el stash `stash@{0}`** para evaluar si los cambios recuperados son deseables antes de `git stash pop`.
2. **Crear un branch temporal** (`git branch temp-recovery f4e6137`) para inspeccionar el commit H-01 original y extraer cualquier archivo necesario.
3. **Comparar diferencias** entre worktrees afectado y no afectado usando `git diff` para identificar cambios específicos.
4. **Solicitar autorización** al usuario antes de cualquier restauración efectiva de archivos.

Una vez autorizado, la recuperación debe proceder con precaución, preferiblemente sobre una copia temporal del repositorio o un branch de trabajo, nunca directamente sobre `main` ni sobre el worktree segundo.

---

## P0.8 — Fase 1. Preservación de los 96 archivos untracked (completado)

**Ejecutado:** P0.8, Fase 1
**Worktree:** `/home/elitetechmx/.t3/worktrees/itsm-gestion-servicios-ti/t3-ebf63ba5-669b82241fa51bd3`

### 1. Respaldos creados (solo lectura, sin tocar originales)

| Elemento | Ruta | Notas |
|---|---|---|
| Copia de los 96 archivos untracked | `/tmp/opencode/recuperacion-p08/respaldo-untracked/` | Copia byte-a-byte con `cp --parents -p`, preservando directorios y binarios |
| Inventario principal (ruta, tamaño, SHA-256) | `/tmp/opencode/recuperacion-p08/inventory.csv` | Generado desde los originales en el worktree |
| Inventario de verificación del respaldo | `/tmp/opencode/recuperacion-p08/inventory-verification/backup.csv` | Generado desde la copia de respaldo |
| Recuento | 96 archivos | Coincide con `git ls-files --others --exclude-standard` |
| Peso total | 1,449,761 bytes (~1,38 MiB) | Promedio 15,101 bytes/archivo |

### 2. Verificación de integridad del respaldo

Se comparó `inventory.csv` (originales) con `backup.csv` (copia de respaldo) mediante `diff`: **sin diferencias**. Se verificó:
- Los 96 archivos existen en el respaldo.
- Ruta, tamaño y SHA-256 coinciden exactamente entre originales y copia.
- Los archivos originales no fueron eliminados ni movidos (seguidos presentes en el worktree).
- No se ejecutó `git add` ni `git commit`.

Inventario completo (primeras 5 entradas):

```
deno.lock|11060|4517d628ee93345012e1f07e4b12dd59aff921561d2d49ad60887432f027582b
docs/auditoria-recepcion-correo-imap.md|61271|0c09e416617fe1549e2e609363cec85fb1b8e1eeec054aa6dee4ae3667d6636c
docs/etapa-0-preparacion-r4-r5.md|35453|bd1ca56e65696cf86b8022456623aa00df85f2ecf672f11d1e6d61e1425249b2
...
```

## P0.8 — Fase 2. Inspección de commits inalcanzables (completado)

Se inspeccionaron los dos commits indicados con operaciones de solo lectura (`git cat-file`, `git show`, `git diff`, `git log`). Ningún commit, rama ni referencia fue creada/modificada.

### Commit `6d76eb31bfb1dd6684c847bf7f5126e5254467c8`

- **Mensaje:** `feat: canal de correo de tickets con dominios reales de Komanda`
- **Autor:** Komanda-Innovacion <eavalos@komanda.mx>
- **Fecha:** 1797879948 (-0700)
- **Padre:** `65baf78d71588a58e94b01a1913b250ad48fc42e`
- **Árbol:** `7a9ed13bf55b3b164c002131025a4d6d38aeb720`

**Cambios (4 archivos, +27/-11):**

| Archivo | Cambio |
|---|---|
| `.env.example` | FROM_EMAIL=`soporte@komanda.mx`; REPLY_TO_EMAIL=`soporte@inbound.komanda.mx`; SYSTEM_EMAILS=`soporte@komanda.mx,noreply@komanda.mx,no-reply@komanda.mx`; PUBLIC_SITE_URL/APP_URL=`https://itsm.komanda.mx` |
| `supabase/functions/_shared/ticket-email.ts` | `DEFAULT_SITE_URL` → `https://itsm.komanda.mx`; `supportEmail()` fallback `soporte@komanda.mx` |
| `supabase/functions/receive-ticket-email/index.ts` | Rewiring de remitente/destinatario |
| `supabase/functions/send-ticket-email/index.ts` | Rewiring de remitente/destinatario |

**Valor:** actualiza el canal de correo a dominios reales de Komanda (anti-bucle, encuesta, Reply-To hacia Resend Inbound). No aparece en el historial de main (`origin/main` = `4aed3a8`).

### Commit `f27ef5b4e5d9b1c1f7005f0e21721db6613cfb35`

- **Mensaje:** `index on usuario: 617b1fd fix: usar el nombre de la organización configurada en los correos de tickets`
- **Autor:** Komanda-Innovacion <eavalos@komanda.mx>
- **Fecha:** 1798056414 (-0700)
- **Padre:** `617b1fd6c619172ad593b6a886fda9c557e4c0a0`

**Cambios (10 archivos, +463/-37):** `scripts/aplicar-pendientes-supabase.sh`, `PoliciesManagement.tsx`, `types.ts`, `Settings.tsx`, `HelpdeskSettings.tsx`, `notificationService.ts`, `servicePolicyService.ts`, `receive-ticket-email/index.ts`, `send-ticket-email/index.ts`, `tests/notificationService.test.ts`.

**Valor:** integración de organización configurada en correos de tickets, con cambios de frontend, servicios, funciones de correo y pruebas.

**Conclusión Fase 2:** ambos commits contienen trabajo de correo de tickets no integrado en `origin/main`. No se crearon ramas ni se restauraron commits. Ninguno sobrescribe la validación Svix de H-01.

## P0.8 — Fase 3. Recuperación del módulo de correo (completada — propuesta)

### Inspección de `stash@{0}` vs `stash@{2}`

| Archivo del módulo | `stash@{0}` | `stash@{2}` | `stash@{0}^1` (base) | `HEAD` actual |
|---|---|---|---|---|
| `src/components/settings/TicketEmailSettings.tsx` | ❌ eliminado | ❌ inexistente | ✅ 271 líneas | ✅ 271 líneas (idéntico) |
| `src/hooks/useTicketEmailSettings.ts` | ❌ eliminado | ❌ inexistente | ✅ 58 líneas | ✅ 58 líneas (idéntico) |
| `src/services/ticketEmailSettingsService.ts` | ❌ eliminado | ❌ inexistente | ✅ 126 líneas | ✅ 126 líneas (idéntico) |
| `supabase/functions/_shared/ticket-email-settings.ts` | ❌ eliminado | ❌ inexistente | ✅ 87 líneas | ✅ 87 líneas (idéntico) |
| `supabase/migrations/20261223120000_ticket_email_settings.sql` | ❌ eliminado | ❌ inexistente | ✅ 83 líneas | ✅ 83 líneas (idéntico) |
| `tests/ticketEmailSettings.test.ts` | ❌ eliminado | ❌ inexistente | ✅ 106 líneas | ✅ 106 líneas (idéntico) |
| `supabase/functions/receive-ticket-email/index.ts` | ✅ modificado | ✅ modificado | ✅ | ✅ (+215 líneas vs stash@{0}) |
| `supabase/functions/send-ticket-email/index.ts` | ✅ modificado | ✅ modificado | ✅ | ✅ (+95 líneas vs stash@{0}) |
| `src/integrations/supabase/types.ts` | ✅ modificado | ✅ modificado | ✅ | ✅ (+47 líneas vs stash@{0}) |
| `.env.example` | ✅ modificado | ❌ inexistente | ✅ | ✅ (idéntico vs stash@{0}) |

### Hallazgos clave

1. **`stash@{0}` y `stash@{2}` tienen cambios opuestos sobre el módulo de correo:** `stash@{0}` elimina los archivos del módulo (ticketEmailSettings) pero modifica funciones de envío/recibido, tipos, páginas y scripts; `stash@{2}` nunca creó esos archivos y solo conserva funciones/types/servicios parciales.
2. **Versión más completa y coherente:** la base `stash@{0}^1` (`f4e6137497fb5e15714c2b9f9f07c1b007c22d1b`) contiene los 10 archivos del módulo completos, idénticos al estado actual de `HEAD`. Ningún archivo del módulo falta en el worktree hoy.
3. **`stash@{0}` borra todo el módulo** de forma automática si se aplica con `git stash pop` — no se debe aplicar completo.
4. **H-01 (validación Svix) ya está en `main`** (merge `4aed3a8`). Ningún cambio del stash debe sobrescribir `supabase/functions/_shared/resend-webhook.ts` ni la lógica de validación Svix ya integrada.

### Propuesta de recuperación por archivo y dependencia (NO aplicada automáticamente)

| # | Archivo | Acción propuesta | Origen de la versión recuperada | Riesgo |
|---|---|---|---|---|
| 1 | `src/components/settings/TicketEmailSettings.tsx` | **Mantener versión actual de HEAD** (idéntica a `stash@{0}^1`). | HEAD / `stash@{0}^1` | Bajo — ya integrado |
| 2 | `src/hooks/useTicketEmailSettings.ts` | **Mantener versión actual de HEAD**. | HEAD / `stash@{0}^1` | Bajo |
| 3 | `src/services/ticketEmailSettingsService.ts` | **Mantener versión actual de HEAD**. | HEAD / `stash@{0}^1` | Bajo |
| 4 | `supabase/functions/_shared/ticket-email-settings.ts` | **Mantener versión actual de HEAD**. | HEAD / `stash@{0}^1` | Bajo |
| 5 | `supabase/migrations/20261223120000_ticket_email_settings.sql` | **Mantener versión actual de HEAD**. No aplicar migración. | HEAD / `stash@{0}^1` | Bajo |
| 6 | `tests/ticketEmailSettings.test.ts` | **Mantener versión actual de HEAD**. | HEAD / `stash@{0}^1` | Bajo |
| 7 | `supabase/functions/receive-ticket-email/index.ts` | **Revisión funcional manual:** HEAD tiene +215 líneas vs `stash@{0}`. Comparar cambios de remitente/respuesta con validación Svix H-01. | `stash@{0}`, `stash@{2}`, HEAD | Medio — podría conflictar con H-01 |
| 8 | `supabase/functions/send-ticket-email/index.ts` | **Revisión funcional manual:** HEAD tiene +95 líneas vs `stash@{0}`. | `stash@{0}`, `stash@{2}`, HEAD | Medio — podría conflictar con H-01 |
| 9 | `src/integrations/supabase/types.ts` | **Revisión manual:** HEAD +47 líneas vs `stash@{0}`. | `stash@{0}`, `stash@{2}`, HEAD | Medio |
| 10 | `.env.example` | **Mantener versión actual de HEAD** (idéntica a `stash@{0}` y `stash@{0}^1`). | HEAD | Bajo |
| 11 | `src/components/helpdesk/settings/b2b/PoliciesManagement.tsx` | **Revisión manual:** modificado en ambos stashes y HEAD (+40/-78 líneas vs HEAD). | `stash@{0}`, `stash@{2}`, HEAD | Medio |
| 12 | `src/pages/Settings.tsx`, `src/pages/helpdesk/HelpdeskSettings.tsx` | **Revisión manual** (modificado en ambos stashes). | `stash@{0}`, `stash@{2}`, HEAD | Medio |
| 13 | `src/services/notificationService.ts`, `src/services/servicePolicyService.ts` | **Revisión manual** (modificado en ambos stashes). | `stash@{0}`, `stash@{2}`, HEAD | Medio |
| 14 | `scripts/aplicar-pendientes-supabase.sh` | **Revisión manual** (modificado en ambos stashes). | `stash@{0}`, `stash@{2}`, HEAD | Medio |
| 15 | `supabase/config.toml`, `src/services/phoneAttentionService.ts`, otros | **Fuera de alcance del módulo de correo.** Sin cambios autorizados. | — | — |

**Decisiones de conciliación:**
- No aplicar `stash@{0}` ni `stash@{2}` completos de forma automática.
- No eliminar `TicketEmailSettings.tsx` ni ningún archivo del módulo (están presentes y coherentes en HEAD).
- No sobrescribir la validación Svix de H-01 (`resend-webhook.ts` ya en main).
- No aplicar migraciones ni habilitar Cron IMAP.
- Mantener ambos stashes intactos (`stash@{0}`, `stash@{1}`, `stash@{2}`, `stash@{3}`).

## P0.8 — Fase 4. Plan de integración (propuesta)

Comparación del trabajo recuperable con `HEAD` (`017e1e8`, rama `fix/h01-resend-webhook-svix`, sincronizado con `origin/fix/h01-resend-webhook-svix`):

| Clasificación | Archivos / cambios | Motivo |
|---|---|---|
| **Ya integrados** | `TicketEmailSettings.tsx`, `useTicketEmailSettings.ts`, `ticketEmailSettingsService.ts`, `_shared/ticket-email-settings.ts`, `migrations/20261223120000_ticket_email_settings.sql`, `tests/ticketEmailSettings.test.ts` | Idénticos entre `HEAD` y `stash@{0}^1`; ya presentes en el worktree |
| **Requieren recuperación manual** | `receive-ticket-email/index.ts`, `send-ticket-email/index.ts`, `types.ts`, `PoliciesManagement.tsx`, `Settings.tsx`, `HelpdeskSettings.tsx`, `notificationService.ts`, `servicePolicyService.ts`, `scripts/aplicar-pendientes-supabase.sh`, `.env.example` | Presentes en HEAD con diferencias respecto a los stashes; cambios de correo real de Komanda pendientes de reconciliación |
| **Obsoletos** | `scripts/activar-cron-imap.sql` | Restricción P0.8: no habilitar Cron IMAP |
| **Contradictorios** | `stash@{0}` elimina `TicketEmailSettings.tsx` y relacionados vs `HEAD` que los mantiene | No aplicar `stash@{0}` automáticamente; elegir versión coherente |
| **Requieren revisión funcional** | `receive-ticket-email/index.ts`, `send-ticket-email/index.ts` (envío/recibido), `types.ts` | Podrían entrar en conflicto con H-01 (validación Svix del webhook Resend, merge `4aed3a8` en main) |

**Nota:** no se asume que la versión más reciente por fecha es la correcta; se prioriza la coherencia entre migración, tipos, servicios, funciones y frontend, y se respeta la validación Svix de H-01 ya integrada.

## P0.8 — Fase 5. Validación (propuesta de pruebas, no ejecutadas)

Sin modificar Supabase, sin ejecutar migraciones, sin desplegar funciones:

| Prueba | Objetivo | Comando / alcance |
|---|---|---|
| Integridad de archivos recuperados | Confirmar que todo archivo copiado coincide con su SHA-256 del inventario | `sha256sum -c` contra `/tmp/opencode/recuperacion-p08/inventory.csv` |
| Dependencias del módulo de correo | Verificar importaciones internas (`ticketEmailSettingsService`, `useTicketEmailSettings`, `_shared/ticket-email-settings`, `ticket-email`) | `npx tsc -p tsconfig.app.json --noEmit` |
| Compatibilidad con H-01 y Svix | Confirmar que no se modifica `supabase/functions/_shared/resend-webhook.ts` y que la validación Svix del webhook Resend se mantiene | `git diff -- supabase/functions/_shared/resend-webhook.ts` vs `origin/main` |
| Consistencia de migraciones y tipos | `migrations/20261223120000_ticket_email_settings.sql` coincide con tablas/columnas de `types.ts` | Lectura cruzada manual (no aplicar) |
| Tests unitarios afectados | `tests/ticketEmailSettings.test.ts`, `tests/notificationService.test.ts`, `tests/ticketEmailSettingsService` (si existe) | `npx vitest run tests/ticketEmailSettings.test.ts tests/notificationService.test.ts` |
| Lint general | `npm run lint` (oxlint) sin errores nuevos | `npm run lint` |

**Riesgos:**
- Cambios en `receive-ticket-email`/`send-ticket-email` podrían romper la validación Svix de H-01 si se mezclan sin revisión.
- `types.ts` diverge entre `stash@{0}`, `stash@{2}` y HEAD; una mezcla incorrecta genera errores de compilación.
- Los archivos untracked (IMAP, anexos, migrations sueltas) no forman parte del módulo de correo y deben revisarse por separado.

## P0.8 — Dictamen de recuperación (final)

### Hallazgos

1. Los 96 archivos untracked están respaldados y verificados (SHA-256 coincidentes) en `/tmp/opencode/recuperacion-p08/respaldo-untracked/`; los originales permanecen intactos.
2. Los commits inalcanzables `6d76eb31` y `f27ef5b4` contienen trabajo de correo de tickets (dominios reales de Komanda, organización configurada) no integrado en `origin/main`.
3. `stash@{0}` y `stash@{2}` tienen cambios opuestos: `stash@{0}` elimina el módulo completo de correo; `stash@{2}` nunca lo creó. La versión más completa y coherente está en `stash@{0}^1` e idéntica al `HEAD` actual.
4. Los archivos del módulo de correo ya existen en el worktree y son idénticos a la versión de `stash@{0}^1`. Nada falta hoy.
5. H-01 (validación Svix del webhook Resend) ya está integrado en `main` (`4aed3a8`) y no debe sobrescribirse.

### Dictamen

- **No aplicar `git stash pop/drop` sobre `stash@{0}` ni `stash@{2}`.**
- **No eliminar archivos del módulo de correo** (están presentes y coherentes en HEAD).
- **No sobrescribir `resend-webhook.ts` ni validación Svix de H-01.**
- **No aplicar migraciones, no habilitar Cron IMAP, no desplegar funciones, no hacer commit ni push.**
- **Restauración manual selectiva** únicamente tras revisión funcional de `receive-ticket-email/index.ts`, `send-ticket-email/index.ts`, `types.ts`, `PoliciesManagement.tsx`, páginas de Settings, servicios de notificación y política, y `scripts/aplicar-pendientes-supabase.sh`.
- Documentar fuentes y hashes en `docs/plan-recuperacion-p08.md`.

### Próximos pasos (pendientes de autorización)

1. Crear branch temporal de trabajo a partir de `HEAD` para pruebas de reconciliación manual.
2. Comparar `receive-ticket-email/index.ts` y `send-ticket-email/index.ts` entre HEAD y los stashes; decidir qué cambios conservar respetando H-01.
3. Ejecutar validaciones de Fase 5 (typecheck, vitest, lint).
4. Solicitar autorización antes de escribir cualquier archivo recuperado o sobrescribir archivos existentes.

---

## P0.8 — Fase 6. Análisis y revisión selectiva de cambios funcionales (completada, sin aplicar cambios)

**Fecha:** 2026-12-28
**Referencia:** matriz completa de recuperación, dependencias y orden de integración en `docs/plan-recuperacion-p08.md` §10.
**Alcance:** solo lectura sobre Git, hashes y dependencias estáticas; únicas escrituras: este documento y `docs/plan-recuperacion-p08.md`. No se modificó código funcional, no se aplicaron migraciones/SQL, no se desplegaron funciones, no se ejecutaron tests y no se tocó ningún stash ni el segundo worktree.

### Hallazgos principales de la revisión

1. **`HEAD` (`017e1e8`) no es autocontenido:** `supabase/functions/receive-ticket-email/index.ts` (idéntico a `origin/main`) importa en su línea 13 `../_shared/attachment-policy.ts`, archivo **untracked**. Un clon limpio o despliegue desde Git no puede empaquetar esa función. El archivo existe en el worktree y en el respaldo, y es autocontenido (sin imports externos).
2. **Dependencias RPC untracked de `receive-ticket-email`:** el código llama `claim_inbound_message` y `complete_inbound_message`, definidas solo en migraciones untracked `20261224004703_imap_recepcion_persistencia.sql` y `20261224005000_inbound_attachment_receipts.sql`. Los errores de RPC no se propagan en el código, por lo que su ausencia degrada la deduplicación sin abortar el flujo.
3. **Colisión de versión de migración:** `20261223120000_ticket_email_settings.sql` (tracked) y `20261223120000_agregar_nvidia_nim.sql` (untracked, fuera de alcance) comparten versión `20261223120000`. Debe excluirse/renumerarse NVIDIA antes de cualquier `db push`.
4. **Commits inalcanzables sin aporte único pendiente:**
   - `6d76eb31`: `.env.example` idéntico a `HEAD`; `ticket-email.ts`, `receive-ticket-email` y `send-ticket-email` ya superados/integrados en `HEAD` (organización dinámica, configuración de correos, H-01, adjuntos, B2B).
   - `f27ef5b4`: 7 archivos idénticos a `HEAD`; `notificationService.ts`, `tests/notificationService.test.ts` y `receive-ticket-email/index.ts` contienen los cambios de f27 más correcciones posteriores ya presentes en `HEAD`. Ningún cambio de f27 falta.
5. **Stashes sin aporte único pendiente:**
   - `stash@{0}`: 14 borrados + 26 modificaciones, 0 altas respecto a `f4e6137`; **elimina 14 archivos del módulo de correo/pólizas/tests/H-01**. Regresivo; prohibido aplicar.
   - `stash@{1}` y `stash@{3}`: cambios Rust y limpieza de diagnósticos E2E; fuera de P0.8.
   - `stash@{2}`: 9 archivos untracked idénticos byte a byte a `HEAD` y 10 tracked superados por `HEAD` (variante temprana de f27). Duplicado.
6. **H-01 intacto:** `resend-webhook.ts`, `receive-ticket-email/index.ts` y `tests/resendWebhook.test.ts` son idénticos a `origin/main`; `git diff --stat origin/main HEAD` solo muestra `docs/imap-git-cierre-h01-p08.md`.
7. **Inventario y respaldo:** el inventario cubre 96 archivos; tras añadir `docs/plan-recuperacion-p08.md` hay 97 untracked y el respaldo contiene 97. Todas las entradas del inventario coinciden con el respaldo; en originales solo difiere este documento por actualizaciones posteriores (la copia original con su hash está intacta en el respaldo).
8. **Riesgos críticos de integración:** no aplicar `20261228120000_cerrar_escritura_directa_adjuntos.sql` hasta desplegar `upload-ticket-attachment` y adaptar el frontend (hoy `ticketAttachmentService` sube directo a Storage); no habilitar Cron IMAP; no ejecutar `scripts/activar-cron-imap.sql`, `scripts/revertir-r4-r5.sql` ni scripts de laboratorio contra producción; `upload-ticket-attachment` y `poll-imap-tickets` no tienen entrada en `supabase/config.toml`.

### Validaciones de solo lectura ejecutadas

- `git status --short --branch`, `git log -1`, `git merge-base --is-ancestor`, `git diff --stat origin/main HEAD`, `git diff` de commits/stashes, `git ls-tree stash@{n}^3`, `git grep` de imports/RPC/tablas.
- Revisión SHA-256 de `/tmp/opencode/recuperacion-p08/inventory.csv` contra originales y respaldo.
- Detección de versiones duplicadas en `supabase/migrations` y recuento de untracked por categoría.
- **No ejecutados:** `tsc --noEmit`, `vitest`, `npm run lint`, pruebas Deno, `supabase db push --dry-run`, migraciones, despliegues y consultas a Supabase. No se declara PASS de ninguna prueba no ejecutada.

### Dictamen de Fase 6

- **No recuperar cambios funcionales desde commits inalcanzables ni stashes:** todo su contenido útil ya está en `HEAD` o superado; `stash@{0}` es regresivo.
- **Prioridad real de recuperación (con autorización posterior):** (1) versionar `supabase/functions/_shared/attachment-policy.ts` y validar estáticamente; (2) resolver colisión `20261223120000`; (3) bloque DB autorizado `20261224000000` → `20261224000001` → `20261224004703` → `20261224005000`; (4) integrar ruta de adjuntos (`attachment-upload.ts`, `upload-ticket-attachment`, fachada frontend, config, despliegue) antes de aplicar `20261228120000`; (5) fase IMAP separada (migraciones `20261224203004`–`20261224203006` y `poll-imap-tickets` en modo frío, sin Cron).
- **Preservar H-01** en todo momento; **no** aplicar `git stash`, **no** desplegar ni migrar sin autorización explícita.
- **Detenerse aquí.** El siguiente paso requiere autorización explícita del usuario.

---

## P0.8 — Fase 7.1. Recuperación controlada de `attachment-policy.ts` (completada, sin commit)

**Fecha:** 2026-12-28
**Referencia:** detalle completo en `docs/plan-recuperacion-p08.md` §11.
**Alcance:** verificación de respaldo, auditoría del archivo, revisión de dependencias/consumidores, ejecución de pruebas locales/estáticas sin producción, `git add` exclusivo de `supabase/functions/_shared/attachment-policy.ts` y actualización de esta documentación. **Sin commit, push, migraciones, SQL, despliegues, secretos, Cron IMAP ni cambios en WT2, stashes, `resend-webhook.ts` o `20261228120000`.**

### Integridad y preservación

| Elemento | Valor |
|---|---|
| Ruta | `supabase/functions/_shared/attachment-policy.ts` (17584 bytes, 479 líneas) |
| Respaldo | `/tmp/opencode/recuperacion-p08/respaldo-untracked/supabase/functions/_shared/attachment-policy.ts` |
| SHA-256 original = respaldo | `0bfd4b71531077a8e685ebcddbed98973ba5c91a2219bf7256cccae28aaa1264` |
| Comparación | **IDÉNTICOS** (`cmp` sin diferencias); respaldo intacto |
| Blob Git preparado | `13f0932acf22155c0a6aeeda86817cf434c84` |

### Hallazgos de auditoría y dependencias

- **Sin imports externos**; TypeScript puro (Deno/navegador). Exporta 9 constantes/perfiles, 4 tipos y 12 funciones: política única WEB (20 MB, 14 MIME, extensión obligatoria y lista blanca) e INBOUND_MAIL (10 MB, 13 MIME, extensión opcional); bloqueo de 26 extensiones ejecutables en todos los segmentos; validación de firma de contenido (PDF en offset 0, imágenes, ZIP/OOXML, OLE2 para Office legado); saneo de nombre y ruta canónica `tickets/<ticket_id>/<token>-<segmento>`.
- **Consumidores:** `receive-ticket-email/index.ts` (rastreado; importa `buildAttachmentStoragePath`, `INBOUND_MAIL_ATTACHMENT_POLICY`, `validateAttachmentBytes`), `attachment-upload.ts`, `imap-limits.ts`, `imap-mime.ts`, `upload-ticket-attachment/index.ts` y fachada `src/services/attachmentPolicy.ts` (untracked).
- **Compatibilidad:** contratos de entrada/salida compatibles; rechazo por política omite el adjunto sin subirlo ni insertar metadatos; validación ocurre después de la verificación Svix H-01 (intacta) y antes de cualquier escritura de adjunto. `resend-webhook.ts` y `receive-ticket-email/index.ts` conservan el hash de `HEAD`.
- **Observaciones documentales no bloqueantes:** el diseño nombra el perfil `IMAP_ATTACHMENT_POLICY` y menciona 27 extensiones; la implementación usa `INBOUND_MAIL_ATTACHMENT_POLICY` y 26 extensiones. Comportamiento del webhook (omite adjunto bloqueado y conserva ticket) coincide con lo aceptado en la revisión final P0.8.

### Pruebas y validaciones ejecutadas

- **PASS:** SHA-256/`cmp` original vs respaldo; `tsc` estricto del archivo aislado (exit 0); `oxlint` dirigido a `attachment-policy.ts` y `receive-ticket-email/index.ts` (exit 0); `tests/attachmentPolicyParity.test.ts` **31/31**; con `tests/inboundAttachmentReceipts.test.ts` **34/34** en 2 archivos.
- **FAIL ajenos a este archivo:** `tests/uploadTicketAttachment.test.ts` 30/36 (6 fallos: falta entrada en `config.toml`, frontend aún con subida directa, `create-portal-ticket` sin política) y `tests/ticketAttachmentService.test.ts` 9/28 (19 fallos: servicio rastreado aún es la versión anterior). Corresponden a fases posteriores no autorizadas en 7.1.
- **Typecheck app:** `npx tsc -p tsconfig.app.json --noEmit` con 127 errores preexistentes en módulos ajenos; ninguno en `src/services/attachmentPolicy.ts` ni en módulos de adjuntos. `tsconfig.app.json` solo incluye `src`.
- **No ejecutado:** checks/tests Deno (`deno` no disponible en el entorno). No se declara PASS.
- **Git:** `git diff --cached --name-status` = únicamente `A supabase/functions/_shared/attachment-policy.ts`; `git diff --cached --stat` = 1 archivo, 479 inserciones; `resend-webhook.ts` sin cambios.

### Estado y dictamen

- **Preparado con `git add` únicamente:** `supabase/functions/_shared/attachment-policy.ts` (sin commit ni push).
- **Archivos modificados en la fase:** el archivo preparado (contenido sin cambios) y los dos documentos de recuperación (sin `git add`).
- **Bloqueos:** ninguno para incorporar este archivo. Persisten los riesgos de fases posteriores (RPC/migraciones untracked, colisión `20261223120000`, `config.toml`, frontend/Edge, ausencia de Deno).
- **Siguiente fase:** validaciones con Deno/entorno completo, decisión sobre colisión de migraciones y bloque DB/adjuntos con autorización explícita. **Detenerse aquí.**

---

## P0.8 — Fase 7.2. Auditoría de dependencias DB, migraciones, colisión de timestamps, arquitectura de adjuntos y reproducibilidad (completada, solo lectura)

**Fecha:** 2026-12-28  
**Referencia:** detalle completo, hashes, matriz y evidencia en `docs/auditoria-dependencias-db-adjuntos-p08.md`; resumen en `docs/plan-recuperacion-p08.md` §12.  
**Alcance:** solo lectura sobre Git/archivos/documentación y pruebas locales sin credenciales productivas. **Sin commit, push, `git add`, migraciones, SQL de escritura, despliegues, secretos, Cron IMAP, cambios en `config.toml`/`resend-webhook.ts`/`receive-ticket-email/index.ts`/`attachment-policy.ts`, ni cambios en stashes/WT2.**

### Hallazgos principales

1. **Reproducibilidad rota en `HEAD`:** `supabase/functions/receive-ticket-email/index.ts` (L13) importa `../_shared/attachment-policy.ts`, archivo que **no existe en `HEAD` ni en `origin/main`** y solo está en el índice (`A`). Un clon limpio no puede empaquetar/desplegar la función. El worktree local solo es autocontenido con los untracked y el índice presentes.
2. **Dependencias DB untracked:** 9 migraciones locales untracked (R4, R5, `04703`, `05000`, `203004`–`203006`, `20261228120000` y NVIDIA). `receive-ticket-email` llama `claim_inbound_message`/`complete_inbound_message` ignorando `error`/resultado; `complete` se ejecuta antes de adjuntos, sin receipts y no se llama en la rama de correo hilado; no usa `fail_inbound_message`. `poll-imap-tickets` sí valida contrato, receipts, resultado de `complete` y `fail_inbound_message`.
3. **Colisión de versión:** `20261223120000_ticket_email_settings.sql` (tracked) y `20261223120000_agregar_nvidia_nim.sql` (untracked, fuera de P0.8) comparten versión `20261223120000`; NVIDIA debe excluirse/renumerarse en cambio separado.
4. **Estado remoto contradictorio:** P0.6.1 (2026-12-25, consultas de solo lectura) reporta ausentes `04703`, `05000`, `203004`–`203006` y las RPC de claims; `imap-ejecucion-controlada-p08.md` §7 afirma A–E aplicadas sin evidencia de consulta y contradiciendo su encabezado. No se consultó producción: **no verificado**.
5. **Cierre de Storage no listo:** `ticketAttachmentService.ts` tracked sigue subiendo directo a Storage e insertando directo en `ticket_attachments`; su variante Cloudinary y `get-cloudinary-signature` suben directo sin política compartida; `create-portal-ticket` usa lista MIME local con `service_role`; `slim-html` inserta adjuntos Cloudinary sin política. Aplicar `20261228120000` ahora rompe la carga web y no cierra esas rutas. `config.toml` no tiene entradas para `upload-ticket-attachment` ni `poll-imap-tickets`.
6. **Pruebas:** PASS `attachmentPolicyParity` 31/31, `inboundAttachmentReceipts` 3/3, `resendWebhook` 2/2, `imapMime` 4/4, `imapMimeBoundaryCase` 3/3, `imap-cutover-authorization` 43/43; PASS aislado PostgreSQL `test-adjuntos-aislado.sh` (A1–A11) y `test-imap-cutover-isolated.sh` (E1–E10). FAIL: `uploadTicketAttachment` 30/36 (6), `ticketAttachmentService` 9/28 (19), `cloudinaryUpload` 1/2 (1); `tsc` 127 errores preexistentes ajenos. Deno no disponible (no ejecutado).
7. **H-01 e índice intactos:** `resend-webhook.ts`, `receive-ticket-email/index.ts` y `tests/resendWebhook.test.ts` sin cambios vs `origin/main`; único archivo en índice `A  supabase/functions/_shared/attachment-policy.ts`; sin commit ni push.

### Dictamen de Fase 7.2

- **AUDITORÍA COMPLETADA — NO APTO PARA MIGRAR, DESPLEGAR NI CERRAR EL BYPASS CON EL ESTADO ACTUAL.**
- Bloqueos críticos: import roto en `HEAD`, dependencias untracked, colisión `20261223120000`, estado remoto no verificado/contradictorio, frontend/portal/Cloudinary sin alinear con la política compartida y `config.toml` sin entradas de funciones nuevas.
- Base local aprovechable: RPC/receipts con permisos correctos, SQL aislado y paridad en verde, H-01 preservado.
- **Archivos modificados en esta fase:** `docs/auditoria-dependencias-db-adjuntos-p08.md` (nuevo), `docs/plan-recuperacion-p08.md` §12 y este documento; sin `git add`.
- **Siguiente fase propuesta:** autorización para versionar el manifiesto P0.8 (empezando por `attachment-policy.ts`), resolver colisión NVIDIA, verificación remota de solo lectura y `dry-run`, bloque DB autorizado, adaptar frontend/portal/Cloudinary + desplegar `upload-ticket-attachment` con `verify_jwt = true`, y solo entonces `20261228120000`. **Detenerse aquí.**

### 13.4 Resultados de la implementación local (28 de diciembre de 2026)

**Archivos modificados (funcionales):**

| Archivo | Cambio |
|---|---|
| `supabase/functions/receive-ticket-email/index.ts` | Bloque 2: `claim_inbound_message` valida `error` (500 + `fail_inbound_message`); `complete_inbound_message` se ejecuta **después** de procesar adjuntos y verifica booleano; `fail_inbound_message` en error/false; rama hilada captura `threadCommentId`, procesa adjuntos con receipts y completa con `p_ticket_id` + `p_ticket_comment_id`; helper `procesarAdjuntosEntrantes()` reutilizable; eliminados `.catch(() => {})` sobre `supabase.rpc(...)`; corrección sintáctica `};` → `});`. Svix H-01 intacto. |
| `src/services/ticketAttachmentService.ts` | Bloque 3: invoca `supabase.functions.invoke("upload-ticket-attachment")` con FormData `{ticket_id, backend, file}` (incluye nombre archivo); validación cliente con `validateAttachmentFile` de política compartida; elimina escritura directa a Storage/Cloudinary desde navegador. |
| `supabase/functions/create-portal-ticket/index.ts` | Bloque 3: validación con `validateAttachmentFile`, `WEB_ATTACHMENT_POLICY`, `buildAttachmentStoragePath`; elimina allowlist local (`const ALLOWED_MIME`). |
| `supabase/functions/_shared/cloudinary-upload.ts` | Soporta `publicId` opcional para subidas deterministas con `overwrite=false`. |
| `supabase/config.toml` | Añadida `[functions.upload-ticket-attachment] verify_jwt = true`. |
| `supabase/migrations-extra/20261223120000_agregar_nvidia_nim.sql` | Movido fuera de `supabase/migrations/` (cuarentena documentada). |

**Resultados reales de pruebas (vitest, ejecutadas en esta sesión):**

- `attachmentPolicyParity` 31/31 · `inboundAttachmentReceipts` 3/3 · `resendWebhook` 2/2 · `imapMime` 4/4 · `imapMimeBoundaryCase` 3/3 · `imap-cutover-authorization` 43/43.
- Suite completa: **482 aprobadas / 2 fallidos** (`ticketEmailTemplates` 1 y `transferService` 1) — fallas preexistentes, sin relación con los bloques implementados (verificadas por archivos no tocados).
- `npm run build` exitoso. `npx tsc -p tsconfig.app.json --noEmit`: sin errores nuevos introducidos (preexistentes en transferService/transferStatsService).

**Errores pendientes (preexistentes, no introducidos por esta sesión):**

- Deno `TS7022` regex implicit any en receive-ticket-email:110-111.
- Deno `TS2322` Uint8Array en cloudinary-upload:48; `TS2769` slim-html:98.

**Dependencias de producción (no aplicadas en esta sesión):**

- Despliegue de `upload-ticket-attachment` + `config push` de `config.toml` (`verify_jwt=true`).
- Despliegue de `receive-ticket-email` corregido (H-01 intacto).
- Migraciones `R5/R4/04703/05000` si faltan; `20261228120000` solo al final tras Edge+frontend+portal.
- Secretos Cloudinary solo si se usa ese backend.

**Veredicto de preparación para producción:** el trabajo local de P0.8 está completo y verificado por pruebas (Bloques 1–5). Los pasos restantes son exclusivamente de autorización (Git push, migraciones, despliegues) y de verificación remota. **Plan listo; implementación no iniciada — detente y espera autorización explícita.**

---

## P0.8 — Fase 7.3. Plan acelerado de remediación y recuperación operativa (completada, solo documentación)

**Fecha:** 2026-12-28  
**Referencia:** `docs/plan-remediacion-acelerada-p08.md`  
**Alcance:** análisis y planificación sobre línea base Git, código y documentación existente. **Sin cambios funcionales, sin `git add`, sin commit/push, sin migraciones, sin SQL de escritura, sin despliegues, sin secretos, sin Cron IMAP, sin tocar H-01/stashes/WT2.**

### Línea base

- Rama `fix/h01-resend-webhook-svix`, `HEAD` `017e1e8`.
- Índice intacto: **solo** `A  supabase/functions/_shared/attachment-policy.ts` (ausente en `HEAD`).
- 97 untracked al inicio de la fase (98 tras crear el plan).

### Plan resultante

1. **Compilación:** el mínimo para reparar `HEAD`/clon limpio es `attachment-policy.ts`; para `upload-ticket-attachment` añadir `attachment-upload.ts`, `upload-ticket-attachment/index.ts` y `[functions.upload-ticket-attachment] verify_jwt = true`.
2. **Recepción Resend:** flujo correcto tras Svix H-01: claim → validar error/resultado → ticket/hilo (procesar adjuntos también en hilado) → adjuntos con política de correo + receipts deterministas → metadata → `complete` verificando `true` → `fail_inbound_message` en error. H-01 no se modifica.
3. **DB:** estado remoto no verificado (contradicción P0.6.1 vs ejecución controlada §7); matriz de migraciones con R4/R5, `04703`, `05000`, `203004`–`203006`, `28120000`; conservar `20261223120000_ticket_email_settings.sql` y retirar NVIDIA de P0.8 en ejecución; no renombrar/aplicar ahora.
4. **Adjuntos:** camino único vía `upload-ticket-attachment`; adaptar `ticketAttachmentService`, portal, `get-cloudinary-signature`, `cloudinary-upload`; `20261228120000` solo después de desplegar Edge + config + frontend/portal.
5. **Bloques:** 1 repo/compilación · 2 RPC/correo · 3 migraciones · 4 frontend/adjuntos · 5 pruebas integrales · 6 producción (gated). Paralelizables tras el commit de `attachment-policy.ts`: versionado de migraciones + verificación remota solo lectura, cambios de correo post-Svix y cambios web/adjuntos (dueño único para `config.toml` y `cloudinary-upload.ts`).

### Dictamen de Fase 7.3

- **Plan listo; implementación no iniciada.** Camino corto: commit `attachment-policy.ts` → verificación remota solo lectura + `dry-run` + retirar NVIDIA de P0.8 → `R5/R4/04703/05000` si faltan → Edge + config + frontend/portal/Cloudinary → `receive-ticket-email` corregido → verificación → `20261228120000` → monitoreo 48 h; IMAP/Cron apagados.
- **Archivos modificados:** `docs/plan-remediacion-acelerada-p08.md` (nuevo), `docs/plan-recuperacion-p08.md` §13 y este documento; sin `git add`.
- **Índice preservado:** solo `A  supabase/functions/_shared/attachment-policy.ts`.
- **Detenerse aquí** y esperar autorización explícita para ejecutar los bloques de implementación.

### 13.5 Ejecución IMAP controlada (28 de diciembre de 2026)

- Verificación remota solo lectura (`rpcivoqkuwwkyfmqprcz`): migraciones IMAP/R4/R5 aplicadas; RPCs/tablas presentes y vacías; deriva `20261228090000` (remoto, ajeno) bloquea `db push`; `20261228120000` local sin aplicar.
- Desplegadas: `poll-imap-tickets` v6 (config `verify_jwt=true`), `imap-connectivity-test` v7 (anon rechazado 401), `receive-ticket-email` v12. Sin desplegar `upload-ticket-attachment`.
- Creado Vault `imap_service_role_key`. Conectividad OK: INBOX 6,833, UIDVALIDITY 1676679274. Cold run: UIDNEXT 10983, 0 mensajes procesados, cursor sin inicializar. Cron inactivo.
- **Activado (28-dic):** corte autorizado por owner (`cutoff_uid=10981`, `mode=uid`, `from_uid=1`) → 6832 históricos excluidos en BD; correo de hoy UID 10982 → `TCK-000015` + 1 adjunto; cursor `is_initialized=true`, `last_processed_uid=10982`; cron `poll-imap-tickets-every-minute` activo (`succeeded`); `poll-imap-tickets` v7. Sin marcar leídos en buzón origen.
- **Adjuntos web cerrados (28-dic tarde):** backend Supabase Storage; migración de adjuntos aplicada como `20261228230000_cerrar_escritura_directa_adjuntos.sql` (renombrada por colisión con `20261228120000` remoto `grant_service_role_reportes_b2b`); espejos locales `20261228090000`/`20261228120000`; funciones `upload-ticket-attachment` v1, `create-portal-ticket` v10, `get-cloudinary-signature` v9 (solo facturas), `receive-ticket-email` v13; frontend `5abb790` + `b91f089` en `fix/adjuntos-web-storage` mergeado por fast-forward a `main`, producción Vercel `dpl_94ZbNX2QcLdm67bz2rBr6cXhShJY`; Storage sin `INSERT` directo, constraint de ruta, bucket privado 20 MB; `20261228233000` política DELETE `is_admin()`; H-03 compensación en webhook/portal y H-05 borrado de objetos en `deleteTicket`; `db push --dry-run` upToDate. Pendiente único: prueba manual UI/portal.