#!/usr/bin/env bash
# Aplica en un proyecto de Supabase lo que falta respecto a este repo:
# migraciones sin aplicar (db push) y Edge Functions no desplegadas.
#
# Uso (con una cuenta/token con privilegios sobre el proyecto destino):
#   SUPABASE_ACCESS_TOKEN=sbp_... bash scripts/aplicar-pendientes-supabase.sh <PROJECT_REF> [PUBLISHABLE_KEY]
#
# Ejemplo proyecto de produccion:
#   bash scripts/aplicar-pendientes-supabase.sh rpcivoqkuwwkyfmqprcz sb_publishable_...
#
# Seguridad: NO repara el historial automaticamente. Si el dry-run de
# migraciones detecta versiones remotas sin archivo local (historial
# divergente), el script se detiene con la sugerencia exacta del CLI para
# que un humano revise antes de `migration repair`.
# No despliega `migrate-ticket-images` (es un script suelto, no una funcion
# serve) ni `test-or` (endpoint de prueba sin autenticacion).

set -uo pipefail

PROJECT_REF="${1:-}"
PUBLISHABLE_KEY="${2:-}"
if [ -z "$PROJECT_REF" ]; then
  echo "Uso: SUPABASE_ACCESS_TOKEN=sbp_... bash scripts/aplicar-pendientes-supabase.sh <PROJECT_REF> [PUBLISHABLE_KEY]" >&2
  exit 2
fi

echo "== 1/4 Verificar acceso a $PROJECT_REF =="
if ! supabase functions list --project-ref "$PROJECT_REF" >/dev/null 2>&1; then
  echo "ERROR: la cuenta/token actual no tiene privilegios sobre $PROJECT_REF (403)." >&2
  echo "Usa SUPABASE_ACCESS_TOKEN de la organizacion duena del proyecto." >&2
  exit 1
fi
echo "Acceso OK."

echo "== 2/4 Migraciones: dry-run y aplicacion =="
supabase migration list --linked --project-ref "$PROJECT_REF" 2>/dev/null | grep -v "^Skipping" | tail -n 5 || true
if ! supabase db push --dry-run --linked --project-ref "$PROJECT_REF"; then
  echo "ERROR: el dry-run de migraciones fallo (historial divergente u otro motivo)." >&2
  echo "Revisa la sugerencia del CLI arriba; si aplica, repara con:" >&2
  echo "  supabase migration repair --status reverted <VERSIONES> --linked --project-ref $PROJECT_REF" >&2
  echo "y vuelve a correr este script. No se modifico nada." >&2
  exit 1
fi
supabase db push --linked --project-ref "$PROJECT_REF" || {
  echo "ERROR: db push fallo a mitad; revisa el error y reejecuta (las aplicadas quedan registradas)." >&2
  exit 1
}

echo "== 3/4 Secrets presentes (solo nombres; no imprime valores) =="
supabase secrets list --project-ref "$PROJECT_REF" 2>/dev/null || true
echo "Recuerda: RESEND_API_KEY/FROM_EMAIL, CLOUDINARY_*, VAPID_*, TELEGRAM_BOT_TOKEN y" >&2
echo "OPENAI_API_KEY/ANTHROPIC_API_KEY/OPENROUTER_API_KEY segun los modulos que actives." >&2

echo "== 4/4 Desplegar Edge Functions faltantes (una por una) =="
FUNCIONES=(
  admin-create-user admin-change-password admin-update-user-email
  create-portal-ticket recovery-request recovery-verify
  send-ticket-email send-newsletter send-push-notification
  send-factura-notification confirm-factura-reception notify-ticket-slack notify-ticket-assignment
  receive-ticket-email classify-ticket cleanup-anomalous-tickets
  send-audit-alert send-meeting-email send-quiz-invitation
  endpoint-enroll endpoint-report endpoint-config evaluate-endpoint-rules
  register-rustdesk delete-cloudinary-asset get-cloudinary-signature
  migrate-ticket-html-to-cloudinary newsletter-tracking newsletter-feedback
  process-scheduled-newsletters subscription-notifications telegram-asset-bot
)
FALLIDAS=()
for fn in "${FUNCIONES[@]}"; do
  if supabase functions deploy "$fn" --project-ref "$PROJECT_REF" --use-api --yes >/dev/null 2>&1; then
    echo "  OK   $fn"
  else
    echo "  FALLO $fn (revisa: supabase functions deploy $fn --project-ref $PROJECT_REF --use-api)"
    FALLIDAS+=("$fn")
  fi
done

echo "== Verificacion =="
code=$(curl -s -o /dev/null -w "%{http_code}" -X OPTIONS \
  "https://$PROJECT_REF.supabase.co/functions/v1/admin-create-user" \
  -H "Origin: https://itsm-komanda.vercel.app" \
  -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: authorization, content-type, apikey")
echo "  OPTIONS admin-create-user -> $code (esperado 200; un POST sin sesion debe dar 401 de la funcion)"
if [ -n "$PUBLISHABLE_KEY" ]; then
  for tabla in quiz_games platform_identity factura_email_destinatarios ticket_phone_attentions ticket_email_settings; do
    tcode=$(curl -s -o /dev/null -w "%{http_code}" \
      "https://$PROJECT_REF.supabase.co/rest/v1/$tabla?select=*&limit=1" \
      -H "apikey: $PUBLISHABLE_KEY" -H "Authorization: Bearer $PUBLISHABLE_KEY")
    echo "  tabla $tabla -> $tcode (esperado 200)"
  done
fi

if [ "${#FALLIDAS[@]}" -gt 0 ]; then
  echo "Termino con fallos en: ${FALLIDAS[*]}" >&2
  exit 1
fi
echo "Pendientes aplicados y verificados en $PROJECT_REF."
