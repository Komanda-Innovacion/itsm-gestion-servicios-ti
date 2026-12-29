# Despliegue

> **No ejecutar en producción sin autorización explícita del usuario.**
> Proyecto Supabase correcto en producción: `rpcivoqkuwwkyfmqprcz`.

## 0. Alcance y entornos (leer antes de ejecutar)

Este documento describe el procedimiento de **producción** y **no está
autorizado** mientras la validación en staging siga pendiente.

- Para preparar y validar un proyecto Supabase independiente usar:
  - `staging-requirements.md` (requisitos y puerta de entrada);
  - `staging-deployment-runbook.md` (10 pasos, criterios de éxito y reversión).
- **Nunca usar `rpcivoqkuwwkyfmqprcz` como staging** ni credenciales de
  producción para pruebas.
- El estado actual de la validación está en
  `pre-deployment-security-audit.md` (secciones 12–14).
- La capa determinista de sanitización para proveedores IA de Fase 2.2 está
  implementada localmente y documentada en
  `privacy-pseudonymization-proposal.md`, `security-and-privacy.md` y
  `privacy-security-audit-phase-2-2.md`; la capa NER avanzada sigue
  **pendiente** y no es anonimización completa.
- La migración de versionado de Fase 2.2
  (`20261229210000_customer_experience_privacy_versioning.sql`) es un archivo
  local **no ejecutado** aún; debe validarse primero en staging con autorización
  explícita.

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

## 2. Aplicar migración (con autorización)

```bash
supabase db push --include-all --project-ref rpcivoqkuwwkyfmqprcz
```

La migración es idempotente en tablas/índices/triggers/configuración, pero
`db push` solo debe ejecutarse tras aprobación humana.

## 3. Desplegar Edge Functions (con autorización)

```bash
supabase functions deploy process-customer-interaction --project-ref rpcivoqkuwwkyfmqprcz
supabase functions deploy intelligence-copilot --project-ref rpcivoqkuwwkyfmqprcz
```

`verify_jwt = true` ya está declarado en `supabase/config.toml`.

## 4. Activar cron y procesamiento de forma explícita (solo admin/owner)

La migración **no** crea el cron ni habilita la IA: `ia_experiencia_habilitado`
queda en `false`. Para habilitar el cron cada 5 minutos se necesita que existan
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
