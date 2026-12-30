# Despliegue

> **No ejecutar en producción sin autorización explícita del usuario.**
> Proyecto Supabase correcto en producción: `rpcivoqkuwwkyfmqprcz`.

## 0. Alcance y entornos (leer antes de ejecutar)

Este documento describe el procedimiento de **producción** y **no está
autorizado** mientras la validación en staging siga pendiente. El paquete
aprobado está consolidado en el commit `d90f011cce382a563be679e0263f504368a2ea54`
(`d90f011`, Fase 2.9); **staging no está desplegado** y no hay backup ni
restauración de staging confirmados (`BACKUP STAGING: NO CONFIRMADO.
RESTAURACIÓN STAGING: NO PROBADA`).

- Para preparar y validar un proyecto Supabase independiente usar:
  - `staging-requirements.md` (requisitos y puerta de entrada);
  - `staging-deployment-runbook.md` (10 pasos, criterios de éxito y reversión);
  - `staging-infrastructure-matrix.md`, `staging-backup-restore-plan.md` y
    `staging-environment-variables.md` (matrices y procedimientos Fase 3.0.1);
  - `staging-discovery-phase-3-0.md` y `staging-remediation-phase-3-0-1.md`
    (hallazgos H-30-01..18 y remediación documental).
- **Nunca usar `rpcivoqkuwwkyfmqprcz` como staging** ni credenciales de
  producción para pruebas.
- El estado actual de la validación está en
  `pre-deployment-security-audit.md` (secciones 12–14).
- La capa determinista de sanitización para proveedores IA de Fase 2.2 está
  implementada y documentada en
  `privacy-pseudonymization-proposal.md`, `security-and-privacy.md` y
  `privacy-security-audit-phase-2-2.md`; la capa NER avanzada sigue
  **pendiente** y no es anonimización completa.
- La migración de versionado de Fase 2.2/2.4
  (`20261229210000_customer_experience_privacy_versioning.sql`) está incluida
  en el commit `d90f011`, pero **no ha sido ejecutada** aún en staging ni en
  producción; debe validarse primero en staging con autorización explícita.
- **Orden seguro de transición de versiones (H-23-01):** desactivar primero la
  IA (`select public.configurar_procesamiento_experiencia(false);`) si está
  activa; después desplegar las Edge Functions nuevas (que envían
  `sanitizer_version = '2.0'`) y aplicar la migración; finalmente reactivar la
  IA si corresponde. Alternativamente, si se aplica la migración antes de
  desplegar funciones, mantener la IA desactivada hasta desplegar las funciones
  nuevas. Un payload de la Edge antigua sin `sanitizer_version` se guarda como
  versión legacy `'1.0'` (nunca `'2.0'`) y queda detectado como obsoleto por
  `customer_experience_analyses_obsoletas`/`reprocesar_customer_experience`.
- **Ventana de bloqueo (H-23-07):** la migración hace `DROP/ADD CONSTRAINT`
  sobre `customer_sentiment_analyses` para ampliar la clave única; toma bloqueo
  fuerte y valida el índice único. Ejecutar en ventana controlada, medir
  duración con volumen representativo en staging y verificar tras aplicar que
  `NOTIFY pgrst, 'reload schema'` refrescó PostgREST.
- **Git/hook pre-commit (H-23-10):** el hook `.githooks/pre-commit` ejecuta
  `scripts/bump-version.sh minor` y agrega automáticamente `VERSION`,
  `index.html`, `src/components/layout/AppSidebar.tsx` y `CHANGELOG.md` al
  commit. Para commits técnicos sin bump de versión usar
  `SKIP_VERSION_BUMP=1 git commit ...` y revisar el staged para evitar incluir
  esos archivos accidentalmente. No se modificó el hook en esta fase.

## 1. Verificación previa (solo producción, tras autorización)

```bash
git status --short
git branch --show-current   # feature/komanda-intelligence-dashboard
supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz
```

Revisar el plan: debe listar únicamente
`20261229180000_customer_experience_intelligence.sql`,
`20261229210000_customer_experience_privacy_versioning.sql` (en ese orden) y las
migraciones pendientes que ya estuvieran aprobadas en `main`.

## 2. Desplegar Edge Functions nuevas (con autorización)

Con la IA desactivada o pausada, desplegar primero las funciones nuevas (que
incluyen `sanitizer_version = '2.0'`):

```bash
supabase functions deploy process-customer-interaction --project-ref rpcivoqkuwwkyfmqprcz
supabase functions deploy intelligence-copilot --project-ref rpcivoqkuwwkyfmqprcz
```

`verify_jwt = true` ya está declarado en `supabase/config.toml`.

La Edge nueva es compatible con el esquema anterior: el campo adicional
`sanitizer_version` se ignora hasta aplicar la migración. Si se elige el orden
inverso (migración primero), no reactivar la IA hasta completar el despliegue
de las funciones; los análisis guardados con la Edge antigua quedarán como
versión legacy `'1.0'` y se marcarán obsoletos, nunca como `'2.0'`.

## 3. Aplicar migración (con autorización)

```bash
supabase db push --include-all --project-ref rpcivoqkuwwkyfmqprcz
```

La migración es idempotente en tablas/funciones/triggers/configuración, pero
`db push` solo debe ejecutarse tras aprobación humana y en ventana controlada
por el `DROP/ADD CONSTRAINT` único. El script termina con
`NOTIFY pgrst, 'reload schema'`.

## 4. Activar cron y procesamiento de forma explícita (solo admin/owner)

Tras desplegar funciones y aplicar la migración, reactivar de forma explícita.
La migración **no** crea el cron ni habilita la IA: `ia_experiencia_habilitado`
queda en `false` (o conserva el estado previo si se pausó manualmente; en
staging/producción nueva inicia en `false`). Para habilitar el cron cada 5 minutos se necesita que existan
`pg_cron` y `pg_net` y los secretos de Vault (crearlos fuera del repo, solo con
autorización y sin escribir valores reales en git):

```sql
-- Valores reales fuera del repo / gestor de secretos
select vault.create_secret('https://rpcivoqkuwwkyfmqprcz.supabase.co', 'resumen_itsm_base_url', 'URL base para crons ITSM');
select vault.create_secret('<SERVICE_ROLE_KEY>', 'intelligence_cron_service_key', 'Service role para procesador de experiencia');
```

Después, un `admin`/`owner` activa el procesamiento de forma deliberada:

```sql
-- Ejecutar como admin/owner (o desde Configuración → Proveedores IA)
select public.configurar_procesamiento_experiencia(true);
-- Resultado esperado: {"habilitado": true, "cron_programado": true, ...}
-- Para desactivar y desprogramar el cron:
select public.configurar_procesamiento_experiencia(false);
```

La RPC actualiza `ia_experiencia_habilitado`, programa/desprograma el job
`process-customer-interaction` y devuelve `cron_programado` y el motivo si
falta `pg_cron`, `pg_net` o secretos. Si no hay `pg_cron`, el procesador puede
invocarse manualmente desde backend con `Authorization: Bearer <service_role>`
y body `{"batch_size": 5}`. Mientras `ia_experiencia_habilitado = false`, la
función responde `omitido` y no llama al proveedor IA.

## 5. Configurar proveedores IA

En Configuración → Proveedores IA:

- Confirmar proveedor/modelo/clave del asistente (OpenAI, Anthropic u
  OpenRouter).
- Sección «Experiencia del cliente»:
  - el análisis inicia desactivado; activarlo desde el interruptor solicita la
    RPC segura `configurar_procesamiento_experiencia` y programa el cron solo si
    existe infraestructura; desactivarlo desprograma el cron;
  - opcionalmente elegir proveedor/modelo independiente (vacío = heredar del
    asistente);
  - opcionalmente configurar proveedor/modelo de respaldo;
  - ajustar temperatura (por defecto 0.1) y máximo de tokens (1200).

Sin claves válidas, los trabajos quedan en reintento/dead-letter sin afectar
correos, tickets ni comentarios.

### Comportamiento de modelos IA (F-27-02)

- **Defaults del adaptador (`ai-proveedores.ts`):** OpenAI `gpt-4o-mini`,
  Anthropic `claude-sonnet-4-6`, OpenRouter `tencent/hy3:free`.
- **Experiencia del cliente:** si `ia_experiencia_proveedor` está vacío o es
  inválido, hereda el proveedor/modelo del asistente (`ia_proveedor_activo`,
  `ia_modelo_*`/`modelo_openrouter`). Si se fija proveedor, el modelo se
  resuelve en este orden: `ia_experiencia_modelo_<proveedor>`,
  `ia_modelo_<proveedor>` (o `modelo_openrouter` para OpenRouter) y el default
  del adaptador. En una base nueva, `modelo_openrouter` heredado de migraciones
  anteriores es `tencent/hy3:free`.
- **Clasificación operativa:** `classify-ticket` y `receive-ticket-email` usan
  `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`, pero están fuera del
  perímetro de Customer Experience Intelligence; no es el modelo por defecto
  del adaptador ni de la experiencia.
- **Sin configuración:** la IA de experiencia permanece deshabilitada por
  defecto (`ia_experiencia_habilitado=false`); no se programa cron ni se llama
  al proveedor hasta activación explícita de `admin`/`owner`. Si se habilita
  sin modelo explícito, aplica la herencia/default anterior.
- **Proveedor sin respuesta/error:** el adaptador sanitiza el error, reintenta
  una vez ante 429/5xx/red y devuelve fallo; el procesador usa fallback solo si
  `ia_experiencia_fallback_proveedor` está configurado y luego registra el
  fallo del job para backoff/dead-letter. El copiloto responde 502 controlado.
- **Decisión:** el administrador debe fijar explícitamente
  `ia_experiencia_proveedor` y `ia_experiencia_modelo_<proveedor>` en staging
  (y antes de producción); no se asume disponibilidad actual de modelos
  gratuitos y no se cambió el modelo por defecto del código en Fase 2.8.

## 6. Backfill histórico opcional (no automático)

Solo admin/owner, por RPC:

```sql
select public.encolar_interacciones_historicas(500, 90);
```

Encola hasta 500 comentarios y 500 descripciones de los últimos 90 días (tope
2000) y consume tokens de IA conforme el procesador los tome. Ejecutar con
presupuesto aprobado.

## 7. Verificación post-despliegue

1. Crear un comentario público de prueba en un ticket de pruebas y verificar
   que se crea fila en `customer_interactions` y `customer_interaction_jobs`.
2. Verificar que un comentario interno queda `speaker_role = 'internal'` y
   `processing_status = 'skipped'`, sin job.
3. Invocar el procesador (o esperar cron) y verificar análisis + alertas +
   estado `completed`.
4. Abrir `/` con usuario técnico/admin y comprobar el dashboard y `/helpdesk/tickets/:id`
   para el timeline.
5. Probar `intelligence-copilot` con una pregunta sugerida.
6. Ejecutar pruebas RLS (ver `testing.md`).

## 8. Rollback

- Funciones: volver a desplegar versión anterior o eliminarlas si se autoriza.
- Cron: `select cron.unschedule('process-customer-interaction');`
- Migración: las tablas nuevas son aditivas; no afectan tablas existentes. Si
  se requiere revertir, deshabilitar primero el cron y la función, luego
  eliminar objetos nuevos en orden inverso (vista, funciones, tablas). No
  eliminar sin respaldo aprobado.
- Configuración IA: invocar
  `select public.configurar_procesamiento_experiencia(false);` (o desactivar el
  interruptor) detiene el consumo de IA y desprograma el cron sin perder datos.
