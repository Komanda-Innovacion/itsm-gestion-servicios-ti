# Plan de backup y restauración de staging — Komanda Intelligence Dashboard

**Fase:** 3.0.1 — remediación documental y planificación de infraestructura staging
**Fecha:** 2026-12-30 (UTC)
**Rama:** `feature/komanda-intelligence-dashboard`
**Commit de consolidación de referencia:** `d90f011cce382a563be679e0263f504368a2ea54` (`d90f011`)
**Producción (prohibida para staging y para toda restauración de staging):** `rpcivoqkuwwkyfmqprcz`

> # BACKUP STAGING: NO CONFIRMADO.
> # RESTAURACIÓN STAGING: NO PROBADA.

**Estado de ejecución:** documento de procedimiento futuro. **No se ejecutó ningún respaldo remoto, no se descargó ningún backup, no se restauró ningún entorno, no se modificó ningún proyecto y no se tocó producción.** No existe todavía un proyecto staging confirmado (`H-30-01`), ni credenciales dedicadas (`H-30-03`), por lo que no hay evidencia de respaldo ni de restauración. No se debe interpretar este documento como evidencia de backup o restauración.

---

## 1. Alcance del respaldo

- **Entorno incluido:** únicamente el proyecto Supabase de **staging** confirmado y su configuración asociada (Supabase staging, Vercel staging, secretos de staging por referencia segura, Vault staging, datos sintéticos).
- **Entorno excluido:** producción `rpcivoqkuwwkyfmqprcz` y cualquier recurso compartido/productivo (Auth, Storage, buckets, dominios, bases, funciones, Vault, crons, integraciones, Resend, Slack, Telegram, Cloudinary, IMAP, VAPID, GoTo). **Nunca** se toma producción como fuente de datos para staging ni se restaura un backup de staging sobre producción.
- **Datos:** solo datos **sintéticos** de staging o esquema vacío según el caso; prohibido importar clientes, tickets, comentarios, correos, contactos, usuarios o respaldos reales de producción sin autorización expresa y evaluación de privacidad aprobada.
- **Momento:** el respaldo se toma inmediatamente antes de cualquier cambio en staging (migraciones, despliegues, configuración de IA/secretos/cron) y se conserva hasta el cierre de staging y la aprobación del responsable. Si el proveedor ofrece snapshot/PITR, se combina con respaldo lógico verificable.
- **Autorización:** cada operación remota real (tomar respaldo, crear/restaurar instancia desechable, consultar staging) requiere autorización explícita del usuario, con proyecto y comando aprobados; este plan no autoriza ninguna ejecución.

---

## 2. Componentes que deben respaldarse

| Componente | Contenido mínimo | ¿Obligatorio antes de migrar/desplegar? | Observaciones de seguridad |
| --- | --- | --- | --- |
| Base de datos staging | Esquema `public` (y otros esquemas necesarios: `auth`, `storage`, `extensions`, `vault` según alcance), datos sintéticos, funciones, triggers, políticas RLS, grants, extensiones, `supabase_migrations.schema_migrations` | **SÍ** | Volcado lógico (`pg_dump` custom/directorio) con checksum/tamaño; almacenar fuera del repo con permisos restrictivos (`chmod 600`/`700`); excluir datos reales |
| Configuración Supabase | Ref/URL/región, configuración de Auth (site URL, redirects, OTP/plantillas), configuración de Edge Functions (`verify_jwt`), ajustes de Storage, cron jobs y extensiones | **SÍ** (documental/config) | Registrar por nombre/valor no secreto; **no** imprimir secretos; exportar solo a almacén seguro autorizado |
| Auth | Usuarios sintéticos y metadatos de Auth, perfiles (`profiles`), roles, configuración de proveedores/OTP | **SÍ** (para poder reproducir matriz de roles) | Solo usuarios sintéticos de staging; nunca usuarios reales; contraseñas/tokens en gestor seguro, no en el respaldo legible ni en git |
| Storage | Buckets, políticas y objetos sintéticos si la regresión base los usa | **Solo si aplica** (CE no usa Storage) | No copiar buckets/objetos productivos; si se usa, solo fixtures sintéticos; verificar límites y permisos |
| Edge Functions | Código fuente versionado en repo (commit `d90f011`), lista de funciones desplegadas y configuración `verify_jwt` | **SÍ** (trazabilidad) | El respaldo de código es el commit/artefacto versionado, no copiar secretos; registrar solo nombres de funciones/configuración |
| Secretos | Nombres y ubicación de secretos de staging (Edge secrets/Vault/gestor); valores fuera del repositorio en gestor seguro | **SÍ** (procedimiento de recuperación) | **Nunca** incluir valores reales en git, evidencia, chat, logs ni respaldo legible no cifrado; rotar si se sospecha exposición |
| Vault | Nombres/estructura de secretos (`resumen_itsm_base_url`, `intelligence_cron_service_key`, y solo los necesarios de staging) | **SÍ** si se usan crons | Valores en gestor seguro/cifrado; confirmar que apuntan a staging y no a producción |
| Configuración Vercel/frontend | Proyecto/dominio staging, variables `VITE_*` públicas (valores públicos de staging), configuración CSP staging generada | **SÍ** (config) | Sin secretos en variables `VITE_*`; no copiar configuración del proyecto productivo; respaldar archivo de configuración staging generado fuera del repo si se versiona operativamente |
| Evidencia operativa | Inventario/checksums, fecha/hora, operador, comandos sin secretos, resultados y diferencias | **SÍ** | Evidencia sanitizada; almacenar fuera del repo si contiene datos sintéticos sensibles |

---

## 3. Base de datos

1. **Método recomendado:** snapshot administrado de staging (si el plan lo ofrece) + `pg_dump` lógico de staging en formato custom o directorio (esquema + datos + objetos/grants/extensiones), con `--no-owner`/`--no-privileges` solo si la restauración lo requiere y documentando la decisión; incluir `supabase_migrations.schema_migrations` para trazabilidad.
2. **Conexión:** usar cadena/credenciales de **solo lectura de staging** entregadas por gestor seguro (`STAGING_DB_URL`), nunca la de producción; no imprimir la variable ni la contraseña; evitar historial de shell con secretos (`HISTFILE`/variables de entorno controladas).
3. **Guardas mínimas antes de ejecutar (futuro):**
   - Confirmar `STAGING_PROJECT_REF` no vacío y `!= rpcivoqkuwwkyfmqprcz` (comparación explícita y doble verificación).
   - Confirmar que `STAGING_DB_URL`/host contiene el project-ref de staging confirmado y no el de producción.
   - Verificar de nuevo en pantalla/gestor que el destino es staging antes de iniciar.
4. **Almacenamiento:** archivo fuera del repositorio, en ruta/local autorizado con permisos restrictivos (`chmod 600`/`700`), nombre con entorno/fecha (sin secretos), checksum SHA-256 y tamaño registrados; retención hasta aprobación de cierre de staging.
5. **Validación tras el volcado:** comprobar que el archivo no está vacío, que el checksum coincide y que se puede listar su contenido (`pg_restore --list`) sin errores; registrar resultado sanitizado.

---

## 4. Configuración Supabase

- Registrar en documento/gestor seguro (sin secretos): project-ref, URL, organización, región, versión PostgreSQL, extensiones (`pg_cron`, `pg_net`, `vault`, `pgcrypto`, `uuid-ossp`, etc.), configuración de Auth (`site_url`, redirects, OTP), configuración de funciones (`verify_jwt` de las 2 CE), `cron.job` de staging (listado de nombres/horarios, marcando cuáles son ajenos a CE y deben desprogramarse), políticas/grants RLS relevantes.
- Respaldar la configuración declarativa en el repositorio solo si no contiene secretos; los valores sensibles (service role, claves IA, contraseñas) permanecen en gestor seguro.
- Verificar que la configuración registrada no contiene referencias a producción (`rpcivoqkuwwkyfmqprcz`) ni dominios/correos productivos.

---

## 5. Auth

- **Alcance:** usuarios sintéticos de staging por rol (`admin`, `owner`, `tecnico`, `auditor`, `read_only` interno, `read_only` portal, cliente portal, anon sin usuario) y sus filas en `profiles`.
- **Respaldo:** los usuarios viven en el esquema `auth` de la base de staging (incluido en el respaldo lógico si se cubre `auth`) y/o se recrean con procedimiento reproducible documentado; las credenciales/contraseñas de prueba se guardan en gestor seguro, nunca en el repositorio ni en evidencia.
- **Configuración:** `site_url`, redirect URLs, plantilla OTP/`otp_length`/`otp_exp` y proveedor de correo/sink de staging quedan registrados por nombre/valor no secreto.
- **Reglas:** no reutilizar usuarios reales ni tokens/JWT de producción; no enviar OTP/correos reales; restaurar/crear Auth únicamente en staging confirmado; si se cambia proveedor de correo, volver a sink/deshabilitado según plan.

---

## 6. Storage

- CE no usa Storage; solo se incluye si la regresión base de staging requiere buckets/objetos.
- Si aplica: respaldar solo buckets/objetos **sintéticos** de staging, con manifiesto de nombres/tamaños/checksums y políticas; verificar que no se copian objetos/buckets productivos.
- Si no aplica: dejar constancia explícita de que Storage no se usa en el alcance CE y que no se importan buckets productivos.
- La restauración de Storage, si aplica, debe hacerse solo en staging confirmado y nunca sobre buckets productivos.

---

## 7. Edge Functions

- El código de las dos funciones CE (`process-customer-interaction`, `intelligence-copilot`) y módulos `_shared/*` se respalda mediante el **commit versionado `d90f011`** (y el artefacto/commit aprobado que se use en Fase 3.1); no se copian secretos ni se versionan valores de entorno.
- Registrar lista exacta de funciones desplegadas en staging (solo las dos CE por esta iniciativa), versión/commit de despliegue, configuración `verify_jwt=true` y ausencia de funciones excluidas.
- Para recuperación: redesplegar desde el commit aprobado y restaurar secretos/configuración por nombre desde gestor seguro; no reutilizar funciones/secretos productivos.
- Si se requiere rollback de funciones: retirar/redeplegar solo en staging con autorización; no afecta datos de base por sí mismo.

---

## 8. Secretos y procedimiento de recuperación

- **Fuentes canónicas:** Edge Function secrets y/o `ia_api_key_*` en `knowledge_config` (BD) para IA; Vault de staging para cron (`resumen_itsm_base_url`, `intelligence_cron_service_key`); SMTP/sink de pruebas; credenciales de Auth solo si aplica. **Elegir una sola fuente canónica para IA y documentarla** (la BD tiene prioridad sobre variables de entorno en `ai-proveedores.ts`).
- **Respaldo de secretos:** no se copian valores a archivos legibles del repo; se respalda solo la lista de nombres/ubicación y el responsable. Los valores se conservan en el gestor de secretos autorizado o se regeneran/rotan.
- **Recuperación (solo con autorización y en staging):**
  1. Recrear/actualizar secretos de staging por nombre con valores de pruebas exclusivos; nunca copiar valores de producción.
  2. Verificar por lista de nombres (nunca imprimir valores) que existen y pertenecen a staging.
  3. Si hay sospecha de exposición, rotar el secreto en la cuenta de pruebas y actualizar staging; detener pruebas.
  4. Verificar que `APP_ENV=staging` y `ALLOWED_ORIGIN` corresponden al dominio staging.
- **Regla:** el respaldo de base de datos puede contener `knowledge_config` con claves si se elige esa fuente; tratar el archivo como sensible (cifrado/permisos restringidos) y no conservarlo más tiempo del necesario; preferir Edge secrets o rotar claves si el respaldo se comparte.

---

## 9. Validación de integridad

Antes de dar por válido un respaldo de staging (futuro):

- Verificar existencia, tamaño > 0, checksum SHA-256 registrado y comparación al copiar/restaurar.
- Listar contenido con `pg_restore --list` (o equivalente) y confirmar que incluye tablas, funciones, triggers, políticas RLS, grants, extensiones y `supabase_migrations.schema_migrations`.
- Verificar que el respaldo corresponde al entorno staging confirmado (host/ref de staging, fecha/hora, commit/config registrada).
- Comprobar que no contiene datos reales de clientes (muestreo/conteos sintéticos) ni secretos impresos en evidencia.
- Registrar operador, fecha/hora, comando sin secretos, checksum, tamaño, ubicación de almacenamiento restringido y resultado.

---

## 10. Restauración

**BACKUP STAGING: NO CONFIRMADO. RESTAURACIÓN STAGING: NO PROBADA.** Este procedimiento **no se ha ejecutado** y requiere autorización explícita.

### 10.1 Controles obligatorios anti-producción (antes de cualquier restauración)

1. **Verificación obligatoria del project-ref:** confirmar de forma explícita y dos veces que el destino es el proyecto staging confirmado y que `STAGING_PROJECT_REF` no está vacío y es distinto de `rpcivoqkuwwkyfmqprcz`. Si hay duda, **STOP**.
2. **Validación de URL/host:** confirmar que la URL de conexión/API corresponde a `https://<STAGING_PROJECT_REF>.supabase.co` y no contiene el host de producción; mostrar solo el host/ref enmascarado si es necesario, nunca credenciales.
3. **Doble confirmación humana:** antes de ejecutar cualquier procedimiento destructivo o de restauración, obtener confirmación verbal/escrita de **dos personas** (operador y revisor/responsable) registrando nombres/roles, hora, objetivo staging y comando aprobado. Una sola persona no puede autorizar ni ejecutar la restauración.
4. **Prohibiciones absolutas:** no restaurar sobre producción `rpcivoqkuwwkyfmqprcz`; no ejecutar `supabase db reset` en staging ni producción; no reutilizar respaldos de producción; no desactivar `ON_ERROR_STOP` en scripts SQL sin revisión.
5. **Respaldo previo del estado actual:** si se va a restaurar staging existente, tomar/verificar un respaldo del estado actual de staging y su checksum antes de sobrescribir.
6. **Ventana y aislamiento:** confirmar que staging no tiene tráfico real, integraciones productivas activas, IA/cron activos ni pruebas en curso; comunicar ventana y responsable.

### 10.2 Procedimiento de restauración en instancia desechable (ensayo obligatorio antes de restaurar staging real)

1. Confirmar el respaldo y su checksum (paso 9).
2. Crear una instancia PostgreSQL/Supabase **desechable** (contenedor local o proyecto staging temporal autorizado, nunca producción; sin conexiones a servicios productivos).
3. Restaurar el respaldo en la instancia desechable con `pg_restore`/equivalente y `ON_ERROR_STOP=1` cuando aplique; capturar log sin secretos.
4. Verificar arranque sin errores, `supabase_migrations.schema_migrations`, catálogo de tablas/funciones/triggers/políticas RLS/grants/extensiones y conteos de referencia; comparar con el entorno de origen y documentar diferencias.
5. Verificar que no hay datos reales ni referencias a producción; probar al menos una consulta/RPC representativa (con datos sintéticos) y, si aplica, `pg_cron`/Vault de staging.
6. Destruir la instancia desechable al terminar (trap/limpieza) y registrar evidencia sanitizada.

### 10.3 Restauración real de staging (solo autorización explícita posterior)

1. Cumplir 10.1 y tener ensayo 10.2 aprobado.
2. Restaurar en el proyecto staging confirmado según mecanismo acordado (snapshot administrado o `pg_restore`); registrar inicio/fin, operador, revisor y comando sin secretos.
3. Ejecutar validaciones posteriores (sección 11) y comparar con el estado previo.
4. Si falla o hay duda de destino/estado, **STOP**, no continuar y activar rollback (sección 13) reportando el incidente.

---

## 11. Pruebas posteriores a la restauración

- **Base de datos:** `schema_migrations` coincide con el estado respaldado; tablas base + CE (5 tablas y vista), funciones, triggers, RLS, grants/privilegios y extensiones presentes; conteos de filas sintéticas coinciden; `ia_experiencia_habilitado=false` y sin cron CE si así estaba.
- **Auth/RLS:** login de usuario sintético y validación mínima de matriz de roles con JWT de staging; denegación a `anon`/no staff; sin uso de tokens productivos.
- **PostgREST:** RPCs/columnas clave visibles tras recarga; códigos de error/permissible esperados.
- **Edge Functions/secretos:** solo las dos CE desplegadas (si aplica al estado restaurado), `verify_jwt=true`, secretos por nombre presentes y pertenecientes a staging, sin exposición en logs/respuestas.
- **Storage/Vault/cron:** si existen en el estado respaldado, verificar contenidos sintéticos/secretos de staging/cron auditado y ausencia de jobs productivos.
- **Aislamiento:** revisar que ningún componente quedó apuntando a producción; confirmar `cron.job` y configuración sin referencias productivas.
- **Evidencia:** registrar resultados sanitizados, diferencias, incidentes y aprobación del revisor; conservar respaldo hasta cierre.

---

## 12. Criterios de aceptación

Un respaldo/restauración de staging se considera aceptable solo si:

1. Respaldo tomado inmediatamente antes del cambio, con tamaño/checksum y almacenamiento seguro fuera del repo.
2. Restauración de ensayo completada sin errores en instancia desechable, con paridad de esquema/objetos/permisos/extensiones y conteos verificada y documentada.
3. Evidencia sanitizada con fecha/hora, operadores, comandos sin secretos, checksums y diferencias (si las hay) revisada por el responsable.
4. Cero contacto con producción y cero datos reales/secretos productivos en respaldo o restauración.
5. Procedimiento de rollback documentado y probado (o ensayado en desechable) y autorización explícita registrada.
6. **Mientras alguno de estos criterios no se cumpla:** `BACKUP STAGING: NO CONFIRMADO` y `RESTAURACIÓN STAGING: NO PROBADA`; no se autoriza aplicar migraciones ni cambios en staging.

---

## 13. Procedimiento de rollback

1. **Disparadores:** error o interrupción de migración/despliegue; corrupción o pérdida de datos; acceso no autorizado o fuga de datos/secretos; cron/integración apuntando a producción; efectos no previstos en tickets/correo/SLA; cualquier resultado FAIL de seguridad/privacidad.
2. **Contención inmediata (con autorización):** detener IA y cron de staging (`select public.configurar_procesamiento_experiencia(false);` como admin/owner de staging, o desprogramar cron de staging con autorización); detener invocaciones/pruebas; no continuar pasos; conservar evidencia.
3. **Evaluar alcance:** registrar migraciones/objetos/funciones/secretos afectados; comparar con respaldo verificado y estado previo documentado; no improvisar `DROP TABLE`/borrados masivos ni migraciones inversas no revisadas.
4. **Recuperación preferente:** restaurar el respaldo verificado de staging (sección 10) en staging confirmado, aplicando de nuevo las guardas anti-producción y doble confirmación humana.
5. **Rollback funcional de funciones/frontend/secretos (solo staging, con autorización):** redeploy de la versión/commit anterior o retiro de las dos CE; revertir configuración Vercel staging/dominio staging al estado previo (sin tocar producción); revocar/rotar y retirar secretos creados en staging, sustituyéndolos solo por secretos de pruebas válidos (nunca de producción).
6. **Validación posterior:** repetir sección 11 y verificaciones de aislamiento; confirmar IA `false`, cron de experiencia ausente/aislado, funciones excluidas no desplegadas, sin datos reales, sin secretos expuestos en logs/artefactos.
7. **Cierre:** documentar causa, acciones, diferencias, evidencias sanitizadas, responsables y autorización; conservar respaldo y decidir si se reintenta o se detiene staging. **No usar producción como destino ni fuente de restauración.**

---

## Estado de este plan

- **BACKUP STAGING: NO CONFIRMADO.**
- **RESTAURACIÓN STAGING: NO PROBADA.**
- **No se ejecutó ningún respaldo, restauración, comando remoto ni cambio de configuración en esta fase.**
- Producción `rpcivoqkuwwkyfmqprcz` intacta; worktree IMAP intacto.
