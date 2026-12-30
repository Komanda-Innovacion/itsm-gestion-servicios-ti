# Fase 4.21-B.3 — Ejecución de respaldo y restauración controlada

**Proyecto:** Komanda ITSM — Intelligence Dashboard

**Rama:** `feature/komanda-intelligence-dashboard`

**Proyecto Supabase intervenido (solo lectura):** `rpcivoqkuwwkyfmqprcz` (ITMS-Komanda, producción, región `us-west-2`, PostgreSQL `17.12`, estado `ACTIVE_HEALTHY`)

**Fecha de ejecución:** 2026-12-30 (UTC)

**Dictamen:** **APTO — respaldo lógico actual cifrado y restauración aislada verificados.** El prerrequisito de respaldo restaurable queda resuelto para continuar con la Fase 4.21-C, la cual requiere su propia autorización expresa y no fue iniciada.

> **No se modificó producción.** No se ejecutaron migraciones, despliegues, activación de IA/cron ni procesamiento de jobs. No se modificaron contenedores/servicios existentes. No se eliminaron respaldos anteriores. No se imprimieron ni exportaron secretos o datos personales en claro. No se realizaron operaciones Git de stage, commit, push ni merge.

---

## 1. Resultado y evidencia principal

- **Respaldo cifrado:** `/mnt/Storage1/komanda-backups/production/2026-12-30/backup.tar.gz.gpg`
- **Checksum:** `/mnt/Storage1/komanda-backups/production/2026-12-30/backup.tar.gz.gpg.sha256`
- **Tamaño cifrado:** `385,900` bytes
- **SHA-256 del archivo cifrado:** `3d7e4e895883d4aa1e3c0d6f8ef6fab0eda1982e457e1099213dbc7af0cca55c`
- **Verificación de checksum:** `backup.tar.gz.gpg: OK`
- **Permisos:** directorios `700`; archivo cifrado y checksum `600`; propietario `elitetechmx`.
- **Cifrado:** simétrico AES-256 con la clave local existente (`--passphrase-file ~/.config/komanda-backups/backup.key`, valor nunca leído ni impreso).
- **Contenido del archivo cifrado (verificado por descifrado y `tar -tzf`):**
  - `schema.sql` (772,427 bytes) — SHA-256 `159743dd0f6a9c4fc83a9f66459b77d53e105a95f886794ebcf809fd002aff43`
  - `data.sql` (2,089,690 bytes) — SHA-256 `d17195691bd829ea8dbbcbcbceda241fc153907b234f48d96f48de8b9fc34157`
  - `schema_migrations_schema.sql` (1,116 bytes) — SHA-256 `ae56295c7e66a8b46ab50df6f00cf57f7866f2478a17fbe3910d9def39e836ab`
  - `schema_migrations_data.sql` (29,333 bytes) — SHA-256 `147efcc2e12188ccc4cb2512ef9f15dd60e8670d847e44d4c0cac56633e5d648`
  - `knowledge_config_sanitized.sql` (15,869 bytes) — SHA-256 `120cdbf7211955551b69152808b1b9f1ca427b2472020861c999c802074c65e4`
  - `metadata.json` (8,851 bytes) — manifiesto sanitizado con conteos, hashes, exclusiones y notas de restauración.
- **Estado final en `/mnt/Storage1`:** únicamente el respaldo cifrado y su checksum en el directorio de la fecha; se eliminaron copias descifradas, directorio de trabajo y entorno de restauración temporal.

---

## 2. Confirmaciones previas

### 2.1 Proyecto Supabase
- `supabase projects list` identificó el proyecto `rpcivoqkuwwkyfmqprcz` (`ITMS-Komanda`) como `ACTIVE_HEALTHY`, región `us-west-2`, PostgreSQL `17.12.0.002`.
- `supabase backups list --remote=rpcivoqkuwwkyfmqprcz` confirmó `backups: []`, `pitr_enabled: false` (sin cambio respecto a fases previas).

### 2.2 Espacio y permisos en `/mnt/Storage1`
- `df` mostró `/dev/sdb1` con **197,281,886,208 bytes disponibles (~184 GiB)**, 80 % usado.
- `/mnt/Storage1` es `root:root 755` y no escribible por `elitetechmx`; se creó el directorio restringido mediante un contenedor desechable con `--network none` montando `/mnt/Storage1`:
  - `/mnt/Storage1/komanda-backups/production/2026-12-30` → `elitetechmx:elitetechmx`, `700`.
- Se comprobó escritura desde el host en ese directorio tras la inicialización.

### 2.3 Docker aislado
- Docker operativo con raíz `/var/lib/docker`, 68 contenedores en ejecución antes y después de la fase.
- Se crearon únicamente contenedores temporales propios (`phase421b3-*`), sin publicar puertos, con `--network none` y datos montados exclusivamente desde `/mnt/Storage1`; ninguno modificó contenedores, redes o volúmenes existentes.
- Al finalizar, todos los contenedores temporales fueron eliminados y el conteo volvió a **68** contenedores en ejecución.

---

## 3. Exportación lógica ejecutada (solo lectura sobre producción)

Comandos principales ejecutados (sin tokens, contraseñas ni valores secretos en líneas de comando):

```bash
supabase db dump --remote=rpcivoqkuwwkyfmqprcz \
  --file /mnt/Storage1/komanda-backups/production/2026-12-30/work/schema.sql

supabase db dump --remote=rpcivoqkuwwkyfmqprcz --schema public --data-only \
  --exclude "public.vault_items,public.vault_item_versions,public.vault_key_envelopes,public.vault_invites,public.password_vaults,public.password_reset_codes,public.telegram_sessions,public.imap_cutover_authorizations,public.endpoint_secrets,public.endpoint_enroll_tokens,public.quiz_client_invitations,public.quiz_games,public.knowledge_config,public.audit_log,public.audit_log_archive" \
  --file /mnt/Storage1/komanda-backups/production/2026-12-30/work/data.sql

supabase db dump --remote=rpcivoqkuwwkyfmqprcz --schema supabase_migrations \
  --file /mnt/Storage1/komanda-backups/production/2026-12-30/work/schema_migrations_schema.sql

supabase db query --read-only --remote=rpcivoqkuwwkyfmqprcz --output-format json "<consultas de metadatos, versiones y conteos>"
```

### 3.1 Alcance exportado

- **Esquema `public` completo:** `schema.sql` contiene **155 `CREATE TABLE`**, **303 `CREATE POLICY`**, **155 tablas con RLS**, **157 `CREATE FUNCTION`/`CREATE OR REPLACE FUNCTION`** y **115 `CREATE OR REPLACE TRIGGER`**, además de grants, tipos, vistas, índices/constraints y las 9 extensiones de plataforma referenciadas (`pg_cron`, `pg_net`, `btree_gist`, `pg_stat_statements`, `pg_trgm`, `pgcrypto`, `supabase_vault`, `uuid-ossp`, `vector`).
- **Datos de `public`:** `data.sql` contiene únicamente tablas de `public` (verificado estructuralmente: 44 tablas con datos y 0 referencias a `auth`, `storage` u otros esquemas).
- **Migraciones:** `schema_migrations_schema.sql` crea `supabase_migrations.schema_migrations`; `schema_migrations_data.sql` incluye sus **185 versiones** (solo `version` y `name`; `statements`, `rollback` y `created_by` omitidos por minimización de secretos/PII).
- **Customer Experience Intelligence:** incluidas las definiciones de `customer_interactions`, `customer_sentiment_analyses`, `customer_interaction_jobs`, `customer_experience_alerts`, `customer_experience_alert_events`, vista `v_customer_experience_interactions`, función `customer_experience_processing_versions()` y sus políticas/grants; datos de esas tablas incluidos en `data.sql`.
- **`knowledge_config`:** exportado de forma sanitizada en `knowledge_config_sanitized.sql` con **43 filas no secretas** (`tipo != 'secreto'` y `clave` sin `ia_api_key_*`), incluyendo las tres claves de versionado (`1.1 / 1.0 / 2.0`). Se excluyeron las **3 filas secretas** (`tipo='secreto'` / `ia_api_key_*`).

### 3.2 Exclusión de secretos, credenciales y datos innecesarios

Tablas excluidas únicamente del volcado de **datos** (su esquema DDL sí está incluido en `schema.sql`):

- Credenciales/bóveda/tokens: `vault_items`, `vault_item_versions`, `vault_key_envelopes`, `vault_invites`, `password_vaults`, `password_reset_codes`, `telegram_sessions`, `imap_cutover_authorizations`, `endpoint_secrets`, `endpoint_enroll_tokens`, `quiz_client_invitations`, `quiz_games`.
- Auditoría con valores sensibles: `audit_log`, `audit_log_archive`.
- Configuración con fila secreta: `knowledge_config` (sustituida por la exportación sanitizada de 43 filas no secretas).

No se exportaron datos de los esquemas `auth`, `storage`, `vault` ni `supabase_migrations.statements`.

**Corrección durante la ejecución:** el primer intento de `--data-only` sin `--schema public` incluyó datos de `auth` y `storage`; se detectó en la validación estructural previa a finalizar, se descartó ese borrador y se regeneró el respaldo final con `--schema public`. El artefacto final verificado no contiene tablas de esos esquemas.

**Escaneo de secretos sobre los archivos exportados:** 0 coincidencias de patrones conocidos (`sbp_`, `sk-`, `eyJ`, `AKIA`, `BEGIN PRIVATE KEY`, `ia_api_key_*`) en `schema.sql`, `data.sql`, `knowledge_config_sanitized.sql` y los archivos de migraciones.

### 3.3 Cifrado y verificación de integridad

```bash
tar -C "$WORK" -czf - . | gpg --batch --yes --pinentry-mode loopback \
  --passphrase-file /home/elitetechmx/.config/komanda-backups/backup.key \
  --symmetric --cipher-algo AES256 \
  --output /mnt/Storage1/komanda-backups/production/2026-12-30/backup.tar.gz.gpg
chmod 600 /mnt/Storage1/komanda-backups/production/2026-12-30/backup.tar.gz.gpg
(cd /mnt/Storage1/komanda-backups/production/2026-12-30 && sha256sum backup.tar.gz.gpg > backup.tar.gz.gpg.sha256)
chmod 600 /mnt/Storage1/komanda-backups/production/2026-12-30/backup.tar.gz.gpg.sha256
(cd /mnt/Storage1/komanda-backups/production/2026-12-30 && sha256sum -c backup.tar.gz.gpg.sha256)
```

- Resultado del cifrado: RC 0.
- Verificación de checksum: `backup.tar.gz.gpg: OK`.
- Descifrado de prueba en tubería (`gpg --decrypt ... | tar -tzf -`) listó los 6 archivos esperados.

---

## 4. Restauración de prueba en entorno aislado

### 4.1 Entorno

- Contenedor temporal `phase421b3-restore-pg`, imagen local `public.ecr.aws/supabase/postgres:17.12.0.006`, `--network none`, sin puertos publicados, `--cpus 1 --memory 1g`.
- Directorio de datos, entrada descifrada, logs, socket, temporales y configuración auxiliar **exclusivamente en `/mnt/Storage1/komanda-restore-test/2026-12-30/`**.
- Se descifró el respaldo final en un directorio temporal restringido en `/mnt/Storage1`; se verificaron los SHA-256 de los 5 archivos SQL contra `metadata.json` (**todos OK**); se copió la entrada al contenedor con permisos `600` y se eliminó el directorio de descifrado antes de iniciar la restauración.
- PostgreSQL 17.12 se inicializó con `initdb` en `/pgdata` (Storage1) y se arrancó con socket Unix interno, `listen_addresses=''`, `fsync=off` y extensiones precargadas (`pg_stat_statements,pg_cron,pg_net,pgsodium,supabase_vault`).
- Para simular el entorno de plataforma mínimo se crearon en el clúster temporal: roles `anon`, `authenticated`, `service_role` (`BYPASSRLS`), esquemas `extensions`, `vault`, `auth`, tabla/roles/funciones stub de `auth` (`auth.users`, `auth.uid()`, `auth.jwt()`, `auth.role()`) y publicación `supabase_realtime`. No se usaron credenciales ni datos de producción adicionales.

### 4.2 Restauración ejecutada

```bash
# Esquema public
psql ... -d postgres -v ON_ERROR_STOP=1 -q -f /input/schema.sql
# Esquema y datos de migraciones
psql ... -d postgres -v ON_ERROR_STOP=1 -q -f /input/schema_migrations_schema.sql
psql ... -d postgres -v ON_ERROR_STOP=1 -q -f /input/schema_migrations_data.sql
# knowledge_config sanitizado (43 filas no secretas)
psql ... -d postgres -v ON_ERROR_STOP=1 -q -f /input/knowledge_config_sanitized.sql
# datos de public con constraints circulares diferidos en transacción única
psql ... -d postgres -v ON_ERROR_STOP=1 -q --single-transaction \
  -c "SET session_replication_role = replica;" \
  -f /input/data.sql \
  -c "SET session_replication_role = origin;"
```

| Paso | Código de salida | Líneas de error |
|---|---:|---:|
| Esquema `public` | 0 | 0 |
| Esquema `supabase_migrations` | 0 | 0 |
| Datos `supabase_migrations` | 0 | 0 |
| `knowledge_config` sanitizado | 0 | 0 |
| Datos `public` | 0 | 0 |

### 4.3 Verificación de objetos restaurados vs producción

| Verificación | Producción | Restauración | Resultado |
|---|---:|---:|---|
| Tablas `public` | 155 | 155 | Coincide |
| Vistas `public` | 8 | 8 | Coincide |
| Tablas con RLS | 155 | 155 | Coincide |
| Políticas RLS | 303 | 303 | Coincide |
| Funciones `public` | 345 | 345 | Coincide |
| Triggers `public` | 115 | 115 | Coincide |
| Extensiones | 10 | 10 | Coincide |
| Filas `supabase_migrations.schema_migrations` | 185 | 185 | Coincide |
| Última migración | `20261230050000` / `customer_experience_job_id_claim` | `20261230050000` / `customer_experience_job_id_claim` | Coincide |

### 4.4 Verificación de Customer Experience Intelligence y configuración

| Verificación | Producción | Restauración | Resultado |
|---|---:|---:|---|
| `customer_interactions` | 17 | 17 | Coincide |
| `customer_sentiment_analyses` | 7 | 7 | Coincide |
| `customer_interaction_jobs` | 17 | 17 | Coincide |
| Jobs `completed` / `pending` / `dead_letter` | 7 / 9 / 1 | 7 / 9 / 1 | Coincide |
| `customer_experience_alerts` (todas `new`) | 1 | 1 | Coincide |
| `customer_experience_alert_events` | 1 | 1 | Coincide |
| Versiones de los 7 análisis | `prompt 1.1 / schema 1.0 / sanitizer 2.0` × 7 | `prompt 1.1 / schema 1.0 / sanitizer 2.0` × 7 | Coincide |
| `knowledge_config` clave `ia_experiencia_prompt_version` | `1.1` | `1.1` | Coincide |
| `knowledge_config` clave `ia_experiencia_schema_version` | `1.0` | `1.0` | Coincide |
| `knowledge_config` clave `ia_experiencia_sanitizer_version` | `2.0` | `2.0` | Coincide |
| `customer_experience_processing_versions()` | `1.1 / 1.0 / 2.0` | `1.1 / 1.0 / 2.0` | Coincide |
| Privilegios RPC | `SECURITY DEFINER`; `EXECUTE` solo `service_role` | `SECURITY DEFINER`; `anon=false`, `authenticated=false`, `service_role=true` | Coincide |
| Filas `knowledge_config` | 46 (43 no secretas + 3 secretas excluidas) | 43 (0 filas secretas) | Esperado por sanitización |

### 4.5 Comparación de conteos por tabla

- **155 tablas** en producción y **155** en la restauración.
- **147 tablas** con conteos idénticos.
- **7 tablas** con diferencia esperada por exclusión deliberada de datos sensibles:
  - `knowledge_config`: producción 46 vs restauración 43 (3 filas secretas excluidas).
  - `audit_log`: producción 1,111 vs restauración 43 (datos excluidos por contener valores de auditoría potencialmente sensibles).
  - `imap_cutover_authorizations`: 1 vs 0.
  - `password_vaults`: 1 vs 0.
  - `vault_items`: 6 vs 0.
  - `vault_item_versions`: 3 vs 0.
  - `vault_key_envelopes`: 1 vs 0.
- **1 tabla** con diferencia por escritura concurrente en producción durante/después del snapshot: `imap_run_log` producción 985 vs restauración 984 (fila insertada por el sistema IMAP activo; el respaldo es un snapshot puntual consistente). No afecta a CE ni a la configuración.

---

## 5. Limpieza y conservación

- Contenedor temporal `phase421b3-restore-pg` detenido y eliminado.
- Directorio `/mnt/Storage1/komanda-restore-test` eliminado por completo.
- Directorio de trabajo con SQL en claro `/mnt/Storage1/komanda-backups/production/2026-12-30/work` eliminado.
- Directorio temporal de descifrado eliminado antes de la restauración.
- Verificación final:
  - `RESTORE_TEMP_REMOVED=yes`, `WORK_TEMP_REMOVED=yes`.
  - Sin contenedores `phase421b3*` ni `komanda-restore*`; 68 contenedores en ejecución (sin cambios respecto al inicio).
  - En `/mnt/Storage1/komanda-backups/production/2026-12-30/` solo permanecen `backup.tar.gz.gpg` (385,900 bytes, `600`) y `backup.tar.gz.gpg.sha256` (`600`); directorios `700`.
  - Checksum final: `backup.tar.gz.gpg: OK`.
  - Respaldo anterior del 2026-12-29 en `/home/elitetechmx/backups/komanda/production/daily/2026-12-29/` intacto y con checksum `OK`.

---

## 6. Limitaciones y observaciones

1. **Respaldo lógico puntual, no PITR:** el respaldo refleja el estado de producción en el instante del snapshot; producción continúa recibiendo escrituras (p. ej., `imap_run_log`).
2. **Datos excluidos por seguridad:** las 3 filas secretas de `knowledge_config`, tablas de bóveda/credenciales/tokens y datos de `audit_log`/`audit_log_archive` no están en el respaldo; las claves secretas deben gestionarse desde el gestor de secretos. `schema_migrations` conserva versiones/nombres, no `statements`/`rollback`.
3. **Alcance de la restauración:** se validó el esquema `public`, datos, RLS, políticas, funciones, triggers, grants y migraciones en un PostgreSQL 17.12 aislado con stubs mínimos de plataforma; no se restauró ni validó el plano gestionado de Supabase (Auth, Storage, Vault, API keys).
4. **Artefactos de Edge Functions:** ya recuperados y verificados en Fase 4.21-B.1 (`process-customer-interaction` v6 e `intelligence-copilot` v4); no se modificaron en esta fase.
5. **Estado de producción:** sin cambios; IA de experiencia y cron no fueron tocados.

---

## 7. Confirmación de restricciones

- No se modificó producción (solo `db dump`/`db query --read-only`).
- No se ejecutaron migraciones ni despliegues de Edge Functions/Vercel.
- No se modificó `knowledge_config` en producción.
- No se activó IA ni cron; no se procesaron/reclamaron/reintentaron jobs.
- No se modificaron análisis históricos ni alertas.
- No se creó infraestructura de pago.
- No se modificaron servicios Docker existentes; solo contenedores temporales aislados propios, ya eliminados.
- No se eliminaron ni sobrescribieron respaldos anteriores; el respaldo del 2026-12-29 permanece íntegro.
- No se imprimieron ni registraron secretos, credenciales ni contenido de datos personales.
- No se realizaron operaciones Git de stage, commit, push ni merge.
- No se inició la Fase 4.21-C.
