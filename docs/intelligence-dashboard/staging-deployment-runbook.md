# Runbook de despliegue controlado en staging

**Estado:** procedimiento preparado, **no ejecutado**; staging **no desplegado**.
Actualizado en Fase 2.7 (alistamiento) y revisado en Fase 3.0.1 (referencia de commit, guardrails y documentos de apoyo).
**Fecha:** 2026-12-29 / 2026-12-30 (UTC)
**Rama:** `feature/komanda-intelligence-dashboard`
**Commit de consolidación vigente:** `d90f011cce382a563be679e0263f504368a2ea54` (`d90f011`), que incorpora Fases 2.4–2.8 tras el commit de Fase 2.9 (HEAD base histórico `304dff1`, sin esas correcciones; no usar para staging).
**Project-ref de producción prohibido en este runbook:** `rpcivoqkuwwkyfmqprcz`

> **Puerta obligatoria:** no ejecutar ningún paso hasta completar
> `staging-requirements.md`, confirmar el project-ref de staging y recibir
> autorización explícita del usuario. Este documento no autoriza por sí mismo
> ninguna operación remota. No ejecutar `supabase db reset` en staging ni en
> producción, no usar credenciales de producción, no tocar la rama IMAP y no
> hacer merge ni PR. **BACKUP STAGING: NO CONFIRMADO. RESTAURACIÓN STAGING: NO PROBADA.**
>
> **Referencias Fase 2.6/2.7/3.0.1:** `privacy-security-audit-phase-2-6.md`
> (H-25-01/H-25-02 corregidos y validados localmente),
> `staging-readiness-audit-phase-2-7.md` (alistamiento y bloqueos),
> `staging-discovery-phase-3-0.md` (hallazgos H-30-01..18),
> `staging-remediation-phase-3-0-1.md` (remediación documental y plan de 10 puertas),
> `staging-validation-matrix.md` (casos, resultados esperados y evidencia),
> `staging-infrastructure-matrix.md`, `staging-backup-restore-plan.md` y
> `staging-environment-variables.md`.

## 0. Guardas globales

Antes de cualquier comando remoto, definir variables en la sesión autorizada:

```bash
: "${STAGING_PROJECT_REF:?Definir STAGING_PROJECT_REF antes de continuar}"
test "$STAGING_PROJECT_REF" != "rpcivoqkuwwkyfmqprcz" || {
  echo "ABORTADO: el project-ref es producción" >&2
  exit 1
}
printf '%s\n' "$STAGING_PROJECT_REF"
```

Reglas para todos los pasos:

- Pasar siempre `--project-ref "$STAGING_PROJECT_REF"` de forma explícita; no
  confiar en `supabase link` ni en `supabase/.temp/linked-project.json`.
- No usar un `SUPABASE_ACCESS_TOKEN`, `service_role`, contraseña de base de datos
  ni clave IA de producción en la sesión de staging.
- No pegar tokens, contraseñas, `service_role` ni claves IA en comandos visibles,
  capturas, tickets, chat ni archivos versionados.
- No usar `supabase db reset`. Las pruebas de restauración se hacen en una
  instancia desechable.
- No ejecutar `git push`, merge ni PR en esta fase. No modificar la rama
  `feat/imap-recepcion-produccion` ni su worktree.
- Registrar por paso: fecha/hora, operador, comando (sin secretos), resultado,
  evidencia sanitizada e incidencias.
- Cualquier resultado inesperado activa el **STOP** del paso y su reversión
  antes de continuar.

## 1. Resumen de pasos, criterios de éxito y reversión

| Paso | Acción | Criterio de éxito | Reversión / STOP |
| --- | --- | --- | --- |
| 1 | Verificar proyecto y entorno | Ref/URL staging confirmados, distintos de producción, credenciales dedicadas, commit correcto, guardas activas | No hay cambios; abortar si hay duda o mezcla con producción |
| 2 | Verificar respaldo y restauración | Respaldo íntegro con checksum y restauración verificada en instancia desechable | Si falla, no continuar; corregir respaldo/restauración |
| 3 | Revisar estado inicial de migraciones | Historial remoto leído y plan dry-run coincide solo con migraciones revisadas; sin deriva inesperada | No hay cambios; abortar y reconciliar historiografía/drift |
| 4 | Aplicar migración en staging | Migración aplicada con éxito, objetos/permisos/RLS presentes, IA en `false`, sin cron | Desactivar IA y cron; restaurar respaldo o ejecutar reversión SQL revisada con autorización |
| 5 | Desplegar dos Edge Functions | Ambas funciones activas en staging, `verify_jwt = true`, sin secretos expuestos | Retirar/revertir funciones solo con autorización; no afecta datos |
| 6 | Configurar secretos de staging | Vault y secretos IA de staging cargados, sin valores en repo/logs, verificados por nombre | Revocar/rotar claves de staging y borrar secretos creados en staging |
| 7 | Probar JWT y RLS reales | Matriz completa de roles pasa por PostgREST/Edge Functions; anon bloqueado; sin filas para no autorizados | Limpiar fixtures; si hay fallo crítico, desactivar IA y detener despliegue |
| 8 | Probar cron y procesamiento | Activación admin programa cron; procesamiento, fallback, reintentos, dead-letter, lock e idempotencia pasan; desactivación desprograma | `configurar_procesamiento_experiencia(false)`; verificar cron eliminado; limpiar jobs/datos o restaurar respaldo |
| 9 | Validar Dashboard y copiloto | UI y copiloto funcionan por rol; filtros/calidad de datos correctos; sin PII indebida en payload; usuarios no autorizados bloqueados | Revertir despliegue/entorno del frontend staging; corregir y repetir; no tocar producción |
| 10 | Regresión de correo, tickets y SLA | Alta/reapertura, comentarios, correo de prueba y SLA conservan comportamiento; sin bloqueo por triggers | Desactivar IA/cron y, si la migración causa regresión, restaurar respaldo o revertir con autorización |

---

## Paso 1. Verificar proyecto y entorno

**Objetivo:** confirmar que todas las operaciones apuntan exclusivamente a
staging y que las credenciales son dedicadas.

**Precondiciones:** checklist `staging-requirements.md` completo y autorización
explícita recibida.

**Acciones planificadas (solo lectura, cuando se autorice):**

1. Confirmar con el responsable el valor de `STAGING_PROJECT_REF` y la URL base
   `https://<STAGING_PROJECT_REF>.supabase.co`.
2. Verificar en el gestor de secretos que el token de Supabase, la contraseña de
   BD, `anon`/publishable, `service_role` y las claves IA son de staging, no de
   producción.
3. Verificar que el entorno no contiene variables de producción 
   (`VITE_SUPABASE_URL` del proyecto Vercel productivo, `SERVICE_ROLE_KEY` o
   tokens de producción).
4. Comprobar el commit y el estado del repositorio:
   ```bash
   git status --short
   git branch --show-current   # debe ser feature/komanda-intelligence-dashboard
   git log --oneline -1        # esperado: d90f011 (o commit aprobado posterior que lo incluya)
   ```
   El commit de consolidación `d90f011` ya incorpora los cambios aprobados de
   Fases 2.4–2.8 (Fase 2.9). Las adiciones documentales de Fases 3.0/3.0.1
   pueden permanecer sin commit según la autorización vigente; no debe haber
   cambios locales de código, SQL, configuración ni pruebas sin aprobar.
   El HEAD base histórico `304dff1` **no** contiene esas correcciones
   (versionado, sanitización, idempotencia H-25-01 y contrato H-25-02): no
   desplegar desde `304dff1`.
5. Confirmar que la rama/worktree IMAP no se modifica y que no hay merge/PR.
6. Confirmar que el frontend de staging usará variables `VITE_*` de staging
   (ver `staging-environment-variables.md`) y que no hay fallback a producción.

**Criterios de éxito:**

- Project-ref no vacío y distinto de `rpcivoqkuwwkyfmqprcz`; URL y credenciales
  corresponden al proyecto staging confirmado.
- No hay credenciales de producción cargadas en la sesión.
- Commit `d90f011` verificado (o commit aprobado posterior que lo incluya) y
  árbol de trabajo sin cambios no autorizados de código/SQL/configuración/pruebas.
- Evidencia registrada sin secretos.

**Reversión / STOP:** no hay cambios remotos. Si algo no coincide, detener y
solicitar confirmación; nunca "corregir" apuntando a producción.

---

## Paso 2. Verificar respaldo y restauración

**Objetivo:** garantizar que existe una copia recuperable antes de modificar
staging.

**Precondiciones:** paso 1 aprobado.

**Acciones planificadas (con autorización):**

1. Tomar snapshot/backup de staging o, si no existe respaldo administrado,
   generar un `pg_dump` lógico con `STAGING_DB_URL` de staging (sin imprimir la
   variable ni la contraseña). Guardar archivo fuera del repositorio.
2. Calcular y registrar checksum del archivo y tamaño.
3. Restaurar el respaldo en una instancia PostgreSQL/Supabase desechable:
   - verificar que la restauración termina sin errores;
   - comparar lista de tablas/extensiones/funciones y conteos de referencia con
     staging;
   - comprobar `supabase_migrations.schema_migrations`.
4. Confirmar que el respaldo se conservará hasta el cierre de staging.

**Criterios de éxito:**

- Respaldo tomado inmediatamente antes del cambio, con checksum registrado.
- Restauración en instancia desechable verificada y documentada.
- Conteos y estado de migraciones coinciden con staging.
- Evidencia de restauración almacenada de forma segura.

**Reversión / STOP:** si el respaldo o la restauración fallan, no continuar.
Corregir el mecanismo de respaldo; no aplicar la migración.

---

## Paso 3. Revisar estado inicial de migraciones

**Objetivo:** conocer el estado real de migraciones y confirmar que solo se
aplicará la migración de inteligencia (y migraciones previamente aprobadas).

**Precondiciones:** pasos 1 y 2 aprobados.

**Acciones planificadas (solo lectura, con autorización):**

```bash
supabase migration list --project-ref "$STAGING_PROJECT_REF"
supabase db push --dry-run --include-all --project-ref "$STAGING_PROJECT_REF"
```

1. Comparar el historial local (`supabase/migrations/`) con el remoto de
   staging.
2. Revisar que el plan `dry-run` incluya únicamente
   `20261229180000_customer_experience_intelligence.sql`,
   `20261229210000_customer_experience_privacy_versioning.sql` (Fase 2.2, en
   ese orden) y, si existieran, migraciones pendientes ya aprobadas de `main`
   (no aplicar cambios no revisados).
3. Confirmar que staging tiene el esquema base requerido (tablas de tickets,
   comentarios, perfiles, clientes, contactos, configuración, helpers RLS).
4. Verificar el estado inicial de `ia_experiencia_habilitado`, `pg_cron` y
   `pg_net` si ya existen.

**Criterios de éxito:**

- Historial remoto coincide con el esperado para el commit aprobado.
- Plan dry-run revisado y firmado; sin deriva inesperada ni migraciones ajenas.
- Estado inicial de IA (`false` o ausente) y extensiones documentado.

**Reversión / STOP:** no hay cambios. Ante deriva, migraciones no esperadas o
esquema base incompatible, detener y reconciliar antes de continuar.

---

## Paso 4. Aplicar la migración exclusivamente en staging

**Objetivo:** crear objetos, políticas, triggers y funciones de inteligencia en
staging sin activar IA ni cron.

**Precondiciones:** pasos 1–3 aprobados y autorización explícita para aplicar la
migración en staging. La IA debe estar desactivada
(`configurar_procesamiento_experiencia(false)`) o pausada durante la ventana de
migración/despliegue. Orden recomendado (H-23-01): desplegar primero las Edge
Functions nuevas y después aplicar la migración; si se aplica antes, mantener la
IA desactivada hasta el paso 5. La migración incluye `NOTIFY pgrst, 'reload
schema'` y un `DROP/ADD CONSTRAINT` único que requiere ventana controlada
(H-23-07): medir duración/bloqueo con volumen representativo y verificar que la
caché de esquema de PostgREST se recargó.

**Acciones planificadas:**

```bash
supabase db push --include-all --project-ref "$STAGING_PROJECT_REF"
```

1. Registrar timestamp de inicio/fin y salida del comando.
2. Verificar que no se ejecutó `db reset` y que el destino fue staging.
3. Comprobar objetos esperados: tablas `customer_interactions`,
   `customer_sentiment_analyses`, `customer_interaction_jobs`,
   `customer_experience_alerts`, eventos; vista; funciones y triggers; RLS
   habilitada.
4. Comprobar privilegios: `EXECUTE` revocado de `PUBLIC`/`anon`/`authenticated`
   en funciones internas; `UPDATE` de alertas limitado a columnas de
   seguimiento; `configurar_procesamiento_experiencia` ejecutable por
   `authenticated` pero autorizada solo a admin/owner.
5. Comprobar que `ia_experiencia_habilitado` no está activado y que no existe
   job `process-customer-interaction` en `cron.job` tras la migración.
6. Verificar `search_path` de funciones `SECURITY DEFINER` y revisar errores de
   migración.

**Criterios de éxito:**

- Migración aplicada con código de salida 0 y sin pasos pendientes.
- Todos los objetos y privilegios verificados.
- IA en `false` y sin cron programado.
- Evidencia registrada sin datos sensibles.

**Reversión / STOP:**

- Si falla a mitad: no continuar con los pasos 5–10; evaluar si hubo cambios
  parciales y restaurar el respaldo del paso 2 (con autorización) o aplicar
  reversión SQL revisada.
- Si se requiere revertir tras éxito: primero desactivar IA/cron y funciones;
  después restaurar respaldo o ejecutar una migración inversa revisada y
  aprobada. No borrar tablas/objetos sin respaldo verificado.

---

## Paso 5. Desplegar las dos Edge Functions

**Objetivo:** desplegar `process-customer-interaction` e
`intelligence-copilot` solo en staging, con `verify_jwt = true`.

**Precondiciones:** paso 4 exitoso; `STAGING_PROJECT_REF` verificado.

**Acciones planificadas:**

```bash
supabase functions deploy process-customer-interaction --project-ref "$STAGING_PROJECT_REF"
supabase functions deploy intelligence-copilot --project-ref "$STAGING_PROJECT_REF"
```

1. Confirmar que solo se despliegan esas dos funciones y que `verify_jwt = true`
   está declarado en `supabase/config.toml`.
2. Verificar el despliegue en staging (`functions list` o API de staging) y que
   la configuración desplegada exige JWT.
3. Comprobar que las respuestas y logs no exponen `service_role` ni claves.
4. Probar una llamada sin JWT y confirmar rechazo (401) antes de continuar.
5. Si la migración se aplicó antes que las funciones (orden no recomendado),
   verificar que los análisis generados en la ventana quedaron con
   `sanitizer_version = '1.0'` (legacy) y aparecen como obsoletos; nunca deben
   figurar como `'2.0'` (H-23-01). Si se siguió el orden recomendado, reactivar
   la IA solo después de este paso.

**Criterios de éxito:**

- Ambas funciones desplegadas en el proyecto staging.
- `verify_jwt` activo en configuración desplegada; sin JWT se rechaza.
- Sin secretos en respuestas, logs ni artefactos de despliegue.

**Reversión / STOP:** si el despliegue falla o expone información, no continuar.
Con autorización, retirar/revertir las funciones de staging o redesplegar la
versión anterior; esto no borra datos ni toca producción.

---

## Paso 6. Configurar secretos exclusivos de staging

**Objetivo:** habilitar el cron y el proveedor IA de pruebas con credenciales
exclusivas de staging.

**Precondiciones:** pasos 1–5 aprobados; claves de pruebas revisadas y con
límite de gasto; autorización explícita para crear secretos en staging.

**Acciones planificadas:**

1. Crear los secretos de Vault en staging (valores reales fuera del repo; nunca
   en migraciones ni chats):
   - `resumen_itsm_base_url` = `https://<STAGING_PROJECT_REF>.supabase.co`
   - `intelligence_cron_service_key` = `service_role` de staging.
2. Configurar claves del proveedor IA de pruebas en el mecanismo elegido:
   - Edge Function secrets (`OPENAI_API_KEY`/`ANTHROPIC_API_KEY`/`OPENROUTER_API_KEY`
     según proveedor), **o**
   - `knowledge_config` de staging (`ia_api_key_*`, tipo `secreto`).
   
   Elegir una sola fuente canónica para staging y documentarla; no duplicar
   claves de producción.
3. Configurar proveedor/modelo de experiencia de pruebas, temperatura y tokens
   dentro de los límites acordados. Fijar explícitamente
   `ia_experiencia_proveedor` y `ia_experiencia_modelo_<proveedor>` en staging
   (no asumir el modelo por defecto del código ni la disponibilidad actual de
   `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`; ver observación de
   Fase 2.7).
4. Configurar CORS estricto de staging: `APP_ENV=staging` y `ALLOWED_ORIGIN`
   con el origen exacto del frontend de staging (admite lista separada por
   comas; no usar `*`). Con `APP_ENV=staging` las Edge Functions rechazan
   orígenes no permitidos (403) o configuración ausente/inválida (503) en lugar
   de caer al fallback `*`. Verificar que el CSP del frontend staging permite
   conectarse a la URL de staging y no contiene el host de producción; puede
   generarse localmente con
   `STAGING_SUPABASE_URL=https://<staging> node scripts/vercel-csp-staging.mjs --out <ruta-fuera-del-repo>/vercel.json`
   sin modificar el `vercel.json` versionado.
5. Verificar solo por nombre que los secretos existen (`supabase secrets list`
   o consulta de nombres en Vault); no imprimir valores.
6. Confirmar que ningún secreto quedó en logs, historial de shell, archivos del
   repo ni variables del frontend.

**Criterios de éxito:**

- Secretos de Vault apuntando a la URL y `service_role` de staging.
- Claves IA de pruebas configuradas con límite de gasto/cuota.
- Lista de nombres verificada; valores nunca mostrados.
- `git status` sin secretos ni archivos sensibles.

**Reversión / STOP:** si un valor es incorrecto o se sospecha exposición,
revocar/rotar la clave de staging, actualizar el secreto y detener las pruebas
hasta confirmar. No usar claves de producción como reemplazo.

---

## Paso 7. Probar JWT y RLS reales

**Objetivo:** validar autorización real de PostgREST, tablas, RPCs y Edge
Functions con JWT emitidos por Auth de staging.

**Precondiciones:** pasos 1–6 aprobados; usuarios y fixtures sintéticos de
staging creados.

**Acciones planificadas:**

1. Crear en Auth de staging los usuarios de prueba:
   `admin`, `owner`, `tecnico`, `auditor`, `read_only` interno,
   `read_only` con correo coincidente con cliente del ticket, cliente portal y
   un cliente anónimo (sin sesión). Asignar `profiles.role` correcto.
2. Crear ticket/cliente/contacto sintéticos con correos de staging y un
   comentario público/interno de prueba.
3. Obtener JWT reales de cada usuario mediante Auth de staging; no reutilizar
   tokens de producción ni guardarlos en el repositorio.
4. Ejecutar la matriz por PostgREST/RPCs:
   - `admin`, `owner`, `tecnico`, `auditor`: lectura permitida según RLS;
     `customer_experience_alerts_feed`, overview y timeline responden;
   - `auditor`: sin `UPDATE` de alertas; `admin`/`owner`/`tecnico` solo columnas
     de seguimiento;
   - `read_only` interno y de otro cliente: 0 filas y sin acceso a timeline;
   - cliente portal: 0 filas en tablas/vistas/RPCs de inteligencia;
   - `anon`: rechazo 401/403 en tablas, RPCs y Edge Functions.
5. Verificar el contrato real de permisos (H-25-02) con roles de staging y
   `has_function_privilege` / pruebas reales:
   - `registrar_customer_interaction`, `clasificar_*` y helpers internos:
     `EXECUTE` revocado de `PUBLIC`, `anon`, `authenticated` y **también
     denegado para `service_role`**; solo los invocan triggers y funciones
     `SECURITY DEFINER` como owner `postgres`.
   - Cola/backfill/métricas administrativas (`reclamar`, `liberar`, `fallar`,
     `completar`, `encolar_interacciones_historicas`,
     `customer_experience_analyses_obsoletas`, `reprocesar_customer_experience`,
     `configurar_procesamiento_experiencia`): `service_role` puede ejecutar; las
     administrativas exigen `admin`/`owner` cuando hay `authenticated`.
   - `anon` no debe poder ejecutar ninguna RPC de inteligencia.
6. Probar `process-customer-interaction` con usuario autenticado (403) y con
   `service_role` de staging (permitido); probar `intelligence-copilot` con
   staff (200), portal/read_only (403) y anon (401). Probar que un flujo por
   trigger (alta de ticket/comentario) invoca `registrar_customer_interaction`
   correctamente sin exponerla a `service_role` ni a PostgREST.
7. Comparar `profiles`/JWT y revisar que ninguna respuesta exponga
   `service_role` ni claves.

**Criterios de éxito:**

- Toda la matriz de roles coincide con lo esperado.
- No hay acceso cruzado ni filas visibles para no autorizados.
- Funciones internas no invocables por `anon`/`authenticated`.
- Códigos HTTP y errores son correctos y sanitizados.
- Evidencia registrada sin JWT ni tokens.

**Reversión / STOP:** limpiar usuarios/fixtures de prueba si es necesario. Ante
cualquier acceso no autorizado o filtración, **STOP**, desactivar IA/cron,
reportar y no continuar a los pasos 8–10 hasta corregir y repetir.

---

## Paso 8. Probar cron y procesamiento

**Objetivo:** validar activación explícita, programación/desprogramación de
cron y ciclo completo de trabajos con proveedor IA de pruebas.

**Precondiciones:** pasos 1–7 aprobados; `pg_cron`/`pg_net` verificados;
proveedor de pruebas configurado; IA inicialmente en `false`.

**Acciones planificadas:**

1. Verificar con `read_only`/staging:
   - `ia_experiencia_habilitado = false` y `cron.job` sin
     `process-customer-interaction`;
   - crear un comentario público sintético: la interacción debe quedar
     `skipped` sin job (comportamiento con IA deshabilitada).
2. Como `admin`/`owner` en staging, invocar
   `select public.configurar_procesamiento_experiencia(true);` y verificar:
   - `habilitado=true`, `cron_programado=true`;
   - job `process-customer-interaction` presente en `cron.job`;
   - si `pg_cron`/`pg_net` faltan, el resultado debe informar el motivo y la
     prueba de cron queda bloqueada/documentada.
3. Crear comentarios/descripciones sintéticas públicas con diversos roles y
   verificar creación de interacciones `pending` y jobs encolados; comentario
   interno/auditor/`system` deben quedar excluidos.
4. Procesar por cron (esperar ejecución) o, para aislar, invocar manualmente el
   endpoint con `service_role` de staging y `{"batch_size": 5}`; verificar:
   - análisis `completed`, alertas/eventos generados;
   - log y payload capturado del proveedor simulado/de pruebas sin PII original
     ni título del ticket;
   - evidencia validada contra el contenido enviado.
5. Probar idempotencia: reintento del mismo trabajo no duplica análisis; edición
   de comentario genera nuevo hash/trabajo y supera el anterior.
6. Probar fallo del proveedor: clave inválida/cuota simulada, respuesta
   inválida y timeout; verificar reintentos con backoff, fallback explícito si
   está configurado y `dead_letter` tras el máximo de intentos, sin afectar
   tickets ni comentarios.
7. Probar recuperación de lock: simular un job `processing` con `locked_at` de
   más de 15 minutos (fixture en staging) y verificar que el siguiente claim lo
   recupera con `attempts` incrementado; con 10 minutos no debe recuperarlo.
8. Desactivar como `admin`/`owner`:
   `select public.configurar_procesamiento_experiencia(false);` y verificar
   `habilitado=false`, cron desprogramado, y que un comentario nuevo queda
   `skipped` sin job.
9. Verificar que no quedan llamadas a proveedores de producción ni secretos
   expuestos.

**Criterios de éxito:**

- Activación/desactivación solo por admin/owner y con resultado esperado.
- Cron programado/desprogramado correctamente si existen extensiones.
- Ciclo completo procesa con payload mínimo sin PII no autorizada.
- Reintentos, fallback, dead-letter, lock de 15 min e idempotencia verificados.
- Ningún fallo bloquea correo, tickets ni comentarios.
- Evidencia sanitizada registrada.

**Reversión / STOP:**

- Desactivar siempre al terminar o ante fallo:
  `select public.configurar_procesamiento_experiencia(false);`
- Confirmar que `cron.job` ya no contiene el job.
- Limpiar jobs/análisis/fixtures de staging o restaurar el respaldo si el estado
  quedó inconsistente (con autorización).
- Si el fallo afecta datos o permisos, detener y no continuar al paso 9.

---

## Paso 9. Validar Dashboard y copiloto

**Objetivo:** comprobar la experiencia real en navegador con frontend de
staging y usuarios de todos los roles.

**Precondiciones:** pasos 1–8 aprobados; frontend de staging desplegado con
variables de staging y datos sintéticos procesados.

**Acciones planificadas:**

1. Abrir staging con `admin`, `owner`, `tecnico` y `auditor`:
   - dashboard inteligente visible, widgets con datos reales de staging,
     cobertura y `data_quality` visible;
   - filtros por fecha/cliente/sucursal/agente/canal/sentimiento/riesgo
     aplicados de forma coherente en overview y feed de alertas;
   - timeline del ticket y evidencia se muestran según rol;
   - acciones de alertas permitidas según rol y denegadas a auditor.
2. Abrir con `read_only` interno, portal y `anon`: sin acceso a la sección,
   sin datos de inteligencia, sin timeline.
3. Revisar estados vacíos (sin datos) y que no se invoque IA innecesariamente.
4. Probar `intelligence-copilot` con preguntas sugeridas y una pregunta con un
   nombre/dirección ficticios para evaluar el comportamiento actual; verificar
   que el contexto enviado no incluye nombres de cliente/agente, títulos, UUIDs
   ni texto libre de clientes.
5. Revisar en Network/consola que no aparezcan `service_role`, claves IA,
   tokens de staging en logs ni respuestas con PII cruda de otros clientes.
6. Guardar capturas y evidencia sanitizada.

**Criterios de éxito:**

- Navegación, filtros, widgets, timeline y alertas funcionan por rol.
- Usuarios no autorizados no ven ni obtienen datos.
- Copiloto responde sin PII no autorizada y respeta RLS.
- Sin errores de consola bloqueantes ni exposición de secretos.

**Reversión / STOP:** si hay un fallo de privacidad o autorización, **STOP**,
desactivar IA/cron y no pasar al paso 10 hasta corregir. Revertir el despliegue
o variables del frontend de staging (sin tocar producción); limpiar datos si
corresponde.

---

## Paso 10. Regresión de correo, tickets y SLA

**Objetivo:** confirmar que la integración de inteligencia no altera recepción
de correo, creación/reapertura de tickets, comentarios, prioridad/SLA ni
notificaciones.

**Precondiciones:** pasos 1–9 aprobados; canales de correo de prueba o sink
disponibles; sin IMAP de producción.

**Acciones planificadas:**

1. Simular recepción de correo de prueba con remitente y contenido sintéticos
   (webhook/Resend de staging o fixture equivalente); verificar creación de
   ticket/comentario y clasificación de interacción. No conectar IMAP de
   producción.
2. Crear ticket desde portal con usuario de pruebas; verificar estado, cliente,
   notificación/sink y que el trigger de inteligencia no bloquea la operación.
3. Añadir comentarios públicos de agente/cliente y comentarios internos;
   verificar que se guardan, notifican según configuración de prueba y que solo
   los públicos elegibles generan interacciones/jobs cuando IA está activa.
4. Reabrir/cerrar ticket, cambiar estado/prioridad y verificar que SLA,
   prioridad y cálculos existentes conservan el comportamiento respecto a la
   línea base registrada antes de la migración.
5. Verificar que errores simulados del procesador IA no afectan correo,
   tickets, comentarios ni notificaciones.
6. Revisar logs de staging sin contenido sensible y comparar resultados contra
   la línea base de staging.

**Criterios de éxito:**

- Recepción de correo y creación/reapertura de tickets funcionan como antes.
- Comentarios, prioridad, SLA y notificaciones no cambian de comportamiento.
- Fallos de IA quedan aislados del camino crítico.
- Sin conexiones ni envíos a producción.
- Evidencia de regresión registrada.

**Reversión / STOP:** si aparece regresión atribuible a la migración o a los
triggers, desactivar IA/cron, restaurar el respaldo de staging del paso 2 o
aplicar la reversión aprobada; documentar el incidente. No continuar a cierre
ni autorizar producción.

---

## Cierre de staging: criterios de aceptación

Para declarar staging validado se requiere:

1. Los 10 pasos ejecutados con evidencia sanitizada y sin incidentes abiertos
   de severidad alta/crítica.
2. Matriz JWT/RLS completa aprobada para admin, owner, tecnico, auditor,
   `read_only` interno, `read_only` portal, cliente portal y `anon`.
3. `verify_jwt = true` confirmado en las funciones desplegadas y sin
   `service_role` expuesta.
4. Cron real programado/desprogramado y procesamiento completo verificados (o
   bloqueo de extensiones documentado y aceptado).
5. Reintentos, fallback, dead-letter, recuperación de lock de 15 minutos e
   idempotencia verificados.
6. Regresión de correo/tickets/SLA sin cambios funcionales no aprobados.
7. Payload real de proveedor de pruebas revisado: sin PII no autorizada ni
   título del ticket; logs sin contenido original.
8. Respaldo y restauración de staging conservados hasta cierre.
9. Decisión documentada sobre la propuesta de seudonimización de nombres y
   direcciones (implementarla antes de producción o aceptar formalmente el
   riesgo residual con política de datos).
10. Autorización explícita del usuario para cualquier fase posterior
    (producción, merge o PR). **Este runbook no autoriza producción.**

## Riesgos principales del despliegue en staging

| Riesgo | Señal de alarma | Control / reversión |
| --- | --- | --- |
| Confusión con producción | Ref/URL distinta a la esperada o variable de producción presente | Guardas del paso 0/paso 1, abortar antes de cualquier cambio |
| Respaldo no restaurable | Restauración falla o no coincide | No iniciar paso 4; corregir respaldo |
| Migración parcial o deriva | Error en `db push` o plan inesperado | Detener; restaurar respaldo o reversión revisada |
| Secreto expuesto | Valor visible en logs, repo o respuesta | Revocar/rotar clave de staging, detener pruebas |
| Cron apunta a URL equivocada | Job usa URL/servicio de producción | Desactivar IA/cron, corregir Vault de staging, repetir paso 6/8 |
| Fuga de PII al proveedor | Payload de prueba contiene PII original | STOP, desactivar IA/cron, corregir redacción; no avanzar a producción |
| Regresión en tickets/correo | Trigger bloquea inserción o altera notificación/SLA | Desactivar IA/cron, restaurar respaldo; documentar y corregir |
| Costo del proveedor de pruebas | Consumo supera límite | Cuota/tope en cuenta de pruebas, desactivar IA y rotar clave |

**Estado de ejecución:** ninguno de los pasos fue ejecutado en esta fase. No se
realizaron comandos remotos, migraciones, despliegues, cambios de secretos ni
modificaciones a producción o a la rama IMAP.
