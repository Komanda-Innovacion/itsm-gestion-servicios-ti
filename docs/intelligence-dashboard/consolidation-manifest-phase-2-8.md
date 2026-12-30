# Manifiesto de consolidación — Komanda Intelligence Dashboard (Fase 2.8)

**Estado:** inventario local reproducible preparado para revisión y aprobación futura de commit. **No se creó commit, no se hizo stage y el parche no se aplicó al working tree.**
**Rama:** `feature/komanda-intelligence-dashboard`
**HEAD base:** `304dff12c8bdd43615f53929976678d714fbf5a9` (`304dff1`)
**Fecha:** 2026-12-29 / 2026-12-30 (UTC)

> **Distinción importante (F-27-01):**
> - **HEAD base `304dff1`:** contiene la migración base `20261229180000_customer_experience_intelligence.sql` y una versión anterior de `20261229210000_customer_experience_privacy_versioning.sql`, pero **no** contiene las correcciones locales de Fases 2.4–2.6 ni los ajustes documentales/código de Fases 2.7–2.8.
> - **Cambios locales:** 32 archivos listados abajo (16 trackeados modificados + 16 no rastreados), todos ellos del perímetro Intelligence Dashboard.
> - **Artefacto preparado:** parche local fuera del repositorio (ver sección 3) verificado contra una copia temporal de `HEAD`; no aplicado al working tree ni a ningún entorno remoto.
> - **Commit futuro:** aún no creado; requiere revisión/aprobación explícita.

---

## 1. Resumen del conjunto

| Clasificación | Cantidad | Detalle |
| --- | --- | --- |
| Código Edge / shared / script local | 8 | `customer-experience.ts`, `sanitizacion-ia.ts`, `cors.ts`, `edge-auth.ts`, `telemetria.ts`, `process-customer-interaction/index.ts`, `intelligence-copilot/index.ts`, `scripts/vercel-csp-staging.mjs` |
| Migraciones | 1 modificada | `20261229210000_customer_experience_privacy_versioning.sql` (base `20261229180000` ya está en HEAD y no cambia) |
| Pruebas | 9 archivos | `tests/sanitizacionIA.test.ts`, `tests/customerExperiencePrivacyVersioning.test.ts`, `tests/cors.test.ts`, `tests/vercelCspStaging.test.ts`, `tests/sql/customer-experience/README.md` y 4 escenarios SQL |
| Documentación / auditoría | 14 | docs de arquitectura/modelo/seguridad/despliegue/testing/runbook/requirements, informe 2.3 preexistente local, informes 2.4–2.7 y matriz de validación |
| Configuración de producción (`vercel.json`) | 0 modificados | Se conserva intacto; la CSP de staging se genera localmente con script |
| Archivos temporales / no relacionados | 0 incluidos | Excluidos explícitamente (ver sección 5) |

> Nota de conteo: el total de 32 archivos del parche se compone de 16 trackeados modificados + 16 no rastreados (8 código/script + 1 migración + 9 pruebas + 14 documentación).

---

## 2. Inventario de archivos, origen y SHA-256

Hash calculado sobre el contenido actual del working tree (Fase 2.8, antes de crear este manifiesto y el informe de auditoría 2.8, que son artefactos de auditoría excluidos del parche):

| Archivo | Categoría | Fase de origen | SHA-256 |
| --- | --- | --- | --- |
| `docs/intelligence-dashboard/architecture.md` | D. Documentación | 2.4 | `e87793e936ec0214b9d3ab40a0bbb091ad8f1185567b8b4b5228dd310e159bce` |
| `docs/intelligence-dashboard/data-model.md` | D. Documentación | 2.4 | `11efae4d4dff2932e4f3955fc9b59bc212e9cca47160542d876c90665faea874` |
| `docs/intelligence-dashboard/deployment.md` | D. Documentación | 2.4 / 2.8 (modelo IA) | `fc50bce12dc0ff7c781abbdc11d9c2e5584c7d3dda6710f830be79db5ccb0dc6` |
| `docs/intelligence-dashboard/privacy-pseudonymization-proposal.md` | D. Documentación | 2.4 | `d776c605f8633a1c028e4465dcfd987fe177c6c4fa2a9575bc7c261044cf5930` |
| `docs/intelligence-dashboard/privacy-security-audit-phase-2-3.md` | D. Documentación/auditoría | 2.3 (preexistente local) | `3b9955b002121a9b214e03c36329a27bd61d6c3335ab23dd01b5cf3986ce182b` |
| `docs/intelligence-dashboard/privacy-security-audit-phase-2-4.md` | D. Documentación/auditoría | 2.4 | `0642d98f28bfd06834813b8b1964e1bff9b2ea9c14960d5f0dc8ba7bb72917c9` |
| `docs/intelligence-dashboard/privacy-security-audit-phase-2-5.md` | D. Documentación/auditoría | 2.5 | `e1edb1ca6444876924e053a840a9d62bd0c176acb720db16f4270efe5ada7821` |
| `docs/intelligence-dashboard/privacy-security-audit-phase-2-6.md` | D. Documentación/auditoría | 2.6 | `987fd645a552946982781adc9bf6c3a63e820c06d357a95d668eccc36cf904a7` |
| `docs/intelligence-dashboard/security-and-privacy.md` | D. Documentación | 2.4 / 2.6 / 2.8 (CORS/CSP) | `8795cb9fb1cfce4af5f5b50d6182545e8826c3b109e612d01e7dc375b94f4216` |
| `docs/intelligence-dashboard/staging-deployment-runbook.md` | D. Documentación | 2.4 / 2.7 / 2.8 | `8ec13c86cf9e7c99e402e7d66783414419fc207efdfa20ba76fc8801adef6a42` |
| `docs/intelligence-dashboard/staging-readiness-audit-phase-2-7.md` | D. Documentación/auditoría | 2.7 | `8da8e3d2f78614b636f174fac300a7293866a954cdd225a041125dce46cfb3d9` |
| `docs/intelligence-dashboard/staging-requirements.md` | D. Documentación | 2.8 (referencia commit) | `74f4bc9c0959cc10c6d1104d119521dd8413a7dc7a30dad9103926e4d1c3c8a4` |
| `docs/intelligence-dashboard/staging-validation-matrix.md` | D. Documentación | 2.7 / 2.8 (INF-10/11) | `61fd74e7b468abb044f12e97000b870eae4a7d02777c44c31b94aa5cf7df03f1` |
| `docs/intelligence-dashboard/testing.md` | D. Documentación | 2.4 / 2.6 / 2.8 | `932900cc982e287298d943e5f69da99176c365755b3864eb7f322944df3fedc3` |
| `scripts/vercel-csp-staging.mjs` | E. Script/config local | 2.8 (F-27-03) | `88d3cd8f11458f94572ac5a44adbbadf8ea71c0f3c8495b4e0b3b9d8156c6fc1` |
| `supabase/functions/_shared/cors.ts` | A. Código | 2.8 (F-27-04) | `36d1a4c598a3c7efcf5a7ffaa2261d7eede15c097e90d6d63ba1a9ce2f2e6e5c` |
| `supabase/functions/_shared/customer-experience.ts` | A. Código | 2.4 | `31b31f7235e87a81509cc5d82ffcf44533296fdd02b6ef110a57cdc556a9a8d8` |
| `supabase/functions/_shared/edge-auth.ts` | A. Código | 2.8 (F-27-07) | `abc508d81d8287bb45cff978e49c1e6525978768e6ada6e633ae3987c5290228` |
| `supabase/functions/_shared/sanitizacion-ia.ts` | A. Código | 2.4 | `394d24193aec9955a8fc21e450d5d2ca43faf79d6b5d8f1e4733d2da6125b0a2` |
| `supabase/functions/_shared/telemetria.ts` | A. Código | 2.8 (F-27-07) | `bef682fad900089d8a6505ede5b352d2d1442a2848ef2d9f898461187518dab3` |
| `supabase/functions/intelligence-copilot/index.ts` | A. Código | 2.8 (F-27-04 CORS) | `0132ad9da547879ed7d49faea0a58fd2c5e4393e74adaa3a2cefe7fbb0975323` |
| `supabase/functions/process-customer-interaction/index.ts` | A. Código | 2.8 (F-27-04 CORS) | `b18f8d6a1b0ab27a86d7b9c95aee1d9d8ad9f6863b73f2fa8a675976f51fddb4` |
| `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql` | B. Migración | 2.4 / 2.5 / 2.6 | `764d7159bd1ef4905ffba274c760d5eb26bb1d03dde489ad06b99dcc1aefe4c5` |
| `tests/cors.test.ts` | C. Pruebas | 2.8 (F-27-04) | `e1afc2ff775abab3deffc6eb9ccd929f5d7cfc1e4ef66d36a13c5ae075acc6cd` |
| `tests/customerExperiencePrivacyVersioning.test.ts` | C. Pruebas | 2.4 / 2.6 | `acdc7d598ef1fdcaee4c35b0b593ebe3ede804990bb3754a1a93f133f3b0b1bc` |
| `tests/sanitizacionIA.test.ts` | C. Pruebas | 2.4 | `1ec64817960b91e0f7e53c2cdcce1ac764049962c269269b32f8eb27584182d0` |
| `tests/sql/customer-experience/README.md` | C. Pruebas | 2.4 / 2.6 | `02a706126991fa4ed0afaa98c9c888c7463d60e531de507a81ec99fc778a5a89` |
| `tests/sql/customer-experience/escenarios_alertas_h25_01.sql` | C. Pruebas | 2.6 | `a97bfe626c2b952aeb3296b5fe8a5e523c021f02a8742cfb826bcb7986b9af07` |
| `tests/sql/customer-experience/escenarios_concurrencia_h23_06.sql` | C. Pruebas | 2.4 | `7688dafe3c59be7f491031fd40b9ae069418d2a61f681466f618046f9483d975` |
| `tests/sql/customer-experience/escenarios_permisos_h25_02.sql` | C. Pruebas | 2.6 | `360e7a9fccefddbb71e4a6e5ef84a1600a187b9fec5247c91280ec079c15a5e4` |
| `tests/sql/customer-experience/escenarios_versionado_h23_01.sql` | C. Pruebas | 2.4 | `2eb65c7ec206b6b3b36c00b26eb6e279b33ba986f94f3c7e738d417ea5b09700` |
| `tests/vercelCspStaging.test.ts` | C. Pruebas | 2.8 (F-27-03) | `0a2b8b882d2634b39cb84f725cd22824183686e40d4f34e1acfc8a46bfdbbbbd` |

---

## 3. Artefacto reproducible preparado (parche local)

| Dato | Valor |
| --- | --- |
| Ruta local (fuera del repositorio) | `/tmp/opencode/phase-2-8/komanda-intelligence-dashboard-phase-2-8.patch` |
| Tamaño | 407 611 bytes |
| Líneas | 6 137 |
| Archivos incluidos (`^diff --git`) | 32 |
| SHA-256 del parche | `bd8b8f055c2da2119fd36cb15f9fd9a060d99dec81208ecad8d725d8f52f5a96` |
| Aplicación automática | **No aplicado** al working tree actual; solo se verificó en copia temporal |

Verificación de reproducibilidad (sin modificar el repositorio): se extrajo `HEAD` con `git archive HEAD` en `/tmp/opencode/phase-2-8/verify-head`, se ejecutó `git apply --check` y `git apply` del parche en esa copia temporal, y se compararon los SHA-256 de los 32 archivos reconstruidos contra el working tree actual: **coincidencia total**. El parche conserva archivos untracked y no requiere modificar `vercel.json` ni archivos ajenos al conjunto.

> No usar `git apply` sobre el working tree actual sin autorización; el parche es evidencia local de reproducción, no una instrucción de aplicación.

---

## 4. Dependencias, orden de migraciones y pruebas relacionadas

- **Orden de migraciones CE:**
  1. `supabase/migrations/20261229180000_customer_experience_intelligence.sql` — ya en `HEAD 304dff1`, **no modificado** en el conjunto. Requiere esquema base (tickets, comentarios, perfiles, clientes, `knowledge_config`, helpers RLS, Auth).
  2. `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql` — modificado localmente (Fases 2.4–2.6); depende de la anterior y amplía unicidad/versionado, funciones y permisos. Aplicar en este orden.
- **Dependencias de código:** `process-customer-interaction` e `intelligence-copilot` importan `_shared/edge-auth.ts`, `_shared/cors.ts`, `_shared/telemetria.ts`, `_shared/ai-proveedores.ts`, `_shared/customer-experience.ts`, `_shared/sanitizacion-ia.ts`, `_shared/jwt-role.ts`; `edge-auth.ts` y `telemetria.ts` fijados a `@supabase/supabase-js@2.49.4` (F-27-07); `process` importa `@supabase/supabase-js@2.49.4` y `zod@3.23.8`; `intelligence-copilot` importa `@supabase/supabase-js@2.49.4`. `deno.lock` se mantiene sin cambios (ya contenía la entrada de 2.49.4 y el redirect de `@2` usado por funciones excluidas fuera de alcance).
- **Dependencias de script CSP:** `scripts/vercel-csp-staging.mjs` lee `vercel.json` como fuente de la CSP base y exige `STAGING_SUPABASE_URL` HTTPS de staging; no depende de project-ref real ni de red; no modifica `vercel.json`.
- **Pruebas relacionadas:** `tests/sanitizacionIA.test.ts`, `tests/customerExperience.test.ts` (sin modificar; contrato sanitización/experiencia), `tests/customerExperiencePrivacyVersioning.test.ts`, `tests/cors.test.ts`, `tests/vercelCspStaging.test.ts`, y escenarios SQL en `tests/sql/customer-experience/` (versionado H-23-01, concurrencia H-23-06, alertas H-25-01, permisos H-25-02). Evidencia SQL de Fases 2.5/2.6 en los informes correspondientes; no se ejecutaron operaciones remotas.
- **Dependencias de infraestructura staging:** siguen siendo las documentadas en Fase 2.7 (proyecto staging independiente, credenciales dedicadas, respaldo, `pg_cron`/`pg_net`/Vault, proveedor IA de pruebas, frontend/CSP y `ALLOWED_ORIGIN` de staging).

---

## 5. Archivos excluidos del conjunto

- **`vercel.json`:** no modificado; contiene la CSP de producción y se conserva intacto. La variante staging se genera localmente fuera del repo.
- **`deno.lock`:** no modificado; no refleja cambios de dependencias porque los imports del perímetro quedaron fijados a una versión ya presente en el lock y el redirect `@2` pertenece a funciones excluidas.
- **Servicios IA excluidos y módulos relacionados:** `ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`, `classify-ticket`, `receive-ticket-email`, `ai-provider-test`, `ai-embedding`, `ai-index-existing`, `classifyWithAI`, `calculate_ticket_priority`, `telemetria.ts` (solo cambio de versión del import dentro del alcance F-27-07; no lógica de telemetría), `ai-proveedores.ts` (sin cambios), `src/services/customerExperienceService.ts`, `src/components/intelligence-dashboard/*`, `src/contexts/AuthContext.tsx`, `src/pages/Dashboard.tsx`, `src/pages/helpdesk/TicketDetail.tsx` y el resto de `src/` no tienen cambios locales en esta fase. La lógica de clasificación operativa, prioridades, categorías, SLA, estados, asignaciones y recepción de correo no se modificó.
- **Otros archivos no rastreados del repositorio:** pertenecen al worktree IMAP/otras tareas (`scripts/backups/`, `local_versions.txt`, `supabase/bootstrap.sql`, migraciones IMAP, etc.) y **no** forman parte de este manifiesto.
- **Artefactos de auditoría Fase 2.8:** `docs/intelligence-dashboard/consolidation-manifest-phase-2-8.md` (este archivo) y `docs/intelligence-dashboard/consolidation-audit-phase-2-8.md` se generan después del parche para documentar la consolidación; no se incluyen en el parche ni alteran los hashes anteriores. Sus hashes se reportan en el informe 2.8 y en la entrega final.

---

## 6. Observaciones de consolidación

1. **F-27-01:** el conjunto queda definido y es reconstruible sobre `HEAD 304dff1` mediante el parche local; el commit futuro sigue pendiente de aprobación y no fue creado.
2. **F-27-02:** solo documentación; no se modificó código de selección de modelo. El default OpenRouter del adaptador es `tencent/hy3:free` y el modelo `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` pertenece a clasificación operativa; staging debe fijar `ia_experiencia_proveedor`/`ia_experiencia_modelo_*` explícitamente.
3. **F-27-03:** `vercel.json` de producción intacto; `scripts/vercel-csp-staging.mjs` + pruebas permiten generar CSP staging local sin inventar project-ref.
4. **F-27-04:** CORS compartido `_shared/cors.ts`; staging estricto con `APP_ENV=staging` + `ALLOWED_ORIGIN` explícito; compatibilidad producción/local preservada sin `Allow-Credentials`.
5. **F-27-07:** `edge-auth.ts` y `telemetria.ts` fijados a `@supabase/supabase-js@2.49.4`; sin cambios en servicios excluidos.
6. **Históricos:** no se sobrescribieron los informes de Fases 2.3–2.7; `staging-requirements.md` actualizó únicamente la referencia de commit y aclaró que `304dff1` no contiene los cambios locales.
