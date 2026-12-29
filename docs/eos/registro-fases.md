# Registro de fases del módulo EOS

Este archivo es el **punto único de seguimiento** del proyecto EOS. Debe
actualizarse al cerrar cada fase y en cada sesión relevante.

## Tabla de fases

| Fase | Nombre                         | Estado      | Documento        | Migraciones | Rutas / UI | Pruebas | Fecha de cierre |
| ---- | ------------------------------ | ----------- | ---------------- | ----------- | ---------- | ------- | --------------- |
| 0    | Descubrimiento y documentación | ✅ Completada | `fase-0.md`      | Ninguna     | Ninguna    | N/A     | 2026-12-28      |
| 1    | Scorecard                      | ⏳ Pendiente | Por crear        | Por definir | Por definir | Por definir | —           |
| 2    | Rocks                          | ⏳ Pendiente | Por crear        | Por definir | Por definir | Por definir | —           |
| 3    | Issues y To-Dos                | ⏳ Pendiente | Por crear        | Por definir | Por definir | Por definir | —           |
| 4    | Sesiones L10                   | ⏳ Pendiente | Por crear        | Por definir | Por definir | Por definir | —           |
| 5    | VTO y Accountability Chart     | ⏳ Pendiente | Por crear        | Por definir | Por definir | Por definir | —           |
| 6    | Integraciones, automatización y reportes | ⏳ Pendiente | Por crear | Por definir | Por definir | Por definir | — |

Estados sugeridos: `⏳ Pendiente`, `🚧 En curso`, `✅ Completada`, `⏸️ Pausada`,
`🔁 Reabierta`. El alcance detallado de cada fase está en `plan-maestro.md`.

## Bitácora de sesiones

| Fecha      | Fase | Rama               | Resumen                                                                 | Archivos principales |
| ---------- | ---- | ------------------ | ----------------------------------------------------------------------- | -------------------- |
| 2026-12-28 | 0    | `feat/eos-fase-0`  | Descubrimiento del repo, plan maestro, modelo de datos propuesto y decisiones. Sin cambios de código. | `docs/eos/*`         |

## Cómo cerrar una fase

Antes de cerrar: ejecutar `npm run lint` y `npm run build`; si fallan, corregir y
repetir hasta que ambos pasen. El cierre se registra en **un commit de la fase**
con mensaje `feat(eos): fase N — <resumen>` (sin mezclar cambios de otras fases
ni archivos ajenos). Al terminar, crear `docs/eos/fase-N.md` con la siguiente
estructura y actualizar las tablas de arriba:

```markdown
# Fase N — <Nombre de la fase>

## Objetivo
<Qué debía lograr la fase y qué quedó fuera de alcance.>

## Entregables
- <Migración(es) creadas/aplicadas, con nombre exacto.>
- <Servicios, repositorios, hooks, esquemas y tipos añadidos.>
- <Páginas, rutas y entradas de menú.>
- <Pruebas añadidas.>

## Cambios de base de datos
| Migración | Estado (aplicada/pendiente) | Tablas/objetos | Notas |
| --------- | --------------------------- | -------------- | ----- |

## Rutas y menú
| Ruta | Página | Acceso | Visible en menú |
| ---- | ------ | ------ | --------------- |

## Pruebas y verificación
- `npm run lint`: resultado real (exit code y errores corregidos, si hubo).
- `npm run build`: resultado real (exit code).
- Otros comandos ejecutados (typecheck, vitest, E2E) y su resultado real.

## Commit de la fase
- Mensaje: `feat(eos): fase N — <resumen>`
- Hash: `<hash>`

## Decisiones y desviaciones
- Decisiones nuevas (enlazar a `decisiones.md`).
- Cambios respecto al plan maestro y por qué.

## Riesgos y pendientes
- <Pendientes concretos con responsable o condición de desbloqueo.>

## Traspaso a la siguiente fase
- <Qué debe leer y hacer la siguiente sesión.>
```

## Reglas de actualización

1. **No borrar** entradas anteriores de la bitácora; agregar al final.
2. Si una fase se reabre, cambiar su estado y documentar el motivo en una nueva
   entrada de bitácora.
3. Toda decisión que afecte a fases posteriores se registra en `decisiones.md` y
   se referencia desde `fase-N.md`.
4. Si una migración se crea pero no se aplica a producción, dejarlo explícito en
   la tabla de cambios de base de datos de la fase y en `README.md`.
5. Mantener la tabla de estado de `README.md` sincronizada con este archivo.
