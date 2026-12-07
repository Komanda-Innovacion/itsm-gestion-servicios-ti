#!/bin/bash
# setup-telegram-secrets.sh
# Configura los secrets necesarios para la Edge Function telegram-asset-bot en Supabase
#
# Uso:
#   ./scripts/setup-telegram-secrets.sh <TELEGRAM_BOT_TOKEN>
#
# Requisitos:
#   - supabase CLI instalado y logueado en el proyecto

set -euo pipefail

BOT_TOKEN="${1:-}"

if [ -z "$BOT_TOKEN" ]; then
  echo "❌ Debes proporcionar el token del bot de Telegram"
  echo "   Uso: $0 <TELEGRAM_BOT_TOKEN>"
  exit 1
fi

echo "🚀 Configurando secrets para telegram-asset-bot..."

supabase secrets set TELEGRAM_BOT_TOKEN="$BOT_TOKEN"

echo ""
echo "✅ Secret TELEGRAM_BOT_TOKEN configurado exitosamente"
echo ""
echo "Para verificar:"
echo "  supabase secrets list"
echo ""
echo "Para desplegar la función:"
echo "  supabase functions deploy telegram-asset-bot"
