# Corte a producción — módulo de Servicios

**Fecha:** sábado 31/10/2026, ventana 20:00–21:00 (hora del servidor, UTC-7)
**Proyecto Supabase:** `oveqaxavcsskanbsrrzx` (Inventario)
**PR:** [#1](https://github.com/surfweba/itsm/pull/1) — rama `integracion/servicios-local`

---

## Estado verificado antes de la ventana (10:50)

| Comprobación                                 | Resultado                                                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Filas operativas en producción               | `subscriptions=0`, `payments=0`, `attachments=0`, `history=0`, `logs=0`, `cron_runs=0`                                               |
| Catálogo de categorías                       | 12 filas (se conservan)                                                                                                              |
| `subscription_slack_channels` / `recipients` | 0 filas                                                                                                                              |
| Objetos en bucket `subscription-documents`   | 0                                                                                                                                    |
| Cron remoto vigente                          | `daily-subscription-notifications @ 0 15 * * *`                                                                                      |
| Función remota                               | `send-subscription-notifications` (se retira)                                                                                        |
| Secretos                                     | `RESEND_API_KEY` ✅, `SLACK_WEBHOOK_URL` ✅, `FROM_EMAIL` ✅ (`soporte@grupohorizonte.mx`, fijado el 31/10)                          |
| Tests                                        | 196 en verde · `npm run build` OK · `deno check` de la función sin errores                                                           |
| Migración de corte                           | probada en Docker `postgres:15` (146 columnas y 34 índices idénticos a BD fresca; idempotente; guarda de datos aborta correctamente) |

> La guarda de datos de la migración aborta si aparece cualquier fila operativa. Si eso pasa en la ventana: **detener**, no forzar.

### Definido por adelantado

1. `FROM_EMAIL` = `soporte@grupohorizonte.mx` — **ya configurado** en el proyecto (31/10, 10:55). Es el mismo remitente que ya usan `send-ticket-email`, `send-factura-notification`, `send-weekly-summary`, `send-monthly-report`, `send-meeting-email` y `_shared/ticket-email.ts` como fallback, así que no cambia el comportamiento de ninguna función existente.
2. Correo de la prueba funcional: `eavalos@towerpizza.net`.
3. Avisar al canal de Slack que habrá un mensaje de prueba.

---

## Paso 1 — Respaldo (20:00)

```bash
cd ~/Documents/Desarrollo/itsm
STAMP=$(date +%Y%m%d-%H%M)

supabase db dump --linked -f "/tmp/opencode/prod-$STAMP-schema.sql"
supabase db dump --linked --data-only --use-copy -f "/tmp/opencode/prod-$STAMP-data.sql"
supabase db query --linked "SELECT string_agg(jobname || ' @ ' || schedule, ' | ' ORDER BY jobname) AS jobs FROM cron.job;" \
  | tee "/tmp/opencode/prod-$STAMP-cron.json"

ls -lh /tmp/opencode/prod-$STAMP-*.sql
```

Verificar que ambos dumps tengan tamaño razonable (el de esquema, varios cientos de KB).

## Paso 2 — Pre-check (obligatorio)

```bash
supabase db query --linked "SELECT
  (SELECT count(*) FROM public.subscriptions) AS subscriptions,
  (SELECT count(*) FROM public.subscription_payments) AS payments,
  (SELECT count(*) FROM public.subscription_attachments) AS attachments,
  (SELECT count(*) FROM public.subscription_history) AS history,
  (SELECT count(*) FROM public.subscription_notification_logs) AS logs,
  (SELECT count(*) FROM public.subscription_cron_runs) AS cron_runs;"
```

Todo debe ser `0`. Además:

```bash
supabase db query --linked "SELECT count(*) AS objetos FROM storage.objects WHERE bucket_id = 'subscription-documents';"
```

Debe ser `0`.

## Paso 3 — Migración de reconciliación (punto de no retorno)

```bash
supabase db query --linked --file supabase/migrations/20261031000001_reconciliar_suscripciones_locales.sql
```

> El borrado del bucket `subscription-documents` requiere `SET LOCAL storage.allow_delete_query = 'true'` (ya incluido en la migración). Supabase bloquea los `DELETE` directos sobre `storage.buckets` con el trigger `storage.protect_delete()`.

Verificación inmediata:

```bash
# 1) No deben existir columnas del modelo remoto (resultado vacío)
supabase db query --linked "SELECT column_name FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'subscriptions'
    AND column_name IN ('url_servicio','cuenta_asociada','periodicidad_dias','deleted_at','updated_by');"

# 2) Tablas esperadas (12)
supabase db query --linked "SELECT string_agg(table_name, ', ' ORDER BY table_name) AS tablas
  FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'subscription%';"

# 3) Semillas
supabase db query --linked "SELECT
  (SELECT count(*) FROM public.subscription_categories) AS categorias,
  (SELECT count(*) FROM public.subscription_notification_rules) AS reglas,
  (SELECT count(*) FROM public.subscription_settings) AS settings;"

# 4) Un solo job de suscripciones
supabase db query --linked "SELECT jobname, schedule FROM cron.job WHERE jobname LIKE '%subscription%';"

# 5) Bucket del modelo local
supabase db query --linked "SELECT id FROM storage.buckets WHERE id LIKE 'subscription%';"
```

Esperado: 12 categorías, 9 reglas, 1 settings, job `subscription-notifications-daily @ 0 14 * * *`, bucket `subscription-attachments`.

> El cron queda a las **08:00 CDMX** (14:00 UTC). En el servidor (UTC-7) son las 07:00.

## Paso 4 — Deploy de la función (20:10)

`FROM_EMAIL` ya está configurado; solo confirmar:

```bash
supabase secrets list --project-ref oveqaxavcsskanbsrrzx | grep -E 'RESEND|SLACK|FROM_EMAIL'
```

```bash
# --use-api es obligatorio: la función importa src/ fuera de supabase/
supabase functions deploy subscription-notifications --use-api --project-ref oveqaxavcsskanbsrrzx
```

## Paso 5 — Prueba funcional (20:20)

```bash
SERVICE_ROLE=$(supabase projects api-keys --project-ref oveqaxavcsskanbsrrzx -o json \
  | jq -r '.[] | select(.name == "service_role") | .api_key')

curl -sS -X POST "https://oveqaxavcsskanbsrrzx.supabase.co/functions/v1/subscription-notifications" \
  -H "Authorization: Bearer $SERVICE_ROLE" \
  -H "Content-Type: application/json" \
  -d '{"trigger":"cron"}' | jq
```

Datos de prueba (crear antes del `curl`). Sin `responsable_id` a propósito: así el
único destinatario es el correo de prueba (si el servicio tuviera responsable, también
se le enviaría a él):

```sql
INSERT INTO public.subscription_recipients (nombre, email)
VALUES ('Prueba corte', 'eavalos@towerpizza.net');

INSERT INTO public.subscriptions
  (nombre, categoria_id, estado, fecha_inicio, fecha_vencimiento,
   periodicidad, dias_periodicidad, importe, moneda)
SELECT 'DEMO corte', id, 'activa', current_date - 300, current_date + 7,
       'mensual', 30, 100, 'MXN'
FROM public.subscription_categories ORDER BY orden LIMIT 1;
```

Resultado esperado del `curl`: 1 correo a `eavalos@towerpizza.net` y 1 mensaje en el
canal de Slack configurado en `SLACK_WEBHOOK_URL`.

Verificación:

```bash
supabase db query --linked "SELECT evento, canal, estado, intentos, respuesta, error
  FROM public.subscription_notification_logs ORDER BY created_at DESC LIMIT 10;"

supabase db query --linked "SELECT fecha_programada, estado, procesadas, alertas_generadas,
  emails_enviados, slack_enviados, fallos FROM public.subscription_cron_runs
  ORDER BY inicio DESC LIMIT 3;"
```

Limpieza (la prueba consume el cupo diario de `subscription_cron_runs`; hay que borrarlo):

```sql
DELETE FROM public.subscription_notification_logs WHERE subscription_id IN
  (SELECT id FROM public.subscriptions WHERE nombre = 'DEMO corte');
DELETE FROM public.subscription_cron_runs WHERE fecha_programada = current_date;
DELETE FROM public.subscriptions WHERE nombre = 'DEMO corte';
DELETE FROM public.subscription_recipients WHERE nombre = 'Prueba corte';
```

## Paso 6 — Retirar el motor remoto (20:35)

```bash
supabase db query --linked "SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'daily-subscription-notifications';"
supabase functions delete send-subscription-notifications --project-ref oveqaxavcsskanbsrrzx
supabase db query --linked "SELECT jobname, schedule FROM cron.job WHERE jobname LIKE '%subscription%';"
```

Debe quedar **un solo** job: `subscription-notifications-daily @ 0 14 * * *`.

## Paso 7 — Merge y release (20:40)

```bash
gh pr ready 1
gh pr merge 1 --merge          # merge commit: preserva la historia, sin squash ni rebase
git checkout main && git pull --ff-only
git tag -a v3.16 -m "Servicios: motor único de notificaciones y esquema local"
git push origin v3.16
```

Vercel despliega `main` automáticamente. Verificar `/servicios` (dashboard, listado, detalle, configuración, notificaciones) y una acción de escritura (por ejemplo, editar una categoría).

---

## Rollback

**Antes del paso 3** (migración): no hay nada que revertir.

**Después del paso 3**, en este orden:

1. **Vercel**: rollback al deployment de `a573da9` (`respaldo/vercel-suscripciones`).
2. **Base de datos**: el módulo no tiene datos operativos, así que se reconstruye el esquema remoto:

```sql
DROP TABLE IF EXISTS
  public.subscription_notification_logs, public.subscription_cron_runs,
  public.subscription_notification_templates, public.subscription_notification_rules,
  public.subscription_recipients, public.subscription_senders,
  public.subscription_attachments, public.subscription_payments,
  public.subscription_providers, public.subscriptions, public.subscription_categories,
  public.subscription_settings CASCADE;
DROP FUNCTION IF EXISTS public.subscription_touch_updated_at() CASCADE;
DROP FUNCTION IF EXISTS public.verify_cron_subscriptions_secret(text) CASCADE;
DROP TYPE IF EXISTS public.subscription_estado, public.subscription_periodicidad,
  public.subscription_evento, public.subscription_canal, public.subscription_estado_pago CASCADE;
DELETE FROM storage.buckets WHERE id = 'subscription-attachments';
```

Después se reaplican las cuatro migraciones remotas desde la rama de respaldo:

```bash
git checkout respaldo/vercel-suscripciones -- \
  supabase/migrations/20261030000001_create_subscriptions_module.sql \
  supabase/migrations/20261030000002_create_subscription_notifications.sql \
  supabase/migrations/20261030000003_subscription_rls_storage.sql \
  supabase/migrations/20261031000000_create_subscription_notifications_cron.sql
for f in 20261030000001_create_subscriptions_module 20261030000002_create_subscription_notifications \
         20261030000003_subscription_rls_storage 20261031000000_create_subscription_notifications_cron; do
  supabase db query --linked --file "supabase/migrations/$f.sql"
done
git checkout -- supabase/migrations   # devolver el árbol a la rama de integración
```

3. **Función**: `supabase functions deploy send-subscription-notifications --use-api` desde la rama de respaldo.
4. **Cron**: la migración del punto 2 reprograma `daily-subscription-notifications`; confirmar que no quede el job local.

Los datos del catálogo (12 categorías) están en el dump del paso 1 y se pueden reinsertar si hiciera falta.

---

## Limitaciones conocidas (no bloquean el corte)

- **Slack**: un solo webhook global (`SLACK_WEBHOOK_URL`). La versión remota permitía varios canales con webhooks en Vault; se decidió no portarlos.
- **`subscription_notification_rules.recipients`**: la columna existe y el tipo la declara, pero la función no la usa y la UI siempre guarda `[]`. Los destinatarios se resuelven por la tabla `subscription_recipients` (y, si está vacía, por admins/owner + responsable del servicio).
- **Retiro del motor remoto**: se hace después del deploy y la prueba, para que la ventana de riesgo sea mínima. Entre la migración y el retiro, `send-subscription-notifications` fallaría si se ejecutara; su próximo disparo natural es a las 08:00 hora local del día siguiente.

## Comandos que NO se deben usar

- `supabase db push` — el historial de migraciones no es confiable (~27 migraciones figuran pendientes aunque sus objetos existen).
- `gh pr merge --squash` / `--rebase`.
- `supabase functions deploy` sin `--use-api` (los imports viven fuera de `supabase/`).
- `supabase functions deploy --prune` — borraría funciones que existen en el proyecto y no localmente.
