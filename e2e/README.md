# Pruebas E2E — Login ITSM

Pruebas de extremo a extremo del login (`/auth`) con Playwright y Chromium.

## Requisitos

Playwright ya está en `devDependencies` (`@playwright/test` + `playwright`). Si el navegador no está instalado:

```bash
npx playwright install chromium
```

## Ejecución

```bash
# Suite completa (levanta el dev server automáticamente)
npm run test:e2e

# Un archivo
npx playwright test e2e/auth-login.e2e.ts

# Un caso por título
npx playwright test -g "código incorrecto"

# Con traza y navegador visible para depurar
npx playwright test --headed --trace on
```

Por defecto se usa el puerto **8080** (`npm run dev`). Si está ocupado:

```bash
E2E_BASE_PORT=8091 npm run test:e2e
```

Reporte HTML: `playwright-report/` (se abre con `npx playwright show-report`).
Artefactos de fallo: `test-results/` (ambos ignorados por git).

## Estructura

```
e2e/
├── auth-login.e2e.ts      # 15 casos del login (render, temas, OTP, teclado)
├── design-tokens.e2e.ts   # 2 casos de contraste WCAG de los tokens
└── support/
    └── auth-mock.ts       # entorno de Supabase simulado y utilidades
```

El sufijo `.e2e.ts` es la convención del proyecto (igual que `tests-e2e/`) y evita que Vitest recoja estos archivos.

## Entorno aislado y seguridad

`e2e/support/auth-mock.ts` intercepta **todo** el tráfico a `https://*.supabase.co` y a Google Fonts con `page.route`:

| Endpoint interceptado            | Respuesta                                                       |
| -------------------------------- | --------------------------------------------------------------- |
| `POST /functions/v1/auth-request-code` | `200 { ok: true }` o error configurable; registra el payload (`{ email }`) |
| `POST /auth/v1/verify`           | Sesión simulada o error `otp_expired` configurable              |
| `GET /rest/v1/platform_identity` | Registro de identidad de prueba (organización configurable)     |
| `GET /rest/v1/profiles`          | Perfil `read_only` de prueba                                    |
| `GET /rest/v1/*`                 | `[]` (los módulos posteriores al login no son el objetivo)      |
| Google Fonts                     | Abortado (no hay dependencia de red externa)                    |

Garantías:

- No se usan credenciales reales (correo `persona@ejemplo.com`, tokens ficticios).
- No se envían correos: la función `auth-request-code` queda interceptada y nunca llega a Supabase Auth ni a Resend reales.
- No se modifican datos de producción.
- No se exponen secretos: la `anon key` no se usa porque no hay red.
- No se desactivan controles de seguridad de la aplicación (validación, rate limit, botón deshabilitado y `role="alert"` se prueban tal cual).

## Casos cubiertos

1. Renderizado correcto del login.
2. Identidad ITSM y organización configurable.
3. Tema claro.
4. Tema oscuro.
5. Responsive (390, 820, 1440 y 1920 px) sin overflow horizontal.
6. Validación de correo.
7. Envío de OTP contra el entorno simulado.
8. Transición al formulario de código.
9. Botón deshabilitado con código incompleto.
10. Verificación exitosa.
11. Código incorrecto.
12. Mensajes de error.
13. Cambio de correo.
14. Cuenta atrás de reenvío.
15. Accesibilidad por teclado con anillo de foco visible.
    16–17. Contraste de tokens WCAG en claro y oscuro.
