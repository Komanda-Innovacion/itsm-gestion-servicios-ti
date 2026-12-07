# Design — Bóveda de contraseñas (`/boveda`)

<!-- impeccable:surface-brief 1 · mode: Operate -->

## Mundo visual: «Caja fuerte operativa»

Reemplazo total del tablero y pantallas de desbloqueo (2026-10). La bóveda es
una herramienta de administración, no un showcase: escaneabilidad, jerarquía de
acciones y confianza en el cifrado mandan. La marca vive en detalles precisos
(estado Desbloqueada, iconografía por categoría, semántica ámbar/rojo de
vencimientos), no en decoración.

## Tokens comprometidos

- Fuentes: Inter (UI) + JetBrains Mono (usuarios, contraseñas, TOTP, códigos).
  Mono solo para datos/secreto, nunca como disfraz «técnico».
- Color: primary cyan `184 100% 42%` (acciones, foco, TOTP), amber-500 (por
  vencer / advertencias), destructive (vencido / revocar / eliminar),
  emerald (desbloqueada / fortaleza alta). Dark-safe en todos.
- Radio: 12–16px en superficies (`rounded-xl/2xl`); pills solo en controles
  pequeños. Elevación: border O sombra, nunca ambas (ghost card prohibida).
- Tints por categoría (`VaultCategoryIcon`): login cyan, api_key violeta,
  servidor sky, wifi emerald, nota amber, tarjeta rose, otro muted.

## Superficies

- **Header de seguridad:** icono en contenedor `rounded-2xl bg-primary/10` con
  sombra direccional suave; badge «Desbloqueada» emerald; meta «Se bloquea tras
  10 min»; acciones jerarquizadas (primaria Nuevo secreto con sombra;
  Accesos con contador; Invitar; Bloquear).
- **KPIs como controles:** 4 celdas clicables con icono semántico propio,
  `aria-pressed`, valor `tabular-nums`; filtran (todos / favoritos / por
  vencer / vencidos).
- **Toolbar sticky:** `sticky top-0 backdrop-blur bg-background/85`; search
  `h-11` con kbd ⌘K y clear; selects flexibles; estrella y refresh icon-only
  con `aria-label`; chips de filtro activo + contador + «Limpiar filtros».
- **Tabla densa (desktop `lg+`):** columna fav, secreto (icono + título +
  usuario mono + TOTP), carpeta, categoría (label, no value crudo),
  vencimiento (badge semántico), acciones (copiar clave primaria, ver, menú
  `…` con editar/duplicar/eliminar). Skeleton de tabla, no cards genéricas.
- **Cards (móvil):** jerarquía icono→título→badges; CTA «Copiar clave»
  primaria + «Ver» secundaria + menú.
- **Reveal:** contraseña en celda destacada `border-primary/40`; TOTP con
  cuenta regresiva visual (barra 30s + `aria-label`); URI aprovisionamiento
  como link secundario.
- **ItemDialog:** 4 secciones numeradas (Identidad → Credencial → Adicionales
  → Notas), medidor de fortaleza, generar/mostrar contraseña, footer sticky.
- **Unlock/setup/invite:** shell 2-panel (confianza E2E + formulario);
  mostrar/ocultar, medidor, intentos con `Progress`, lockout con countdown.
- **Invite/Access/Rotate:** invite con filtro y tarjeta de confirmación del
  admin; access con iniciales, fecha y confirmación de revocación + recordatorio
  de rotación; rotate con resumen de impacto (N secretos, M admins).

## Prohibido en esta superficie

Kicker/eyebrow sobre el h1 · gradient text · glass decorativo · border-left
grueso · cards anidadas · hero-metric genérico · emoji como iconos.

## Componentes

`VaultCategoryIcon` (+ storybook), `vault-tokens.ts` (labels, vencimiento,
iniciales, fortaleza), `VaultAccessDialog` (extraído de la página),
`SecretTableSkeleton`, `RowMenu`, `UnlockShell`, `PasswordField`.
