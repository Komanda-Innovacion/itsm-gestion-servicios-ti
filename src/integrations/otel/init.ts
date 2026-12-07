/**
 * Punto de entrada de la telemetría.
 *
 * Se importa como efecto secundario en `main.tsx` (antes que el resto de la
 * aplicación) para que la instrumentación de `fetch` esté activa antes de la
 * primera petición HTTP del navegador.
 */

import { iniciarTelemetria } from "./telemetria";

iniciarTelemetria();
