# Artefactos de rollback — Edge Functions desplegadas antes de la liberación 2.1

**Fecha de captura:** 2026-12-30 (UTC)

**Proyecto origen:** `rpcivoqkuwwkyfmqprcz` (producción)

**Método de captura:** `supabase functions download <slug> --remote=rpcivoqkuwwkyfmqprcz --use-api` en directorios temporales aislados, seguido de copia del árbol `supabase/functions` a este directorio.

**Restricciones cumplidas:** solo descarga de lectura; no se desplegó, modificó ni invocó ninguna función remota; no se incluyeron secretos, variables de entorno, JWT, tokens ni credenciales.

## Contenido

| Directorio | Función | Versión desplegada capturada | Estado remoto | `verify_jwt` | Archivos | `tree_sha256` |
|---|---|---:|---|---:|---:|---|
| `process-customer-interaction-v6/` | `process-customer-interaction` | 6 | ACTIVE | `true` | 9 | `79fb734d6acc8237ae8425e07de4635bd176766c81b9bee53544642d9187e75e` |
| `intelligence-copilot-v4/` | `intelligence-copilot` | 4 | ACTIVE | `true` | 8 | `49f57d7d7480da93d44438b78ea2337d9e43619550cd9a280a7ffe2a24803056` |

Cada directorio contiene:

- `MANIFEST.json`: función, versión desplegada, estado, `verify_jwt`, metadata remota capturada (`id`, timestamps, `ezbr_sha256`), constantes observadas, fecha de captura, método, lista de archivos con SHA-256 y `tree_sha256`.
- `supabase/functions/...`: código fuente descargado con el layout necesario para un despliegue futuro.

## Evidencia de correspondencia y reproducibilidad

- Metadata remota observada antes y después de la descarga mediante `supabase functions list --remote=rpcivoqkuwwkyfmqprcz --output-format json`:
  - `process-customer-interaction`: `version=6`, `status=ACTIVE`, `verify_jwt=true`, `created_at=1798600786389`, `updated_at=1798611468516`, `ezbr_sha256=9217f7426b47ff90cf6e8db98d28efbf8fa6bf84d146f8f7ba7d6e90cccc5e99`.
  - `intelligence-copilot`: `version=4`, `status=ACTIVE`, `verify_jwt=true`, `created_at=1798600775513`, `updated_at=1798606123706`, `ezbr_sha256=62b36d927055a53e6f8a50dfee1876b55cdce1d8daebaa1d31bb139e45017ac6`.
- El código capturado muestra las constantes históricas desplegadas (`PROMPT_VERSION=1.1`, `SCHEMA_VERSION=1.0`, `SANITIZER_VERSION=2.0`), coherentes con el estado remoto previo a la liberación 2.1.
- Una segunda descarga independiente con `--use-api` produjo árboles idénticos (`REDOWNLOAD_PROCESS_IDENTICAL`, `REDOWNLOAD_COPILOT_IDENTICAL`).
- `deno check --no-lock` sobre los puntos de entrada capturados: **PASS** (imports y dependencias resueltos).
- **Limitación de verificación:** `ezbr_sha256` es el hash del bundle remoto que reporta la plataforma; la CLI `--use-api` entrega el código fuente desplegado y no expone un hash fuente equivalente. La correspondencia se sustenta en la descarga directa de la versión remota reportada por la CLI, la metadata estable antes/después y la reproducibilidad de la descarga; no se asumió que el hash del bundle permita reconstruir el código.

## Instrucciones de restauración (NO ejecutadas en Fase 4.21-B.1)

1. Confirmar autorización expresa y ventana coordinada; mantener IA/cron desactivados.
2. Verificar la integridad de los archivos contra el `MANIFEST.json` correspondiente (SHA-256 por archivo y `tree_sha256`).
3. Crear un worktree/árbol limpio del commit autorizado y copiar el directorio `supabase/functions` del artefacto elegido conservando el layout.
4. Verificar que el archivo `index.ts` y `_shared` correspondan a la versión que se desea restaurar y ejecutar `deno check --no-lock` local.
5. Revisar la compatibilidad con el esquema SQL/configuración vigentes; si la migración de versiones 2.1 ya se aplicó, coordinar la configuración objetivo antes de reactivar procesamiento.
6. Desplegar únicamente la función autorizada, de forma individual (sin `--all`), verificando `verify_jwt=true` y el estado/versión resultantes.
7. No ejecutar este procedimiento sin autorización de liberación/rollback y sin respaldo verificado.

## Advertencia

Estos artefactos son copias de código fuente para rollback de las versiones desplegadas v6/v4. No sustituyen un respaldo de base de datos ni autorizan despliegues. Las versiones capturadas no contienen las mejoras locales de las Fases 4.13–4.19 y deben usarse solo como objetivo de rollback coordinado.
