# Design System — Login ITSM

**Producto:** ITSM - Gestión de Servicios de TI
**Pantalla:** `/auth` (`src/pages/Auth.tsx`)
**Estado:** baseline visual aprobado (V3.16). Este documento describe el diseño vigente; no propone un rediseño.
**Tema:** claro y oscuro con identidad propia (sin inversión automática de color).

---

## 1. Identidad

### 1.1 Identidad fija del producto

| Elemento            | Definición                                                                              |
| ------------------- | --------------------------------------------------------------------------------------- |
| Nombre              | `ITSM`                                                                                  |
| Nombre comercial    | `Gestión de Servicios de TI`                                                                     |
| Isotipo             | Retícula 2 × 2 de cuatro celdas cuadradas con borde de 3 px (`currentColor` = `primary`) |
| Composición de marca | Isotipo + separador vertical 1 px + nombre y nombre comercial                          |
| Ubicación           | Encabezado del panel editorial (escritorio) y encabezado superior del panel de acceso (tablet/móvil) |

Fuente única de verdad: `IDENTIDAD_PRODUCTO` en `src/services/platformIdentityService.ts`.

- El isotipo no es una imagen: son cuatro `<span>` con borde, por lo que hereda el color primario del tema y no requiere activos por tema.
- El nombre comercial se conserva siempre como segunda línea, en `text-muted-foreground`.

### 1.2 Identidad configurable de la organización

Se alimenta de la tabla `platform_identity` (consulta con `staleTime` de 5 minutos):

| Campo                  | Uso en el login                                                        |
| ---------------------- | ---------------------------------------------------------------------- |
| `nombre_organizacion`  | Nombre junto al logotipo                                               |
| `logo_claro`           | Logotipo para tema claro                                               |
| `logo_oscuro`          | Logotipo para tema oscuro                                              |
| `tema_predeterminado`  | Tema inicial cuando la persona no ha elegido uno                       |
| `frase_institucional`  | Sustituye la frase principal si está definida                          |

Reglas de composición:

- **Escritorio (≥ 1024 px):** marca del producto a la izquierda; bloque de la organización a la derecha, separado por un borde izquierdo de 1 px. Logotipo con altura máxima de 40 px y ancho máximo de 128 px; nombre a 14/16 px, peso 600.
- **Tablet y móvil:** la marca ocupa la izquierda y el bloque de la organización se alinea a la derecha. Si hay logotipo, se apila sobre el nombre (columna, alineada a la derecha). Por debajo de ~365 px el bloque pasa a una segunda línea (envoltura) para no invadir la marca.
- El logotipo conserva su **proporción nativa**: se neutraliza la regla global `img:not([width]):not([height])` con `!aspect-auto !bg-transparent` para evitar el recorte 16:9 y el fondo gris.
- El nombre se trunca con elipsis cuando no cabe; el texto completo permanece en el DOM para lectores de pantalla.
- Si no existe logotipo, solo se muestra el nombre. Si no existe nombre, solo el logotipo. Si no existe ninguno, el encabezado de la organización no se renderiza.

![Identidad configurable, escritorio (logotipo de demostración)](capturas/claro-identidad-configurable-escritorio-demo.png)

> Las capturas `*-identidad-configurable-*-demo.png` usan un logotipo y un nombre de prueba para validar la alineación. No son activos de una organización real.

---

## 2. Paleta de color

Los valores viven en `src/index.css` como variables HSL y se consumen vía Tailwind (`bg-background`, `text-foreground`, `border-border`, etc.). Cada tema tiene su propia definición; **no se invierte automáticamente**.

| Token                  | Claro — HSL          | Claro — HEX | Oscuro — HSL         | Oscuro — HEX | Uso en el login                              |
| ---------------------- | -------------------- | ----------- | -------------------- | ------------ | -------------------------------------------- |
| `--background`         | `40 12% 94%`         | `#f2f0ee`   | `225 20% 7%`         | `#0e1015`    | Fondo general de ambos paneles               |
| `--foreground`         | `225 20% 12%`        | `#181c25`   | `40 10% 92%`         | `#edebe9`    | Frase principal, títulos, etiquetas          |
| `--card`               | `40 10% 98%`         | `#fafaf9`   | `225 16% 11%`        | `#181a21`    | Nodos del diagrama y tooltips                |
| `--primary`            | `184 100% 42%`       | `#00c8d6`   | `184 100% 42%`       | `#00c8d6`    | Isotipo, línea cyan, iconos, relleno del botón |
| `--primary-foreground` | `0 0% 100%`          | `#ffffff`   | `0 0% 100%`          | `#ffffff`    | (No se usa en el login; el texto del botón es `slate-950` por contraste) |
| `--secondary`          | `40 8% 88%`          | `#e3e1de`   | `225 12% 18%`        | `#282b33`    | Superficies secundarias                      |
| `--muted`              | `40 8% 90%`          | `#e8e6e3`   | `225 12% 16%`        | `#24262e`    | Fondo de acciones secundarias en hover       |
| `--muted-foreground`   | `225 8% 41%`         | `#606471`   | `225 8% 58%`         | `#8b909c`    | Bajada editorial, ayudas, pie, placeholder   |
| `--accent`             | `36 90% 55%`         | `#f4a125`   | `36 90% 55%`         | `#f4a125`    | Reserva del sistema (no se usa en el login)  |
| `--destructive`        | `0 70% 55%`          | `#dd3c3c`   | `0 62% 50%`          | `#cf3030`    | Texto y borde del error                      |
| `--border` / `--input` | `40 8% 84%`          | `#d9d7d3`   | `225 12% 20%`        | `#2d3039`    | Bordes y campos                              |
| `--ring`               | `184 100% 28%`       | `#00858f`   | `184 100% 42%`       | `#00c8d6`    | Anillo de foco (cyan institucional)          |

Intención de cada tema:

- **Claro:** fondo cálido de papel (`40°`), tinta azulada (`225°`) y un único acento cyan frío. El contraste térmico es deliberado: no se convierte en un “modo oscuro invertido”.
- **Oscuro:** fondo azul-noche casi negro, superficies ligeramente más claras y el mismo cyan como única señal luminosa. El texto claro es cálido (`40°`), no blanco puro.

---

## 3. Tipografía

Familia: **Inter** (cargada por `@import` en `src/index.css`), fallback `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`. `JetBrains Mono` se usa en componentes de instrumentación, **no** en el login.

| Rol                               | Tamaño                                        | Peso                          | Interlineado | Tracking   |
| --------------------------------- | --------------------------------------------- | ----------------------------- | ------------ | ---------- |
| Frase principal (`h1`)            | `clamp(2rem, 3.15vw, 2.875rem)` → 32–46 px     | 700 (`bold`)                  | `0.94`       | `-0.035em` |
| Título del panel de acceso (`h2`) | 30 px / 32 px (`sm`)                          | 700 (`bold`)                  | normal       | `tight`    |
| Bajada editorial                  | 16.8 px / 18 px (`sm`)                        | 400                           | `1.625`      | normal     |
| Texto de acceso                   | 16 px                                         | 400                           | normal       | normal     |
| Nombre de producto en marca       | 27.2 px (`1.7rem`)                            | 700                           | `none`       | `tight`    |
| Nombre comercial en marca         | 14 px                                         | 400                           | normal       | normal     |
| Nombre de organización            | 14 px / 16 px (`sm`)                          | 600 (`semibold`)              | `tight`      | normal     |
| Etiquetas de campo                | 14 px                                         | 600 (`semibold`)              | normal       | normal     |
| Valor de campo                    | 16 px                                         | 400                           | normal       | normal     |
| Código OTP                        | 24 px                                         | 600                           | normal       | `0.45em`   |
| Botones                           | 16 px                                         | 600                           | normal       | normal     |
| Lista de servicios                | 13 px                                         | 500                           | normal       | normal     |
| Tooltip del diagrama              | 12 px                                         | 500                           | normal       | normal     |
| Mensaje de error                  | 14 px                                         | 400                           | normal       | normal     |
| Pie de página                     | 12 px                                         | 400                           | normal       | normal     |

¹ La carga de Inter incluye 300, 400, 500, 600 y 700. La frase principal declara ahora `font-bold` (700) para que el peso declarado coincida con el peso realmente disponible: no se descargan fuentes nuevas ni cambia el trazo visible (antes el navegador ya resolvía el 800 declarado con la variante 700).

Escala práctica: 12 / 13 / 14 / 16 / 18 / 24 / 30–32 / 32–46 px.

---

## 4. Espaciado

Base: múltiplos de 4 px (escala Tailwind). Valores usados en el login: 4, 8, 12, 16, 20, 24, 28, 32, 36 px.

### Ritmo del bloque editorial

| Relación                       | Valor | Clase      |
| ------------------------------ | ----- | ---------- |
| Frase principal → línea cyan   | 20 px | `mt-5`     |
| Línea cyan → bajada editorial  | 16 px | `mt-4`     |
| Bajada → lista de servicios    | 32 px | `mt-8`     |
| Entre servicios (horizontal)   | 12 px | `sm:gap-x-3` (20 px en móvil: `gap-x-5`) |
| Entre servicios (vertical)     | 12 px | `gap-y-3`  |

### Ritmo del panel de acceso

| Relación                          | Valor | Clase        |
| --------------------------------- | ----- | ------------ |
| Encabezado de organización → contenido | 32 px | `mb-8`   |
| Insignia de escudo → título       | 20 px | `mb-5`       |
| Título → subtítulo                | 12 px | `mt-3`       |
| Bloque de título → formulario     | 32 px | `mb-8`       |
| Etiqueta → campo                  | 8 px  | `space-y-2`  |
| Entre campos del formulario       | 24 px | `space-y-6`  |
| Formulario → separador            | 28 px | `my-7`       |
| Separador → pie                   | 36 px | `mt-9`       |

### Márgenes de panel

| Vista            | Panel editorial                                             | Panel de acceso                                    |
| ---------------- | ----------------------------------------------------------- | -------------------------------------------------- |
| Móvil            | `px-6 py-8`                                                 | `px-5 py-10`                                       |
| Tablet (`sm`)    | `px-10`                                                     | `px-10`                                            |
| Escritorio (`lg`) | `px-[clamp(2.5rem,5vw,5rem)] py-8`                         | `px-[clamp(2rem,3.2vw,3.25rem)]`                   |

Anchos de contenido: columna editorial `max-w-[440px]`; formulario `max-w-[460px]`; diagrama `max-w-[640px]`.

---

## 5. Radios y bordes

| Elemento                       | Radio                          |
| ------------------------------ | ------------------------------ |
| Token global `--radius`        | `0.75rem` (12 px)              |
| Botón principal y campos       | `rounded-xl` (12 px)           |
| Insignia del escudo            | `rounded-2xl` (16 px)          |
| Nodos satélite del diagrama    | `rounded-2xl` (16 px)          |
| Nodo central del diagrama      | `1.8rem` (28.8 px)             |
| Tooltip                        | `9px`                          |
| Alerta de error                | `rounded-lg` (8 px)            |
| Celdas del isotipo             | `5px` (marca) / `6px` (`rounded-md`, nodo central) |
| Línea cyan                     | `rounded-full`                 |

Bordes: 1 px sólido con `border-border` (nodos: `border-border/80`; nodo central: `border-primary/60`; alerta: `border-destructive/30`). Foco: anillo de 2 px con desplazamiento de 2 px (`ring-offset-background`).

---

## 6. Sombras

| Elemento                         | Sombra                                                        |
| -------------------------------- | ------------------------------------------------------------- |
| Nodo satélite (reposo)           | `0 14px 36px -22px hsl(var(--foreground) / .5)`               |
| Nodo satélite (hover/foco)       | `0 18px 38px -20px hsl(var(--primary) / .4)`                  |
| Nodo central                     | `0 22px 75px -26px hsl(var(--primary) / .78)`                 |
| Botón principal (reposo)         | `0 10px 24px -14px hsl(var(--primary) / .9)`                  |
| Botón principal (hover)          | `0 14px 30px -14px hsl(var(--primary) / .9)`                  |
| Campo de texto                   | `shadow-sm`                                                   |
| Tooltip                          | `shadow-md`                                                   |

Las sombras son suaves y descendentes; el cyan solo aparece como halo en el nodo central y en el botón principal.

---

## 7. Botones

### 7.1 Acción principal

- Alto 56 px (`h-14`), ancho completo, `rounded-xl`, texto 16/600.
- Fondo `--primary`, texto `slate-950` (`#020617`) para máximo contraste sobre cyan (9.83:1).
- Icono a la derecha (`ArrowRight` / `Check`) o spinner a la izquierda, 16 px, separación 8 px.
- Hover: `bg-primary/90` (variante base) + sombra elevada. Activo: `scale(0.97)` de la variante base.
- Foco: anillo de 2 px `--ring` con offset de 2 px.
- Deshabilitado: `opacity-80` + `pointer-events-none`.

| Estado      | Apariencia                                                     |
| ----------- | -------------------------------------------------------------- |
| Reposo      | Cyan pleno, sombra baja                                        |
| Hover       | Cyan ligeramente oscurecido, sombra más amplia                 |
| Foco        | Anillo cyan de 2 px separado 2 px del borde                    |
| Cargando    | Spinner girando + “Enviando código…” / “Verificando…”           |
| Deshabilitado | Opacidad 80 %, sin interacción (correo vacío, código < 6, bloqueo por intentos) |

### 7.2 Acciones secundarias (fantasma)

- `Cambiar correo` y `Reenviar código` usan la variante `ghost`, sin relleno en reposo.
- Hover local: `bg-muted` + `text-foreground` (se evita el ámbar de la variante global, que daba 2:1 con texto blanco).
- Reenvío deshabilitado durante la cuenta atrás de 60 s; muestra `Reenviar en Ns`.

---

## 8. Campos de formulario

| Campo                | Especificación                                                                 |
| -------------------- | ------------------------------------------------------------------------------ |
| Correo electrónico   | `type="email"`, `autoComplete="email"`, alto 56 px, `rounded-xl`, icono `Mail` a la izquierda (18 px), `pl-11` |
| Código de verificación | `inputMode="numeric"`, `autoComplete="one-time-code"`, `maxLength=6`, centrado, 24 px/600, tracking `0.45em` |
| Fondo                | `--background` con borde `--input` y `shadow-sm`                                |
| Foco                 | Anillo de 2 px `--ring` + offset de 2 px (tratamiento base del componente `Input`) |
| Placeholder          | `correo@ejemplo.com` / `000000`, color `--muted-foreground`                     |
| Validación           | Solo dígitos en el OTP; el botón permanece deshabilitado hasta tener 6 dígitos  |
| Ayuda                | “Enviamos un código a **correo**”, `role="status"` + `aria-live="polite"`       |

---

## 9. Estados del sistema

| Estado        | Comportamiento                                                                                      |
| ------------- | --------------------------------------------------------------------------------------------------- |
| Hover         | Nodos: escala 1.035, borde `primary/50`, sombra cyan. Botón: sombra elevada. Secundarios: `bg-muted`. |
| Foco          | Anillo de 2 px `--ring` con offset; nodos con `focus-visible:ring-2` y tooltip visible.              |
| Cargando      | `aria-busy="true"` en el formulario, spinner `LoaderCircle`, textos “Enviando código…” / “Verificando…”. |
| Error         | Alerta `role="alert"`, borde `destructive/30`, fondo `destructive/10`, texto `destructive` (`dark:text-red-400`), e intentos restantes. |
| Deshabilitado | Botón principal `opacity-80`; reenvío fantasma con opacidad base y cuenta atrás visible.             |
| Éxito         | Navegación a `/` (la sesión la gestiona `AuthContext`).                                             |
| Movimiento reducido | `motion-reduce:transition-none` / `motion-reduce:animate-none` y regla global de `prefers-reduced-motion`. |

---

## 10. Iconografía

- Librería: **lucide-react**, trazo 2 por defecto; en el diagrama, trazo `1.7`.
- Tamaños: 16 px (botones y servicios), 18 px (campo de correo), 28 px (escudo), 22–28 px (nodos, con `clamp`), 14 px (icono dentro del tooltip).
- Los iconos decorativos llevan `aria-hidden="true"`; el nombre accesible lo aporta el texto o el `aria-label` del contenedor.
- Isotipo de marca: no es un icono de lucide, es una retícula CSS de cuatro celdas.

---

## 11. Etiquetas y tooltips del diagrama

- Cada nodo satélite es un `role="img"` con `aria-label` (Endpoints, Infraestructura, Servidores, Inventario, Help Desk) y `tabIndex={0}`.
- La etiqueta visual es un tooltip sobre el nodo: fondo `--card`, borde `--border`, radio 9 px, texto 12/500, icono 14 px en `primary`.
- Aparece con hover o foco (`group-hover` / `group-focus-visible`), transición de opacidad y desplazamiento de 6 px en 200 ms.
- El tooltip es `aria-hidden` porque duplica el `aria-label`; así no se anuncia dos veces.
- Al enfocar un nodo, la línea correspondiente sube de opacidad (`.28` → `.9`) y el punto crece de 6 a 7 px.

![Etiquetas del diagrama (tema claro)](capturas/claro-diagrama-etiquetas.png)
![Etiquetas del diagrama (tema oscuro)](capturas/oscuro-diagrama-etiquetas.png)

---

## 12. Diagrama de infraestructura

Contenedor `aspect-[1.35/1]`, ancho máximo 640 px; SVG con `viewBox="0 0 560 420"` y trazo `currentColor` (hereda `primary`).

| Elemento        | Geometría                                                        |
| --------------- | ---------------------------------------------------------------- |
| Núcleo          | Centro (280, 210)                                                |
| Anillos         | `r = 142` (opacidad .08) y `r = 112` (opacidad .06)              |
| Endpoints       | (280, 74)                                                        |
| Infraestructura | (112, 160)                                                       |
| Servidores      | (448, 160)                                                       |
| Inventario      | (145, 330)                                                       |
| Help Desk       | (415, 330)                                                       |

- Cada conexión se dibuja dos veces: una línea sólida (opacidad .28 / .9 al activarse) y una punteada (`3 11`, opacidad .65 / .95) que aporta textura de instrumentación.
- Nodos satélite: caja `clamp(3rem…3.75rem)` de alto por `clamp(3rem…4rem)` de ancho, icono `clamp(22px…28px)`, fondo `--card`.
- Núcleo: caja `clamp(4.5rem…6rem)` × `clamp(5.25rem…8rem)`, borde `primary/60`, isotipo 2 × 2 con borde 4 px.
- El diagrama solo se muestra en escritorio (`lg`); en tablet y móvil se oculta para preservar la jerarquía del acceso.

---

## 13. Composición general

- Dos paneles: editorial (mensaje + diagrama) y acceso (formulario).
- Escritorio: `grid-cols-[minmax(0,1.5fr)_minmax(390px,1fr)]`, ambos con `min-h-[100svh]`, separados por un borde vertical.
- Tablet y móvil: una columna; **el acceso va primero** (`order-1`) y la pieza editorial después (`order-2`), separadas por un borde superior.
- Fondo editorial: gradiente radial desde el 78 % / 48 % con `primary/12`, más un anillo decorativo de 420 px en la esquina inferior izquierda (`border-primary/10`). Ambos son `pointer-events-none`.
- La pieza editorial se centra verticalmente (`my-auto`) y conserva el diagrama en la segunda columna de su grid interna (1.25fr / 0.75fr).

---

## 14. Validación responsive

Medido con Chromium sobre el build de desarrollo (`document.scrollWidth` vs `clientWidth`):

| Vista                 | Paneles        | Desbordamiento horizontal | Alto del documento |
| --------------------- | -------------- | ------------------------- | ------------------ |
| 1920 × 1080           | 2 columnas     | No                        | 1080 px            |
| 1440 × 900            | 2 columnas     | No                        | 900 px             |
| 1366 × 768            | 2 columnas     | No                        | 768 px             |
| Tablet 820 × 1180     | 1 columna      | No                        | 1593 px (scroll vertical) |
| Móvil 390 × 844       | 1 columna      | No                        | 1314 px (scroll vertical) |
| Extra 320 y 360 px    | 1 columna      | No                        | —                  |

Comprobaciones adicionales:

- En 320–360 px el encabezado de la organización se envuelve a una segunda línea alineada a la derecha; no se superpone con la marca.
- El nombre se trunca con elipsis cuando excede el ancho disponible.
- La frase principal conserva cuatro líneas fijas en escritorio y se adapta a 3–4 líneas en móvil sin desbordar.
- No hay scroll horizontal en ninguno de los tamaños probados.

### Capturas

| Tema   | 1920 | 1440 | 1366 | Tablet | Móvil |
| ------ | ---- | ---- | ---- | ------ | ----- |
| Claro  | [ver](capturas/claro-1920x1080.png) | [ver](capturas/claro-1440x900.png) | [ver](capturas/claro-1366x768.png) | [ver](capturas/claro-tablet-820x1180.png) | [ver](capturas/claro-movil-390x844.png) |
| Oscuro | [ver](capturas/oscuro-1920x1080.png) | [ver](capturas/oscuro-1440x900.png) | [ver](capturas/oscuro-1366x768.png) | [ver](capturas/oscuro-tablet-820x1180.png) | [ver](capturas/oscuro-movil-390x844.png) |

---

## 15. Contraste y accesibilidad

Medición sobre los colores computados (texto sobre su fondo efectivo):

| Elemento              | Claro   | Oscuro  | Umbral AA (texto normal) |
| --------------------- | ------- | ------- | ------------------------ |
| Frase principal       | 15.00:1 | 16.00:1 | 4.5:1                    |
| Bajada editorial      | 5.17:1  | 5.93:1  | 4.5:1                    |
| Etiqueta de campo     | 15.00:1 | 16.00:1 | 4.5:1                    |
| Placeholder           | 5.17:1  | 5.93:1  | 4.5:1                    |
| Texto del botón       | 9.83:1  | 9.83:1  | 4.5:1                    |
| Pie de página         | 5.17:1  | 5.93:1  | 4.5:1                    |
| Alerta de error       | 4.68:1  | 7.45:1  | 4.5:1                    |

### Anillo de foco

| Medición                      | Claro (`184 100% 28%`) | Oscuro (`184 100% 42%`) | Referencia 1.4.11 |
| ----------------------------- | ---------------------- | ----------------------- | ----------------- |
| `--ring` sobre `--background` | 3.88:1                 | 9.26:1                  | ≥ 3:1             |
| `--ring` sobre `--card`       | 4.23:1                 | 8.49:1                  | ≥ 3:1             |
| `--ring` sobre `--muted`      | 3.54:1                 | 4.70:1                  | ≥ 3:1             |
| `--ring` sobre `--border`     | 3.07:1                 | —                       | ≥ 3:1             |

Notas:

- `--muted-foreground` en claro se oscureció de `225 8% 45%` a `225 8% 41%`: pasa de 4.47:1 a **5.17:1** sobre `--background`, de 4.08:1 a **4.72:1** sobre `--muted` y a 5.63:1 sobre `--card`. En oscuro ya cumplía (5.93:1 / 4.70:1) y no se modificó.
- El anillo de foco usa el mismo cyan institucional con más profundidad en tema claro (`--ring`: `184 100% 42%` → `184 100% 28%`), de modo que pasa de 1.81:1 a **3.88:1** sobre el fondo. `--primary` permanece intacto en `184 100% 42%`; en oscuro el anillo no necesitaba cambios (9.26:1).
- El anillo se aplica con `ring-offset-2`, por lo que el indicador queda separado del relleno del botón por el color de fondo: el contraste evaluado es el del anillo frente a su superficie adyacente.
- Todos los controles interactivos son alcanzables con teclado; los nodos del diagrama exponen su nombre por `aria-label`; los errores se anuncian con `role="alert"` y el estado del envío con `aria-live="polite"`.

---

## 16. Autenticación por correo y OTP

Validación funcional en navegador con intercepción de red (sin tocar Supabase Auth ni Resend reales):

1. **Paso correo:** se invoca la función edge `auth-request-code` con `{ email }`; esta genera el OTP con `generateLink` y lo envía solo por Resend (sin enlace). La UI pasa al paso de código y arranca la cuenta atrás de 60 s. (Antes se usaba `signInWithOtp`, cuyo correo salía como magic link según la plantilla remota.)
2. **Paso código:** se muestran el campo de 6 dígitos, el destinatario y las acciones “Cambiar correo” / “Reenviar código”.
3. **Validación local:** con menos de 6 dígitos el botón permanece deshabilitado.
4. **Verificación:** se envía `verifyOtp` con `{ email, token, type: "email" }`.
5. **Error:** la alerta muestra el mensaje del proveedor y los intentos restantes; el usuario permanece en el paso de código.
6. **Cambiar correo:** regresa al paso 1 y limpia código y error.
7. **Reenvío:** deshabilitado durante la cuenta atrás; al llegar a 0 vuelve a estar disponible.

Resultados en claro y oscuro: idénticos. Capturas: [claro](capturas/claro-otp-1440x900.png), [oscuro](capturas/oscuro-otp-1440x900.png), [error claro](capturas/claro-error-otp-1440x900.png), [error oscuro](capturas/oscuro-error-otp-1440x900.png).

---

## 17. Ajustes de precisión aplicados en este cierre

| Ajuste                                        | Antes                          | Después                        | Motivo                                              |
| --------------------------------------------- | ------------------------------ | ------------------------------ | --------------------------------------------------- |
| Espacio frase → línea cyan                    | `mt-6` (24 px)                 | `mt-5` (20 px)                 | Compactar el bloque editorial sin alterar el texto  |
| Espacio línea cyan → bajada                   | `mt-5` (20 px)                 | `mt-4` (16 px)                 | Equilibrar la relación línea/texto                  |
| Logotipo de la organización                   | proporción forzada 16:9 + fondo gris | proporción nativa, sin fondo | Evitar deformación del logotipo configurable        |
| Bloque de organización en tablet/móvil        | fila, sin envoltura            | columna + envoltura + truncado | Evitar colisión con la marca en anchos pequeños     |
| Alerta de error en oscuro                     | 4.04:1                         | 7.45:1                         | Legibilidad del estado de error                     |
| Hover de acciones secundarias                 | ámbar con texto blanco (≈2:1)  | `bg-muted` + `text-foreground` | Legibilidad del estado hover                        |
| Foco de campos                                | anillo `primary/30`            | anillo base de `Input` (`--ring`) | Restaurar el patrón del componente y hacer visible el foco |
| `--muted-foreground` (claro)                  | `225 8% 45%` (4.47:1)          | `225 8% 41%` (5.17:1)          | Cumplir WCAG AA en todo el sistema                  |
| `--ring` (claro)                              | `184 100% 42%` (1.81:1)        | `184 100% 28%` (3.88:1)        | Indicador de foco perceptible (1.4.11) sin cambiar la identidad |
| Anillo de foco en el login                    | `ring-primary`                 | `ring-ring`                    | Consumir el token corregido en botones y nodos      |
| Peso de la frase principal                    | `font-extrabold` (800)         | `font-bold` (700)              | Declarar solo pesos realmente cargados              |

No se modificó la composición, la frase principal, el tamaño ni la posición del diagrama, ni la lógica de autenticación.

---

## 18. Entregables y verificación

- **Capturas:** `docs/design-system/capturas/` (10 vistas principales, 2 de OTP, 2 de error, 2 de etiquetas del diagrama, 3 de identidad configurable de demostración). Evidencia del hardening en `docs/design-system/capturas-hardening/`.
- **Build:** `npm run build` → correcto (Vite 8/Rolldown + PWA, 301 entradas precacheadas).
- **Pruebas unitarias:** `npx vp test` → 18 archivos, 210 pruebas aprobadas (202 previas + 8 de contraste de tokens).
- **Pruebas E2E:** `npm run test:e2e` → 17 pruebas aprobadas en Chromium (15 del login + 2 de tokens en navegador).
- **Lint:** `npx vp lint` → sin errores en los archivos modificados.
- **Typecheck del archivo:** `npx tsc -p tsconfig.app.json --noEmit` → sin errores nuevos en `Auth.tsx` (los 169 errores preexistentes del proyecto no cambian).
- **Archivos modificados:** `src/index.css`, `src/pages/Auth.tsx`, `playwright.config.ts`, `package.json`, `tests/designTokensContrast.test.ts`, `e2e/`; documentación y capturas en `docs/design-system/`.
- **OTP:** flujo verificado de extremo a extremo a nivel de UI y payload; sin cambios en Supabase Auth, Resend ni en `useAuthOperations`.

### Recomendaciones (no aplicadas, requieren decisión global)

1. Cargar el peso 800 real de Inter si en el futuro se desea un extrabold auténtico; hoy el diseño aprobado usa 700 real.
2. Sustituir los `focus-visible:ring-primary` restantes de otros módulos por `ring-ring` para homogeneizar el foco con el token corregido (fuera del alcance del login).

---

## 19. Hardening de accesibilidad y pruebas E2E

Cierre de las cuatro observaciones pendientes del baseline, sin rediseñar la pantalla ni tocar el flujo de autenticación.

### 19.1 Contraste de tokens

Ver sección 15. Resumen de decisiones:

| Observación                          | Antes                 | Después               | Resultado |
| ------------------------------------ | --------------------- | --------------------- | --------- |
| `--muted-foreground` (claro)         | 4.47:1 sobre el fondo | 5.17:1 sobre el fondo | AA cumplido |
| `--muted-foreground` sobre `--muted` | 4.08:1                | 4.72:1                | AA cumplido |
| `--ring` (claro)                     | 1.81:1                | 3.88:1                | 1.4.11 cumplido |
| `--ring` (oscuro)                    | 9.26:1                | 9.26:1                | Sin cambios |
| `--primary`                          | `184 100% 42%`        | `184 100% 42%`        | Identidad intacta |

Los tokens se validan de forma automática con `tests/designTokensContrast.test.ts` (lee `src/index.css`) y con `e2e/design-tokens.e2e.ts` (lee las variables computadas en el navegador).

### 19.2 Tipografía

- Inter se carga con pesos 300, 400, 500, 600 y 700 (`@import` en `src/index.css` y `preload` en `index.html`).
- El `h1` declaraba `font-extrabold` (800), peso inexistente en la carga: el navegador resolvía con 700.
- Decisión: declarar `font-bold` (700). **No** se añaden pesos ni fuentes nuevas (sin coste de rendimiento, licencias ni cambios de composición).

### 19.3 Pruebas E2E

`playwright.config.ts` apunta a `e2e/` con el sufijo `.e2e.ts` (misma convención que `tests-e2e/`, sin colisión con Vitest). El puerto se puede ajustar con `E2E_BASE_PORT` (por defecto 8080). Detalle en `e2e/README.md`.

Casos cubiertos (17):

| #   | Caso |
| --- | ---- |
| 1   | Renderizado completo del login |
| 2   | Identidad ITSM + organización configurable |
| 3   | Tema claro con tokens aplicados |
| 4   | Tema oscuro |
| 5   | Responsive 390 / 820 / 1440 / 1920 sin overflow horizontal |
| 6   | Validación de correo sin disparar OTP |
| 7   | Envío de OTP con `create_user: false` contra entorno simulado |
| 8   | Transición al formulario de código |
| 9   | Botón deshabilitado con código incompleto |
| 10  | Verificación exitosa y navegación |
| 11  | Código incorrecto |
| 12  | Mensajes de error (fallo de envío) |
| 13  | Cambio de correo |
| 14  | Cuenta atrás de reenvío |
| 15  | Flujo completo por teclado con anillo de foco visible |
| 16  | Tokens de contraste en claro (navegador) |
| 17  | Tokens de contraste en oscuro (navegador) |

Seguridad de las pruebas: `e2e/support/auth-mock.ts` intercepta todo `*.supabase.co` y Google Fonts a nivel de red. No se usan credenciales reales, no se envía correo, no se desactivan controles y no se toca producción.

### 19.4 Evidencia visual

Capturas nuevas en `docs/design-system/capturas-hardening/` comparadas contra el baseline aprobado:

| Vista                  | Píxeles distintos | Delta máx. de canal |
| ---------------------- | ----------------- | ------------------- |
| Claro 1440 × 900       | 0.87 %            | 12 / 255            |
| Oscuro 1440 × 900      | 0.00 %            | 0                   |
| Claro móvil 390 × 844  | 2.17 %            | 12 / 255            |
| Oscuro móvil 390 × 844 | 0.11 %            | 56 / 255            |

La diferencia se concentra en el texto que usa `--muted-foreground` (token corregido) y en artefactos de antialiasing del `fullPage` móvil. No cambian estructura, jerarquía, espaciado ni posición de ningún elemento.
