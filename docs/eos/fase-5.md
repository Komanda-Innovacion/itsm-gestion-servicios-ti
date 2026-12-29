# Fase 5 — Asistente con IA y dirección (dashboard + impresión del V/TO)

## Objetivo

Entregar la capa de dirección del módulo EOS: un asistente de IA para las
acciones de L10, Issues y V/TO; el dashboard ejecutivo en `/gestion/eos`; y la
exportación imprimible (PDF de una página) del V/TO vigente.

El alcance real de esta fase se ajustó al prompt vigente (IA y dirección) y no
al roadmap preliminar de `plan-maestro.md` (ver D-014).

## Entregables

- Edge Function `supabase/functions/eos-ai/index.ts` con tres acciones:
  - `resumen_l10`: recibe `minutaId`, lee la minuta, asistentes, To-Dos,
    Issues y acuerdos vinculados, y devuelve un resumen con acuerdos, issues y
    to-dos.
  - `causa_raiz`: recibe `issueId` o un objeto `issue` y sugiere posibles causas
    raíz y siguientes pasos.
  - `borrador_vto`: recibe `notas` de una sesión y devuelve un borrador
    estructurado del V/TO compatible con el esquema Zod vigente.
- Módulo compartido `supabase/functions/_shared/eos-ai.ts` con validación de
  payload, construcción de prompts y normalización/parseo del JSON del modelo.
- Configuración `[functions.eos-ai]` con `verify_jwt = true` en
  `supabase/config.toml`.
- Servicio cliente `src/services/eosIaService.ts` (invoca `eos-ai` sin exponer
  claves) y servicio `src/services/eosDashboardService.ts` (To-Dos vencidos y
  próxima L10 programada).
- Utilidades en `src/lib/eos.ts`: `calcularPorcentajeRocksVerdes`,
  `seleccionarIssuesPrioritarios`, `obtenerMetricasEnRojo` y `esIssueAbierto`.
- Dashboard ejecutivo `src/pages/eos/EosDashboard.tsx` en `/gestion/eos` con
  tarjetas de Rocks en verde (%), métricas en rojo del Scorecard, Issues
  abiertos, To-Dos vencidos y próxima L10; listas del top 5 de Issues y Rocks
  en riesgo; botón «Nueva L10» y accesos rápidos a V/TO, Scorecard e Issues.
- Impresión del V/TO de una página: componente
  `src/components/eos/VtoPrintView.tsx`, botón «Imprimir» con `window.print()`
  y estilos `@media print` en `src/index.css` (`@page` carta, ocultando la
  interfaz de la app).
- Integración en pantallas existentes:
  - `EosL10Page`: botón «Resumen con IA» y `L10ResumenIaDialog`.
  - `EosIssuesPage`: botón «Sugerir con IA» en el diálogo de resolución.
  - `EosVtoPage`: botón «Borrador con IA» y `VtoBorradorIaDialog` que precarga
    el formulario del V/TO.
- Ruta lazy del dashboard y entrada «Dashboard» en el grupo EOS del sidebar;
  la cabecera del grupo y `/gestion/eos` apuntan al dashboard.
- Pruebas `tests/eosFase5.test.ts` (dashboard, validación/normalización de IA y
  servicio cliente).

## Cambios de base de datos

Sin migraciones nuevas. La fase solo lee tablas existentes
(`meeting_minutes`, `meeting_attendees`, `meeting_action_items`,
`eos_issues`, `eos_rocks`, `eos_scorecard_metricas`, `eos_scorecard_semanas`,
`acuerdos`, `profiles`, `knowledge_config`) y no modifica esquema, triggers ni
RLS. La Edge Function usa el proveedor y la configuración de IA ya existentes
(`knowledge_config` + `_shared/ai-proveedores.ts`).

| Migración | Estado | Tablas/objetos | Notas |
| --------- | ------ | -------------- | ----- |
| — | No aplica | — | Sin cambios de esquema |

## Rutas y menú

| Ruta | Página | Acceso | Visible en menú |
| ---- | ------ | ------ | --------------- |
| `/gestion/eos` | `EosDashboard` | Autenticados | Sí, «EOS → Dashboard» |
| `/gestion/eos/vto` | `EosVtoPage` (con «Imprimir» y «Borrador con IA») | Autenticados; borrador IA solo admin/owner | Sí |

## Cómo invocar la Edge Function

Desde el cliente (recomendado; `functions.invoke` adjunta el JWT de la sesión):

```ts
import { supabase } from "@/integrations/supabase/client";

const { data, error } = await supabase.functions.invoke("eos-ai", {
  body: {
    accion: "resumen_l10",
    minutaId: "11111111-1111-4111-8111-111111111111",
  },
});
```

Equivalentemente vía `eosIaService.resumenL10(minutaId)`,
`eosIaService.causaRaiz(issue)` o `eosIaService.borradorVto(notas)`.

Con `curl` (requiere el JWT de un usuario autenticado; la anon key pública no
basta porque la función rechaza el rol `anon`):

```bash
curl -X POST "https://rpcivoqkuwwkyfmqprcz.supabase.co/functions/v1/eos-ai" \
  -H "Authorization: Bearer $ACCESS_TOKEN_DEL_USUARIO" \
  -H "apikey: $SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"accion":"causa_raiz","issue":{"titulo":"Caídas recurrentes de VPN","descripcion":"Se desconecta cada 20 min","prioridad":"alta","estado":"abierto"}}'
```

Respuesta de ejemplo (`causa_raiz`):

```json
{
  "accion": "causa_raiz",
  "causas_raiz": ["Timeout de sesión mal configurado", "Inestabilidad del enlace WAN"],
  "siguientes_pasos": ["Revisar política de renegociación de túnel", "Medir latencia y pérdida del enlace"],
  "modelo": "<modelo configurado>"
}
```

## Verificación

- `npm run lint`: exit 0 (sin advertencias nuevas en archivos EOS de la fase).
- `npx tsc -p tsconfig.app.json --noEmit`: sin errores en archivos EOS.
- `npx vitest run tests/eosFase5.test.ts tests/eos.test.ts tests/eosFase2.test.ts tests/eosFase3.test.ts tests/eosFase4.test.ts`:
  5 archivos, 33 pruebas aprobadas.
- `npm run build`: exit 0.

## Decisiones y desviaciones

- **D-014**: `eos-ai` exige JWT válido (`verify_jwt = true` + validación de rol
  en `_shared/edge-auth.ts`), reutiliza la configuración de proveedores IA
  existente y nunca devuelve la API key. Es de solo lectura: no persiste
  resúmenes, causas ni borradores.
- El roadmap preliminar llamaba Fase 5 a «VTO y Accountability Chart», pero
  V/TO y Asientos ya se entregaron en fases previas; esta fase cubre el prompt
  vigente de IA y dirección.
- La ruta real del dashboard es `/gestion/eos` (prefijo del módulo), no `/eos`.

## Riesgos y pendientes

- La calidad de las respuestas depende del proveedor/modelo configurado en
  Configuración → Proveedores IA; si falta la API key la función devuelve un
  error claro sin exponer secretos.
- Los borradores de V/TO y resúmenes son sugerencias: el usuario debe revisarlos
  antes de guardar o aprobar.
- La impresión de una página funciona mejor con textos breves en los campos del
  V/TO; textos muy extensos podrían recortarse visualmente al imprimir.
