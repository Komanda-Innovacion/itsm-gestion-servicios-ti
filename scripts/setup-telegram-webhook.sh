#!/bin/bash
# setup-telegram-webhook.sh
# Configura el webhook de Telegram para apuntar a la Supabase Edge Function
#
# Uso:
#   ./scripts/setup-telegram-webhook.sh
#
# Requisitos:
#   - TENER configurado el secret TELEGRAM_BOT_TOKEN en Supabase
#   - supabase CLI instalado y logueado
#
# Primero despliega la función:
#   supabase functions deploy telegram-asset-bot
#
# Luego ejecuta este script:
#   ./scripts/setup-telegram-webhook.sh

set -euo pipefail

# Obtener la URL del proyecto desde Supabase
PROJECT_ID=$(supabase status -o json 2>/dev/null | grep -o '"project_id": "[^"]*"' | cut -d'"' -f4 || echo "")

if [ -z "$PROJECT_ID" ]; then
  # Intentar desde config.toml
  PROJECT_ID=$(grep 'project_id' supabase/config.toml | cut -d'"' -f2)
fi

SUPABASE_URL="https://${PROJECT_ID}.supabase.co"
FUNCTION_URL="${SUPABASE_URL}/functions/v1/telegram-asset-bot"

echo "Project ID: $PROJECT_ID"
echo "Function URL: $FUNCTION_URL"

# Obtener el token del bot
if [ -f .env.local ]; then
  source .env.local
fi

BOT_TOKEN="${TELEGRAM_BOT_TOKEN:-}"

if [ -z "$BOT_TOKEN" ]; then
  echo ""
  echo "⚠️  TELEGRAM_BOT_TOKEN no encontrado en .env.local"
  echo "   Proveyendo el token configurado..."

  # Si el token está disponible como argumento, usarlo
  if [ $# -ge 1 ]; then
    BOT_TOKEN="$1"
  else
    echo "❌ Debes proporcionar el token del bot como argumento o en .env.local"
    echo "   Uso: $0 <TELEGRAM_BOT_TOKEN>"
    exit 1
  fi
fi

echo ""
echo "Configurando webhook..."
echo "URL: $FUNCTION_URL"

RESPONSE=$(curl -s -X POST "https://api.telegram.org/bot${BOT_TOKEN}/setWebhook" \
  -d "url=${FUNCTION_URL}" \
  -d "max_connections=20" \
  -d "allowed_updates=[\"message\",\"callback_query\"]")

echo ""
echo "Respuesta de Telegram:"
echo "$RESPONSE" | python3 -m json.tool 2>/dev/null || echo "$RESPONSE"

echo ""
# Verificar el webhook
WEBHOOK_INFO=$(curl -s "https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo")
echo "Webhook info:"
echo "$WEBHOOK_INFO" | python3 -m json.tool 2>/dev/null || echo "$WEBHOOK_INFO"
