# Pruebas

## Ejecutadas tras la corrección de hallazgos (2026-12-29, rama `feature/komanda-intelligence-dashboard`)

```bash
npx vitest run tests/customerExperience.test.ts supabase/functions/_shared/ai-proveedores.test.ts tests/portal.test.ts tests/jwtRole.test.ts
# 4 archivos, 56 pruebas pasaron (incluye prueba de regresión read_only y límite de redacción).

npx vitest run
# 571 pasaron, 2 fallos preexistentes ajenos al cambio:
# tests/ticketEmailTemplates.test.ts (URL base) y tests/transferService.test.ts (orden).

npm run build
# Exitoso.

npx tsc -p tsconfig.app.json --noEmit
# 0 errores en archivos tocados; persisten errores preexistentes en otros módulos.

npm run lint
# Sin errores nuevos en archivos tocados; persisten 2 errores preexistentes en AuditDashboard.tsx
# y 1 warning preexistente en src/services/ai/configService.ts:41 (no-explicit-any).

docker run --rm -v "$PWD":/work -w /work denoland/deno:latest \
  deno check supabase/functions/_shared/customer-experience.ts \
  supabase/functions/process-customer-interaction/index.ts \
  supabase/functions/intelligence-copilot/index.ts
# exit 0.

# Pruebas de integración SQL en PostgreSQL 16 efímero (sin producción):
# - migración aplicada con ON_ERROR_STOP=1 (exit 0);
# - permisos EXECUTE/search_path de funciones internas;
# - clasificación de roles (incluido auditor y read_only interno vs portal por identidad/contexto), RLS por rol, filtros de alertas;
# - actualización de alertas por columnas, activación/desactivación admin, cola/reintentos/dead-letter.
# Resultado: AUDIT_FIX_SQL_OK y AUDIT_FIX_SQL2_OK.
```

Pendiente en Supabase hosting/staging con JWT reales, `verify_jwt` desplegado,
`pg_cron`/`pg_net` reales y proveedor IA real. No se declara prueba real de
producción.

## Pruebas pendientes de staging (no ejecutadas)

La lista de requisitos y el procedimiento están en:

- `staging-requirements.md`: proyecto independiente, credenciales dedicadas,
  separación, respaldo/restauración verificable, proveedor IA de pruebas,
  `pg_cron`/`pg_net` y data fixtures.
- `staging-deployment-runbook.md`: 10 pasos con criterios de éxito y reversión,
  incluida la matriz JWT/RLS real, cron/procesamiento, Dashboard/copiloto y
  regresión de correo/tickets/SLA.

**Estado:** ninguno de esos pasos se ejecutó en esta fase; el staging sigue
bloqueado hasta recibir project-ref confirmado, credenciales dedicadas,
respaldo restaurable y autorización explícita. La propuesta de seudonimización
de nombres y direcciones (`privacy-pseudonymization-proposal.md`) tampoco está
implementada ni probada todavía.

## Cobertura unitaria nueva (`tests/customerExperience.test.ts`)

### Validación y clasificación del análisis

- Mensaje de cliente con sentimiento positivo, neutral, negativo y mixto.
- Evidencia verificable aceptada; extracto inventado rechazado.
- Insuficiencia de evidencia normalizada a `undetermined` / `unknown`.
- Score fuera de rango (0–100) y confianza fuera de rango (0–1) rechazados.
- Sarcasmo/ambigüedad: se cubre con la regla de `insufficient_evidence` y
  validación estricta.
- Respuesta incompleta sin campos obligatorios rechazada.
- Atributos incompatibles con el rol limpiados (cliente sin scores de agente;
  agente sin frustración/esfuerzo/percepción de cliente).

### Calidad de análisis

- JSON válido, con fences, con texto alrededor.
- JSON inválido / vacío rechazado.
- Prompt específico por rol, anti prompt-injection, delimitadores de contenido.
- Redacción de correos, teléfonos, tokens, `Bearer` y HTML.
- Truncado de contenido largo.
- Sanitización de errores (sin correos, tokens ni URLs).

### Alertas y proveedores

- Frustración alta con dedupe y evidencia.
- Sentimiento negativo con baja confianza no alerta.
- Deterioro de experiencia y cierre sin confirmación.
- Brecha comunicativa de agente por próximos pasos bajos.
- Evidencia insuficiente no genera alertas.
- Configuración de experiencia: habilitado/deshabilitado, herencia del
  asistente, proveedor/modelo independiente, fallback explícito, límites.

## Validación SQL ejecutada en PostgreSQL 16 efímero

La migración completa se aplicó con `ON_ERROR_STOP=1` sobre un contenedor
`postgres:16-alpine` con un esquema mínimo equivalente (tablas base, roles
`anon`/`authenticated`/`service_role`, helpers RLS) y se probó funcionalmente:

- Clasificación: descripción de correo → `customer`; nota interna de agente →
  `internal` (sin trabajo); respuesta pública de agente → `agent`; comentario
  de cliente de portal → `customer`; respuesta de correo del remitente del
  ticket → `customer` con `email_id`; remitente desconocido → `unknown`;
  actualización automática interna → `system`.
- Cola: claim atómico con `attempts`, recuperación tras bloqueo expirado
  (intentos 2, 3 y 4), paso a `dead_letter` e interacción en `dead_letter`.
- Completar trabajo: guardado de análisis, alerta y evento de auditoría;
  `overview`, `trends`, `risk_tickets` y `timeline` devolvieron datos reales.
- Edición de comentario: nuevo hash y nuevo trabajo; trabajo anterior
  superado; exclusión al marcar interno; borrado en cascada de la interacción.
- Fallo de trabajo: backoff calculado y estado pendiente.

No se probó aún contra Supabase real/hosting (RLS con JWT reales ni cron de
pg_cron), pendiente de autorización de despliegue.

## Escenarios de integración/seguridad a validar tras aplicar migración

Estos requieren base de datos real o local (no se declaran ejecutados en este
entorno sin base):

### Seguridad y RLS

1. Usuario sin sesión → 401 en `intelligence-copilot` y sin acceso a tablas.
2. Cliente del portal / `read_only` → 0 filas en interacciones, análisis,
   alertas y timeline; 403 en copiloto.
3. Técnico, admin y owner → lectura permitida; técnico/admin/owner pueden
   actualizar estado de alerta; auditor solo lectura.
4. `process-customer-interaction` invocado por usuario autenticado → 403;
   solo `service_role` procesa.
5. Intento de alterar `organization_id`/usuario en body → ignorado (el esquema
   no usa organization_id; identidad del JWT).
6. Evidencia y timeline protegidos por RLS y por chequeo explícito de staff.
7. `SERVICE_ROLE_KEY` no aparece en frontend ni respuestas.

### Integridad e idempotencia

1. Webhook/correo duplicado: la deduplicación existente evita segundo
   comentario; el trigger único evita segunda interacción.
2. Reintento del mismo trabajo: UPSERT por `(interaction_id, content_hash,
   prompt_version, schema_version)` no duplica análisis.
3. Edición de comentario: nuevo hash, trabajo anterior superado, nueva
   interacción analizada sin perder histórico.
4. Fallo del proveedor: estado `error`/reintento con backoff y eventual
   `dead_letter`; el ticket/correo no se bloquea.
5. Interacción de sistema/interna/desconocida: `skipped`, sin trabajo.
6. Comentario interno excluido de métricas de cliente/agente.

### Dashboard

1. Filtros de periodo, cliente, sucursal, agente, canal, sentimiento y riesgo.
2. Sin datos: estados vacíos claros y sin llamada IA en copiloto.
3. Cobertura parcial visible con denominadores separados cliente/agente.
4. Navegación a ticket desde listas y alertas.
5. Acceso condicionado por rol (`canViewIntelligence`).
6. Responsive en móvil/escritorio.

## Recomendación de pruebas SQL

Añadir a `docs/portal_rls_test.sql` o un nuevo `docs/intelligence_rls_test.sql`
con transacciones locales usando `set local role authenticated` y
`request.jwt.claims` para cliente, read_only, tecnico, auditor, admin y owner.
No ejecutar contra producción sin autorización.

Para staging, usar JWT reales emitidos por Auth de staging y la matriz del paso
7 de `staging-deployment-runbook.md`; no usar el `service_role` ni el project-ref
`rpcivoqkuwwkyfmqprcz`.
