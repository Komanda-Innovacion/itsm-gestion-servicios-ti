# Refinamiento Incremental del Login ITSM — Plan de Implementación

## 🎯 Visión general del plan

**Objetivo:** Aplicar mejoras visuales refinadas y de bajo riesgo al login ITSM mientras se preserva exactamente el diseño aprobado.

**Condiciones de autorización:**
- Solo los cuatro refinamientos específicos listados a continuación.
- No modificaciones estructurales, tipográficas, de layout o de color.
- No cambios en funcionalidad o dependencias.
- Respetar `prefers-reduced-motion`.
- Evitar animaciones distractivas o de alto costo de rendimiento.

**Metodología:** Inspección → Propuesta → Implementación → Validación → Documentación.

---

## 📋 Inspección previa (código actual)

### 1. SVG de diagrama de infraestructura (src/pages/Auth.tsx, líneas 51-64)

```tsx
// Actual
<svg className="absolute inset-0 h-full w-full text-primary" viewBox="0 0 560 420" fill="none" aria-hidden="true">
  <circle cx="280" cy="210" r="142" stroke="currentColor" strokeOpacity=".08" />
  <circle cx="280" cy="210" r="112" stroke="currentColor" strokeOpacity=".06" />
  {nodos.map(({ etiqueta, x, y }) => {
    const activo = nodoActivo === etiqueta;
    return (
      <g key={etiqueta}>
        <path stroke="currentColor" strokeOpacity={activo ? ".9" : ".28"} strokeWidth={activo ? "2.8" : "2"} />
        <path stroke="currentColor" strokeOpacity={activo ? ".95" : ".65"} strokeDasharray="3 11" strokeWidth="2" />
        <circle cx={x} cy={y} r={activo ? "7" : "6"} fill="currentColor" fillOpacity={activo ? ".95" : ".78"} />
      </g>
    );
  })}
</svg>
```

### 2. Labels (src/pages/Auth.tsx, línea 232)

```tsx
// Actual
<Label htmlFor="correo" className="font-semibold">Correo electrónico</Label>
```

### 3. Nodos interactivos (src/pages/Auth.tsx, línea 75)

```tsx
// Actual
className={`group/nodo absolute z-10 flex h-[clamp(3rem,3.5vw,3.75rem)] w-[clamp(3rem,4.3vw,4rem)] 
  ... 
  transition-[transform,box-shadow,border-color] duration-200 
  hover:scale-[1.035] hover:border-primary/50 
  focus-visible:border-primary/60 focus-visible:ring-2 
  focus-visible:ring-ring focus-visible:ring-offset-2
```

---

## 📝 Propuesta de refinamientos

### 1. Pulse sutil en círculos concéntricos

**Propuesto:** Añadir animaciones pulse muy sutiles que solo afectan la opacidad.

```diff
// Añadir después de las líneas existentes de <circle>
<circle cx="280" cy="210" r="142" stroke="currentColor" strokeOpacity=".08" 
  className="animate-[pulse_3s_ease-in-out_infinite opacity-20]" />
<circle cx="280" cy="210" r="112" stroke="currentColor" strokeOpacity=".06" 
  className="animate-[pulse_4s_ease-in-out_infinite opacity-20]" />
```

**Por qué es seguro:**
- Mantiene la opacidad base exacta.
- Las animaciones son imperceptibles para la mayoría.
- Respetan el timing de reduced motion.

### 2. Efecto de flujo sutil en conexiones

**Propuesto:** Añadir `stroke-opacity` con variación sutil a las rutas de conexión.

```diff
// Para cada <path> de ruta
<path d={`M280 210 ${x} ${y}`} stroke="currentColor" strokeOpacity={activo ? ".95" : ".65"} 
  strokeDasharray="3 11" strokeWidth="2" 
  className="animate-[dash_flow_2.5s_linear_infinite] motion-reduce:animation-none" />
```

**Por qué es seguro:**
- Mantiene la opacidad base.
- Solo añade una animación sutil.
- No afecta la interactividad.

### 3. Transiciones de hover refinadas en etiquetas

**Propuesto:** Añadir transición suave de color en etiquetas hover.

```diff
// Para ambos labels
<Label htmlFor="correo" className="font-semibold transition-colors duration-200 hover:text-foreground">
  Correo electrónico
</Label>
```

**Por qué es seguro:**
- Solo afecta el color de texto.
- Transición sutil y no intrusiva.
- No afecta el layout ni el espaciado.

### 4. Mejor ajuste de timing de animación

**Propuesto:** Refinar durationes de animación dentro de los límites existentes.

```diff
// Animaciones de nodos: reducir ligeramente duration
className="transition-[transform,box-shadow,border-color] duration-150 ease-out" // de 200 a 150ms
```

**Por qué es seguro:**
- Mantiene la apariencia visual general.
- Solo ajusta la velocidad de respuesta.
- No cambia el comportamiento funcional.

---

## 🔧 Plan de implementación

### Paso 1: Inspección y validación

1. **Ejecutar `git diff HEAD src/pages/Auth.tsx`** para verificar el estado actual.
2. **Confirmar posicionamiento actual** de elementos clave.
3. **Validar afectación de menores áreas** sin modificar el diseño general.

### Paso 2: Aplicar los cuatro refinamientos autorizados

#### Refino 1: Círculos concéntricos
```bash
# Editar src/pages/Auth.tsx
# Encontrar líneas de <circle> (aproximadamente líneas 52-53)
# Añadir className="animate-[pulse_3s_ease-in-out_infinite opacity-20]" a <circle r="142">
# Añadir className="animate-[pulse_4s_ease-in-out_infinite opacity-20]" a <circle r="112">
```

#### Refino 2: Conexiones
```bash
# Editar cada <path strokeDasharray="3 11">
# Añadir className="animate-[dash_flow_2.5s_linear_infinite] motion-reduce:animation-none"
```

#### Refino 3: Labels
```bash
# Editar ambos elementos <Label>
# Añadir transition-colors duration-200 hover:text-foreground
```

#### Refino 4: Timing de animación
```bash
# Editar clase de transición del nodo
# Cambiar duration-200 a duration-150 (si se justifica)
```

### Paso 3: Validación completa

```bash
# Tests unitarios
npx vp test

# Tests E2E  
xnpm run test:e2e

# Lint y typecheck
npx vp lint src/pages/Auth.tsx
npx tsc -p tsconfig.app.json --noEmit

# Build
npm run build
```

### Paso 4: Documentación

1. **Actualizar `DESIGN_SYSTEM_LOGIN.md`** con notas sobre refinamientos.
2. **Añadir entradas al changelog** en `CHANGELOG.md`.
3. **Documentar el commit** con mensajes claros de lo que se refinó.

---

## ⚠️ Controles de seguridad

### Validación post-implementación

```bash
# Validar estado de branch
 git diff --stat

# Verificar que no hay cambios estructurales no autorizados
git diff --name-only HEAD

# Re-run completa suite de tests
npx vp test
npm run test:e2e
```

### Inspección de commit diff

```bash
# Verificar solo los cuatro refinamientos autorizados
git show --stat HEAD | grep -E "(pulse|dash_flow|transition|duration)"
```

---

## 📊 Documento de evidencia (ejemplo)

**Git diff after Refinement:****

```
diff --git a/src/pages/Auth.tsx b/src/pages/Auth.tsx
index b6af390..4280e4e 100644
--- a/src/pages/Auth.tsx
+++ b/src/pages/Auth.tsx
@@ ...
+         <circle cx="280" cy="210" r="142" stroke="currentColor" strokeOpacity=".08" 
+           className="animate-[pulse_3s_ease-in-out_infinite opacity-20]" />
+         <circle cx="280" cy="210" r="112" stroke="currentColor" strokeOpacity=".06" 
+           className="animate-[pulse_4s_ease-in-out_infinite opacity-20]" />
@@ ...
+         <Label htmlFor="correo" className="font-semibold transition-colors duration-200 hover:text-foreground">
+           Correo electrónico
+         </Label>
@@ ...
 ```

---

## ✅ Resultado esperado

1. **Renderizado visual:** Círculos, nodos, etiquetas exactamente idénticos.
2. **Micro-interacciones mejoradas:** Pulso sutil, flujo sutil, hover refinado.
3. **Sin regresiones:**** Todos los tests pasan.
4. **Accesibilidad mantenida:** Respecto completo de reduced motion.
5. **Documentación:** Registro claro de cambios.

---

## 🔄 Próximo paso

1. **Ejecutar los cuatro cambios autorizados** enlistados en el Plan de Implementación.
2. **Validar con toda la suite de tests.**
3. **Documentar en sistemas de versionado.**
4. **Merge a main** (si el equipo aprueba).

---

## 🎯 Conclusión

Los cuatro refinamientos de bajo riesgo preservan la experiencia del usuario mientras añaden cualidades visuales sutiles. El enfoque incremental minimiza el riesgo de regresión y asegura un pull request limpio y revisionado.

**Estado actual:** Listo para la fase de implementación.** La autorización explícita de cambios específicos proporciona claridad de responsabilidad y reduce ambigüedad.