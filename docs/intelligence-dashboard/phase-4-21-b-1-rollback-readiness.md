# Fase 4.21-B.1 — Recuperación y verificación de prerrequisitos de rollback

**Proyecto:** Komanda ITSM — Intelligence Dashboard

**Rama:** `feature/komanda-intelligence-dashboard`

**Proyecto de producción consultado (solo lectura):** `rpcivoqkuwwkyfmqprcz`

**Fecha de verificación:** 2026-12-30 (UTC)

**Dictamen:** **NO APTO** — los artefactos de rollback de ambas Edge Functions fueron recuperados y verificados, pero **persiste el bloqueo de respaldo restaurable**: el único respaldo local disponible es previo a Customer Experience Intelligence y no contiene el esquema/datos necesarios para restaurar el estado actual de producción.

> Se realizaron únicamente lecturas remotas de solo lectura, descargas de código de funciones y análisis local en copias aisladas. No se ejecutaron migraciones, despliegues, cambios de configuración, activación de IA/cron, procesamiento de jobs ni operaciones Git remotas/stage/commit/push/merge. Los archivos temporales con contenido descifrado fueron eliminados; el respaldo original permanece intacto.

---

## 1. Resumen ejecutivo

### 1.1 Respaldo de base de datos

- `supabase backups list --remote=rpcivoqkuwwkyfmqprcz` confirma:
  - `walg_enabled: true`, `pitr_enabled: false`, `backups: []`, `physical_backup_data: {}`.
- El archivo cifrado local de producción existe:
  - `/home/elitetechmx/backups/komanda/production/daily/2026-12-29/backup.tar.gz.gpg` (302,591 bytes).
  - SHA-256 del archivo cifrado coincide con su `.sha256`.
- En una copia de trabajo aislada, sin modificar el original, se verificó la integridad y se descifró:
  - `backup-meta.json`: `backup_date=2026-12-29`, `generated_at_utc=2026-12-29T18:55:42Z`, `project_ref=rpcivoqkuwwkyfmqprcz`, `target=production`, `supabase_cli=3.6.0`.
  - Contenido: `schema.sql` (567,668 bytes), `data.sql` (1,442,898 bytes), `storage-objects.json`, `cron-jobs.json`, `auth-users.json`.
  - El volcado contiene **150 tablas**, **150 tablas con RLS**, **297 políticas** y **126 funciones**.
  - **No contiene objetos de Customer Experience Intelligence:** no existen `customer_interactions`, `customer_sentiment_analyses`, `customer_interaction_jobs`, `customer_experience_alerts`, `customer_experience_alert_events`, `customer_experience_processing_versions` ni `schema_migrations` en el volcado.
  - El esquema referencia esquemas/extensiones de Supabase (`auth`, `extensions`, `vault`, `cron`, `net`) sin crearlos; no es un volcado autónomo de PostgreSQL plano.
- Conclusión: el respaldo es un volcado lógico **anterior a la implantación de Customer Experience**; no sirve como respaldo restaurable del estado actual de producción ni como base de rollback de la liberación 2.1.

### 1.2 Restauración aislada

- No se ejecutó una restauración. La infraestructura local tiene:
  - disco raíz al **100%** de uso con ~1.6 GB disponibles,
  - swap saturada (~140 KiB libres),
  - múltiples servicios Docker/Supabase preexistentes,
  - solo binarios cliente de PostgreSQL 16 (`initdb`/servidor no instalados en el host).
- Además, incluso si se lograra restaurar en un entorno adaptado, el volcado no contiene el esquema/datos de Customer Experience, por lo que no acreditaría recuperación del estado actual.
- **Evidencia faltante para desbloquear:** respaldo lógico completo actual (con esquema, datos, migraciones, políticas, funciones, configuración relevante y objetos de Customer Experience), cifrado y con checksum, más restauración exitosa verificada en un entorno aislado.

### 1.3 Artefactos de Edge Functions

- Se recuperaron ambos códigos desplegados con `supabase functions download --use-api` en directorios temporales aislados y se guardaron en `docs/intelligence-dashboard/rollback-artifacts/`:
  - `process-customer-interaction` versión desplegada **6** (`ACTIVE`, `verify_jwt=true`).
  - `intelligence-copilot` versión desplegada **4** (`ACTIVE`, `verify_jwt=true`).
- Cada directorio contiene `MANIFEST.json` con función, versión, fecha de captura, metadata remota, hashes SHA-256 por archivo y `tree_sha256`, más el árbol `supabase/functions` descargado.
- Una segunda descarga independiente de cada función produjo árboles idénticos; `deno check --no-lock` sobre ambos puntos de entrada capturados pasó.
- Las constantes observadas en el código capturado son las históricas desplegadas: `PROMPT_VERSION=1.1`, `SCHEMA_VERSION=1.0`, `SANITIZER_VERSION=2.0`, `SANITIZER_VERSION_LEGACY=1.0`, coherentes con el estado remoto previo a la liberación 2.1.
- No se incluyeron secretos, variables de entorno, JWT ni credenciales en los artefactos.

---

## 2. Evidencia del respaldo

### 2.1 Metadatos y ruta

| Dato | Valor |
|---|---|
| Ruta original | `/home/elitetechmx/backups/komanda/production/daily/2026-12-29/backup.tar.gz.gpg` |
| Tamaño cifrado | 302,591 bytes |
| SHA-256 original | `687bc55a577ad61dd2f4d19888ec98a2b1a4c1c4be03334e1a5b577f95a216f8` |
| Checksum `.sha256` | Coincide (`sha256sum -c` OK sobre original y copia) |
| Fecha de archivo | 2026-12-29 11:55 (hora local del host) |
| `backup_date` interno | `2026-12-29` |
| `generated_at_utc` interno | `2026-12-29T18:55:42Z` |
| `project_ref` interno | `rpcivoqkuwwkyfmqprcz` |
| `target` interno | `production` |
| `supabase_cli` interno | `3.6.0` |
| Archivos internos | `schema.sql`, `data.sql`, `storage-objects.json`, `cron-jobs.json`, `auth-users.json` |

### 2.2 Integridad comprobada

En copia temporal aislada:

- Se copió el archivo cifrado y su `.sha256` a un directorio temporal; `sha256sum -c` pasó.
- Se descifró con la clave local existente **sin mostrar ni registrar su valor**:
  - `backup.tar.gz` descomprimido/descifrado: 302,505 bytes, gzip válido.
  - SHA-256 del tar descifrado: `b8d86be9873ad25daf9e48a58486840118f777194e4e0c4643ccbfe471a4a486`.
  - `schema.sql` SHA-256: `6c9a5466cd7f08b076c01bd18768387b7eac39fc59d3410f69f53b0f5c8571d1`.
  - `data.sql` SHA-256: `1e78cd14c8d8e9307d0a42fba4664fd588f4952b7d3bf8629d7aa01e6bd53c0d`.
- El archivo original no fue sobrescrito ni eliminado; la copia temporal y el contenido descifrado se eliminaron al finalizar el análisis.
- No se imprimieron ni copiaron al repositorio datos de `schema.sql`/`data.sql`/`auth-users.json`/`storage-objects.json`/`cron-jobs.json`; solo se extrajeron conteos, nombres de objetos y metadatos estructurales.

### 2.3 Alcance confirmado y carencias

- `schema.sql` contiene 150 tablas públicas, 150 con RLS habilitado, 297 políticas y 126 funciones; es un volcado lógico real de una base anterior.
- Incluye tablas base como `knowledge_config`, `tickets`, `ticket_comments`, `profiles`, `contacts`, `helpdesk_clients`, etc.
- **No contiene** las tablas/funciones de Customer Experience Intelligence introducidas por las migraciones aplicadas posteriormente (`customer_interactions`, `customer_sentiment_analyses`, `customer_interaction_jobs`, `customer_experience_alerts`, `customer_experience_alert_events`, `customer_experience_processing_versions`), ni `schema_migrations`.
- El esquema usa referencias a `auth`, `extensions`, `vault`, `cron` y `net` sin crear esos esquemas/extensiones; requiere un entorno Supabase completo compatible para restaurar.

---

## 3. Resultado de restauración aislada

**No ejecutada.** Decisión justificada:

1. El host está con disco al 100% y solo ~1.6 GB disponibles; la swap está prácticamente saturada; existen muchos servicios Docker/Supabase activos que podrían verse afectados.
2. No hay `initdb`/servidor PostgreSQL local instalado (solo cliente PostgreSQL 16); usar un contenedor nuevo consumiría recursos/disco adicionales en un entorno ya crítico.
3. Aunque se restaurara el volcado en un PostgreSQL aislado, el resultado **no representaría el estado actual de producción** porque el volcado es previo a Customer Experience Intelligence y no incluye `schema_migrations` ni los objetos de la versión a liberar.
4. No se modificó ni detuvo ningún servicio local existente.

**Evidencia exacta que falta:**

- Respaldo lógico completo generado sobre el estado actual de producción, con:
  - esquema y datos actuales (incluidas tablas de Customer Experience y `knowledge_config`),
  - migraciones (`schema_migrations`),
  - funciones/triggers/políticas RLS/permisos,
  - configuración relevante sin exponer secretos en claro,
  - checksum y fecha/versión verificables.
- Procedimiento y prueba de restauración exitosa en entorno aislado (con roles/extensiones necesarias) que demuestre recuperabilidad real.
- Alternativa administrada: backups físicos/PITR disponibles en la plataforma (actualmente `backups: []`, `pitr_enabled: false`).

No se generó un respaldo nuevo en esta fase porque implicaría operaciones adicionales sobre producción/credenciales no autorizadas expresamente y el disco local está en estado crítico.

---

## 4. Artefactos recuperados de Edge Functions

### 4.1 Directorio y estructura

Ruta local dedicada:

- `docs/intelligence-dashboard/rollback-artifacts/README.md`
- `docs/intelligence-dashboard/rollback-artifacts/process-customer-interaction-v6/`
  - `MANIFEST.json`
  - `supabase/functions/process-customer-interaction/index.ts`
  - `supabase/functions/_shared/{ai-proveedores,cors,customer-experience,customer-interaction-processor,edge-auth,jwt-role,sanitizacion-ia,telemetria}.ts`
- `docs/intelligence-dashboard/rollback-artifacts/intelligence-copilot-v4/`
  - `MANIFEST.json`
  - `supabase/functions/intelligence-copilot/index.ts`
  - `supabase/functions/_shared/{ai-proveedores,cors,customer-experience,edge-auth,jwt-role,sanitizacion-ia,telemetria}.ts`

### 4.2 Metadata de versión desplegada

| Función | Versión desplegada | Estado | `verify_jwt` | `function_id` | `updated_at` remoto | `ezbr_sha256` remoto |
|---|---:|---|---:|---|---|---|
| `process-customer-interaction` | 6 | ACTIVE | `true` | `9addf58a-cc64-4726-989f-c0f7dcb3d00a` | `1798611468516` | `9217f7426b47ff90cf6e8db98d28efbf8fa6bf84d146f8f7ba7d6e90cccc5e99` |
| `intelligence-copilot` | 4 | ACTIVE | `true` | `57cd8d27-5dc4-4613-bf21-aa5f0b39eaea` | `1798606123706` | `62b36d927055a53e6f8a50dfee1876b55cdce1d8daebaa1d31bb139e45017ac6` |

Capturado el **2026-12-30** (UTC) con `supabase functions download <slug> --remote=rpcivoqkuwwkyfmqprcz --use-api`, en directorios temporales aislados; no se modificaron funciones remotas.

### 4.3 Hashes SHA-256

- **`process-customer-interaction-v6`**: 9 archivos fuente; `tree_sha256`:
  `79fb734d6acc8237ae8425e07de4635bd176766c81b9bee53544642d9187e75e`
- **`intelligence-copilot-v4`**: 8 archivos fuente; `tree_sha256`:
  `49f57d7d7480da93d44438b78ea2337d9e43619550cd9a280a7ffe2a24803056`
- Los SHA-256 individuales por archivo están en cada `MANIFEST.json`.

### 4.4 Evidencia de correspondencia y reproducibilidad

- Metadata remota capturada antes y después de la descarga mediante `supabase functions list --remote=rpcivoqkuwwkyfmqprcz --output-format json`; `version`, `status`, `verify_jwt`, `updated_at` y `ezbr_sha256` coinciden con los manifiestos.
- El código capturado contiene las constantes históricas desplegadas (`1.1 / 1.0 / 2.0`), coherentes con las versiones previas a la liberación 2.1 y con el estado remoto.
- Segunda descarga independiente con `--use-api` de cada función: árboles idénticos a los guardados (`REDOWNLOAD_PROCESS_IDENTICAL`, `REDOWNLOAD_COPILOT_IDENTICAL`).
- `deno check --no-lock` sobre los dos puntos de entrada capturados: **PASS**, sin imports rotos; cubre también `_shared` descargado.
- Escaneo de secretos/credenciales en los artefactos: sin tokens, claves privadas ni credenciales.
- **Limitación de trazabilidad:** `ezbr_sha256` es el hash del bundle remoto reportado por la plataforma y no un hash del código fuente; la CLI `--use-api` entrega el código desplegado sin exponer un hash fuente equivalente. No se asume equivalencia criptográfica bundle↔fuente; la correspondencia se fundamenta en la descarga oficial directa de la versión reportada, metadata estable antes/después y reproducibilidad de la descarga.

---

## 5. Procedimiento de rollback (documentado, no ejecutado)

### 5.1 Rollback de Edge Functions

1. Confirmar autorización expresa y ventana coordinada; IA `false`, cron `0`.
2. Verificar hashes de los archivos contra `MANIFEST.json` y `tree_sha256` del artefacto elegido.
3. En un worktree limpio autorizado, copiar el árbol `supabase/functions` del artefacto correspondiente (v6 para `process-customer-interaction`, v4 para `intelligence-copilot`) conservando el layout.
4. Verificar localmente con `deno check --no-lock` y pruebas pertinentes; no modificar `verify_jwt`.
5. Revisar compatibilidad con la configuración SQL vigente; si la migración 2.1 ya fue aplicada, coordinar la configuración objetivo antes de habilitar procesamiento.
6. Desplegar **solo** la función autorizada de forma individual (sin `--all`), verificar ACTIVE y `verify_jwt=true`.
7. No ejecutar este procedimiento sin autorización específica de rollback.

### 5.2 Rollback de configuración y datos

- Valores previos de configuración registrados en Fase 4.21-B: `1.1 / 1.0 / 2.0` y fallbacks de `customer_experience_processing_versions()`.
- La reversión de configuración y de datos requiere el respaldo restaurable que **aún falta**; no existe una base de rollback de datos verificada para el estado actual.
- Si ya se generaron análisis `1.2 / 1.1 / 2.1`, revertir la configuración los dejaría no vigentes; no se deben borrar ni reescribir datos sin procedimiento autorizado.
- Ante cualquier fallo, detener procesamiento (IA `false`, cron `0`) y no improvisar restauraciones sobre producción.

---

## 6. Limitaciones y bloqueos pendientes

### 6.1 Bloqueo persistente

- **No existe respaldo restaurable del estado actual de producción:** backups físicos vacíos, PITR deshabilitado, único backup local es pre-Customer Experience (sin tablas/funciones CE, sin `schema_migrations`) y no tiene restauración probada. Esto mantiene el dictamen **NO APTO**.

### 6.2 Observaciones

- Artefactos de rollback de ambas Edge Functions recuperados y reproducibles localmente, pero aún no integrados en commit (no se realizó stage/commit por restricción).
- Correspondencia bundle remoto (`ezbr_sha256`) ↔ fuente: no verificable criptográficamente con la CLI actual; documentado como limitación.
- El respaldo local cifrado original permanece intacto con checksum válido; su contenido no debe confundirse con un respaldo actual de producción.
- Host local con disco al 100% (~1.6 GB libres) y swap saturada; no es apto para pruebas de restauración sin liberar recursos o usar infraestructura aislada dedicada.

---

## 7. Dictamen final

**NO APTO.**

- **Artefactos de rollback de Edge Functions:** recuperados y verificados localmente (`process-customer-interaction` v6 e `intelligence-copilot` v4), con hashes, metadata remota, reproducibilidad de descarga y Deno check PASS. El bloqueo de artefactos queda **resuelto con la limitación documentada** de hash bundle vs fuente.
- **Respaldo restaurable:** **no resuelto**. El único respaldo disponible es previo a Customer Experience Intelligence y no existe evidencia de restauración válida del estado actual de producción.

No se autoriza la Fase 4.21-C. Cualquier avance requiere autorización expresa y obtener/verificar un respaldo restaurable actual antes de cualquier cambio en producción.

---

## 8. Confirmación de integridad

- Solo se realizaron lecturas remotas de solo lectura (consulta de metadata de funciones y descarga de código con `functions download --use-api`; `backups list`).
- No se modificó producción.
- No se ejecutaron migraciones.
- No se desplegaron Edge Functions ni Vercel.
- No se modificó `knowledge_config`.
- No se habilitó IA ni se activó cron.
- No se procesaron, reclamaron ni reintentaron jobs.
- No se invocaron proveedores de IA.
- No se modificaron análisis históricos ni alertas.
- No se eliminó ni sobrescribió el respaldo original; las copias temporales descifradas fueron eliminadas.
- No se leyeron ni imprimieron secretos, claves, tokens ni credenciales.
- No se realizaron operaciones Git remotas, stage, commit, push ni merge.
- No se inició la Fase 4.21-C.
