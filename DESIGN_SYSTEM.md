# Design System — Komanda

> **REGLA OBLIGATORIA:** Antes de crear o modificar cualquier componente de interfaz es obligatorio leer y respetar este documento.
> Arquitectura visual oficial de **Komanda**, basada en el estilo Linear / Vercel implementado en toda la plataforma.

## 1. Identidad Visual y Paleta de Color (Dark Mode Oficial)

- **Tema único oficial:** Dark Mode constante (`class="dark"`).
- **Superficies:**
  - Fondo base de aplicación: `#0B0E14`
  - Tarjetas y contenedores Nivel 1: `#131722` con borde sutil `border-white/[0.06]` y radio `rounded-2xl`
  - Popovers, Dropdowns y Modales: `#131722` con borde `border-white/10` y elevación profunda `shadow-2xl shadow-black/80`
- **Acento Primario (Índigo):**
  - Botones primarios: `bg-indigo-600 hover:bg-indigo-500 text-white`
  - Contorno de enfoque (`focus` / `focus-within`) en TODOS los inputs, textareas, selects y comboboxes: `focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20`
  - Switches activos: `data-[state=checked]:bg-indigo-600`
  - Ítem activo en navegación / sidebar: `bg-indigo-500/10 text-indigo-400 font-medium rounded-lg`
- **Colores Prohibidos (Tokens Heredados):**
  - **PROHIBIDO** usar `cyan-*`, `sky-*`, `amber-*` u `orange-*` en botones primarios, bordes de enfoque, switches, loaders o estados `hover` de dropdowns (`data-[highlighted]` debe usar `bg-white/[0.08] text-slate-100`).
  - **PROHIBIDO** usar badges con fondo blanco sólido (`#FFFFFF`) sobre fondo oscuro.
- **Colores Semánticos (Solo para estados reales):**
  - Éxito / Activo / Resuelto: `bg-emerald-500/10 text-emerald-400 border-emerald-500/20`
  - Advertencia / Próximo a vencer / Medio: `bg-amber-500/10 text-amber-400 border-amber-500/20`
  - Crítico / Vencido / Riesgo Alto: `bg-red-500/10 text-red-400 border-red-500/20`

## 2. Tipografía y Jerarquía de Datos

- **Números Tabulares:** Aplicar `tabular-nums` obligatoriamente en todos los KPIs, cifras, porcentajes, precios, fechas y contadores.
- **Etiquetas de KPI:** `text-[11px] font-medium uppercase tracking-wider text-slate-400`.
- **Cifras Principales:** `text-2xl` o `text-3xl font-semibold tracking-tight text-slate-50`.
- **Capitalización:** Normalizar títulos de registros y listas a formato oración (evitar mayúsculas sostenidas o *Title Case* forzado en frases).

## 3. Reglas de Arquitectura UI y Patrones Anti-Plantilla IA

- **Cero párrafos explicativos dentro de widgets:** Nunca incluir bloques largos de disclaimers, notas metodológicas o advertencias técnicas dentro de tarjetas o formularios; moverlos siempre a un componente `<InfoTooltip />` discreto junto al título.
- **Cero tarjetas anidadas (`Card-in-card`):** No encajonar listas o barras dentro de múltiples contenedores con borde; usar divisores sutiles (`divide-y divide-white/[0.06]`) y espaciado limpio.
- **Barras de filtros compactas (1 sola fila):** Evitar más de 3 controles abiertos en línea. Cuando existan >3 filtros, agruparlos dentro de un botón `Filtros (N)` con `Popover`.
- **Evitar scroll vertical infinito:** Si una vista supera 3 bloques analíticos o de configuración distintos, organizarla mediante **Tabs** o un **Sidebar contextual único** (como en `/configuracion`).
- **Estados de Carga (Skeletons):** Prohibido usar spinners circulares cian o puntos rebotando centrados en pantalla; usar Skeletons (`animate-pulse bg-white/[0.06]`) respetando la estructura del layout.
- **Gráficas y Tooltips:** Toda gráfica (Recharts) debe usar tooltips oscuros (`bg-[#131722] border-white/10 text-slate-200`), barras con ancho controlado (`maxBarSize`), animaciones suaves (`450ms–600ms ease-out`) y leyendas alineadas sin etiquetas recortadas.
- **Renderizado de Texto e IA:** Todas las respuestas de chat/IA deben parsear Markdown real (sin mostrar asteriscos `**` ni JSON crudo) y mostrar citas a registros (`TCK-...`) como elementos interactivos.
