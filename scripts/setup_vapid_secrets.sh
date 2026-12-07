#!/usr/bin/env bash
set -euo pipefail

# Setup VAPID secrets in Supabase for Push Notifications
# Do not echo or log private keys. Use environment variables or prompt securely.

VAPID_PUBLIC_KEY="${VAPID_PUBLIC_KEY:-}"
VAPID_PRIVATE_KEY="${VAPID_PRIVATE_KEY:-}"
VAPID_EMAIL="${VAPID_EMAIL:-}"

if [[ -z "$VAPID_PUBLIC_KEY" || -z "$VAPID_PRIVATE_KEY" ]]; then
  echo "[ERROR] VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY must be provided as environment variables." >&2
  exit 1
fi

echo "Registering VAPID keys in Supabase secrets..."
# Edge function 'send-push-notification' reads VAPID_PRIVATE_KEY_B64 (PKCS#8, base64,
# no PEM headers) and derives the public key from it. We set both variable names
# for backward compatibility, but the canonical one used by the function is _B64.
supabase secrets set \
  VAPID_PUBLIC_KEY="$VAPID_PUBLIC_KEY" \
  VAPID_PRIVATE_KEY="$VAPID_PRIVATE_KEY" \
  VAPID_PRIVATE_KEY_B64="$VAPID_PRIVATE_KEY" \
  VAPID_EMAIL="$VAPID_EMAIL" > /dev/null
echo "OK: VAPID secrets updated. (VAPID_PRIVATE_KEY_B64 is the one read by the edge function)"
