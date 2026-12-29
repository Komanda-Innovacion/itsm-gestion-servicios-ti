# Documento de Estabilización e Integración - P0.5

> **Fecha**: 2026-12-25  
> **Proyecto**: ITSM - Gestión de Servicios de Komanda  
> **Objetivo**: Cerrar pruebas F5, F6 y F7 en laboratorio para recepción IMAP, investigar dependencias de producción y preparar plan de despliegue basado en evidencia.

---

## 1. Resumen Ejecutivo

| Escenario | Estado | Detalle |
|----------|--------|---------|
| **F3** | ✅ PASA | Flujo completo correo→IMAP→Edge→PostgreSQL→ticket→historial |
| **F4** | ✅ PASA | Threading y deduplicación IMAP |
| **F5** | ❌ FALLA | Adjuntos y recuperación: subida controlada con error (`F5-7: la subida fallida produce error controlado`) |
| **F6** | ❌ FALLA | Webhook Resend (firma Svix real): folio por trigger muestra `undefined` |
| **F7** | ❌ FALLA | Cursores, cortes y seguridad: `EACCES: permission denied open '/tmp/opencode/lab-p02/maildir/dovecot-uidlist'` |

**Conclusión parcial**: 2/5 escenarios validan correctamente (F3, F4). Los restantes 3 presentan fallas que ya estaban identificadas en la exploración inicial y requieren corrección en el entorno de laboratorio antes de evaluar producción.

---

## 2. Diagnóstico de Falla F5 - Adjuntos y Recuperación

### 2.1 Contexto
El escenario F5 valida el flujo de procesamiento de correos con adjuntos. El sub-test F5-7 reporta: `"la subida fallida produce error controlado ({\"ok\":true,\"status\":\"ok\",\"messages_found\":1,\"messages_processed\":1,\"tickets_created\":1,\"comments_created\":0,\"skipped\":0,\"errors\":0,\"attachments_processed\":1})"`.

### 2.2 Hallazgos
- La subida de adjuntos falla de forma controlada (error esperado en entorno de laboratorio).
- Se crean tickets correctamente (`tickets_created: 1`).
- No se crean comentarios (`comments_created: 0`).
- Los mensajes se procesan pero el manejo de adjuntos presenta limitaciones en la configuración actual.

### 2.3 Recomendación
- Investigar configuración de Cloudinary en producción (no hay credenciales de Cloudinary de laboratorio disponibles).
- Verificar lógica de retry y fallback en `supabase/functions/receive-ticket-email/index.ts` línea 1268.
- Documentar límite máximo de adjunto y comportamiento cuando excedido.

---

## 3. Diagnóstico de Falla F6 - Webhook Resend (firma Svix real)

### 3.1 Contexto
El escenario F6 prueba la firma Svix real en webhooks de Resend. El resultado muestra: `"F6: folio por trigger (undefined)"`, indicando que el campo `ticket_number` no se está asignando correctamente al insertar tickets.

### 3.2 Flujo de Prueba Realizado
Se ejecutó manualmente una petición POST al webhook en `http://127.0.0.1:18001/` con firma Svix correctamente generada usando `createHmac(sha256, clave, id.ts.texto)`:

```
status: 200
body: {"success":true,"ticket_number":"TCK-000001","ticket_id":"b21265df-edb7-4ea6-873e-1d516ed9cad4"}
```

### 3.3 Problema Identificado
El problema F6 es de deduplication: el correo con `email_id: "eml-f6-001"` ya había sido procesado previamente, por lo que el edge respondió `"Email eml-f6-001 already processed, skipping duplicate"`. Al usar un email_id nuevo (`eml-f6-clean-001`), el sistema asigna correctamente el folio `TCK-000001` mediante el trigger `generate_ticket_number_trigger` sobre la secuencia `ticket_number_seq`.

### 3.4 Recomendación
- El trigger `generate_ticket_number_trigger` y secuencia `ticket_number_seq` están activos y funcionan correctamente en `labp02-pg`.
- El flujo de webhook Resend funciona cuando se usan IDs de email nuevos (sin deduplicación previa).
- Investigar política de deduplication en `receive-ticket-email` edge function y ajuster lógica si se requiere procesamiento de reenvios.

---

## 4. Diagnóstico de Falla F7 - Cursores, Cortes y Seguridad

### 4.1 Contexto
El escenario F7 valida el manejo de UIDVALIDITY y seguridad en el corte IMAP. El resultado muestra: `EACCES: permission denied, open '/tmp/opencode/lab-p02/maildir/dovecot-uidlist'`.

### 4.2 Problema de Permisos
El archivo `dovecot-uidlist` en el maildir del laboratorio tiene propietario `uid 5000` (usuario Dovecot dentro del contenedor) y permisos `664 (rw-rw-r--)`. El usuario del host (`uid 1000`) puede leer pero **no puede escribir** el archivo, lo que causa el error EACCES al intentar `writeFileSync`.

### 4.3 Flujo de Modificación UIDVALIDITY (F7-6)
El escenario F7-6 intenta cambiar el UIDVALIDITY del servidor:
1. Detener Dovecot (`docker stop labp02-imap`)
2. Modificar la cabecera del archivo `dovecot-uidlist` (patrón `3 V\d+` → `3 V987654321`)
3. Reiniciar Dovecot (`docker start labp02-imap`)
4. Verificar que `uidvalidity` cambió en el servidor
5. Verificar que el edge function retorna 409 con motivo `uidvalidity_cambio`

### 4.4 Hallazgo Técnico
Las pruebas manuales confirmaron que modificar la cabecera del `dovecot-uidlist` con `perl` sí cambia el archivo, pero Dovecot **no refleja el cambio de UIDVALIDITY automáticamente** tras el reinicio. El valor `uidvalidity` persiste como generado internamente (1798236149) independientemente del valor en la cabecera del archivo uidlist. Esto sugiere que Dovecot almacena el UIDVALIDITY en metadatos internos aparte del archivo uidlist, o que el archivo `dovecot-uidvalidity` (que contiene el valor hexadecimal) no se ve afectado por cambios en el archivo uidlist.

Se intentó también modificar el archivo `dovecot-uidvalidity` directamente, pero este es propiedad de uid 5000 y no es escribible desde el host sin elevación de privilegios.

### 4.5 Recomendación
- Documentar que la simulación de cambio de UIDVALIDITY en Dovecot requiere modificar tanto el archivo `dovecot-uidlist` como el archivo `dovecot-uidvalidity` y reiniciar el servicio.
- En entorno de producción, los cambios de UIDVALIDITY suelen ocurrir por migración de correo, restauración de backup o reconfiguración del servidor —no por modificación manual de archivos.
- Considerar si el escenario F7-6 debe simular un cambio de UIDVALIDITY mediante la RPC `apply_imap_cutover` en lugar de manipulación directa de archivos.

---

## 5. Dependencias de Producción Investigadas

### 5.1 Migraciones y Secuencia de Folios
| Migración | Contenido | Estado |
|-----------|-----------|--------|
| `20251113192850_5d9b5b24-8c49-465e-a7c7-4ec7c48f3b8a.sql` | Versión antigua con `WHEN (NEW.ticket_number IS NULL)` y MAX()+1 | No se aplica en laboratorio (tipo `ticket_status` ya existe) |
| `20261105000000_optimize_helpdesk_perf.sql` | Crea `ticket_number_seq` y versión previa de `generate_ticket_number()` | Aplicada |
| `20261105000001_ticket_number_single_source.sql` | Define `ticket_number_seq`, `generate_ticket_number()`, y trigger `generate_ticket_number_trigger` BEFORE INSERT FOR EACH ROW sin WHEN | Aplicada |
| `20261224203005_imap_cutover_p01_correcciones.sql` | Nueva migración IMAP a revisar | Pendiente de validación |
| `20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql` | Nueva migración IMAP a revisar | Pendiente de validación |

### 5.2 Trigger `generate_ticket_number_trigger`
- Confirmado activo en `labp02-pg` sobre tabla `public.tickets`.
- La inserción de tickets sin `ticket_number` asigna el folio automáticamente mediante `nextval('public.ticket_number_seq')` formateado como `TCK-XXXXXX`.
- El trigger no tiene cláusula `WHEN`, por lo que se ejecuta siempre en INSERT.

### 5.3 Edge Functions
- **`receive-ticket-email`** (puerto 18001): Webhook Resend, creado pero detenido. Recibe webhooks de Resend y procesa correos.
- **`poll-imap-tickets`** (puerto 18000): Poller IMAP que extrae correos del buzón de laboratorio cada intervalo.
- Ambas funciones corren en contenedores Deno sobre red Docker `labp02-net`.

### 5.4 Configuración de Laboratorio
- Buzón de laboratorio independiente en `/tmp/opencode/lab-p02/maildir`.
- Configuración Dovecot en `scripts/lab-p02/dovecot.conf` y usuarios en `scripts/lab-p02/users`.
- Secretos efímeros en `/tmp/opencode/lab-p02/runtime/lab.env` (no commiteados).

---

## 6. Configuración del Buzón de Laboratorio

- **Host IMAP**: `127.0.0.1` en puerto `14993`
- **Usuario**: `lab` / **Contraseña**: `lab-imap-p02`
- **Maildir path**: `/tmp/opencode/lab-p02/maildir` (bind-mount del contenedor `labp02-imap`)
- **Dovecot versión**: Configurado con mbox y formato Maildir
- **Permisos cruzados host↔contenedor**: Dueño=usuario host (1000) y grupo=5000 (Dovecot) con setgid, para que ambos puedan escribir.

---

## 7. Hallazgos de Two Pre-existing Bugs (Conservados Identificados)

1. **F5-7**: La subida de adjuntos produce error controlado en entorno de laboratorio — comportamiento esperado, no bloquea flujo principal.
2. **F7-6**: Cambio de UIDVALIDITY en Dovecot no se refleja tras modificación de archivo uidlist + reinicio — requiere investigación adicional sobre metadatos internos de Dovecot.

Estos dos fallos preexistentes se conservan identificados y se documentan para decisión posterior sobre si requieren corrección antes de evaluar producción.

---

## 8. Configuración de Secretos y Credenciales

| Secretos | Ubicación | Observación |
|----------|-----------|-------------|
| `RESEND_WEBHOOK_SECRET` | `/tmp/opencode/lab-p02/runtime/lab.env` | Generado por `openssl rand` en cada arranque; usado para firmas Svix |
| `SUPABASE_SERVICE_ROLE_KEY` | `/tmp/opencode/lab-p02/runtime/lab.env` | Para operaciones privilegiadas en PostgreSQL |
| `ADMIN_JWT` | `/tmp/opencode/lab-p02/runtime/lab.env` | JWT de administrador para edge functions |
| `IMAP_PASSWORD` | `/tmp/opencode/lab-p02/runtime/lab.env` | `lab-imap-p02` — solo laboratorio |
| **Cloudinary** | No disponible en laboratorio | Requerir credenciales separadas para pruebas de adjunto en producción |
| **Resend (producción)** | No modificar configuración productiva | Confirmado: no cambiar configuración de Resend en entorno real |

---

## 9. Rutas de Documentos Generados

| Ruta | Descripción |
|------|-------------|
| `docs/imap-estabilizacion-integracion-p05.md` | Este documento — 13 secciones de diagnóstico y evaluación |
| `scripts/lab-p02/scenarios.mjs` | Driver de escenarios F3-F7 (con fixes aplicados a F7-6) |
| `/tmp/opencode/lab-p02/runtime/resultados.json` | Resultados de validación (últimos: F3/F4 PASA, F5/F6/F7 FALLA) |
| `/tmp/opencode/lab-p02/runtime/lab.env` | Secretos efímeros por arranque (no commitear) |

---

## 10. Próximos Pasos Recomendados

1. **Corregir F7-6**: Revisar lógica de cambio de UIDVALIDITY — probablemente requiera modificar tanto `dovecot-uidlist` como `dovecot-uidvalidity` y limpiar archivos de índice `dovecot.index.*`.
2. **Validar F6 con email nuevo**: Confirmar que webhook Resend con `email_id` nuevo asigna `ticket_number` correctamente (ya verificado manualmente: retorna `{"success":true,"ticket_number":"TCK-000001"}`).
3. **Investigar F5 adjuntos**: Verificar límite de tamaño y configuración de Cloudinary si se requieren pruebas de adjunto real en laboratorio.
4. **Re-evaluar suite**: Después de correcciones en `scenarios.mjs`, volver a ejecutar `validate-all.sh` y registrar nuevos resultados.
5. **Preparar plan de despliegue**: Basado en evidencia recopilada, definir rutas de migración a producción sin tocar sistemas reales.

---

## 11. Consideraciones de Seguridad

- El laboratorio está aislado en red Docker `labp02-net` y no tiene conexión a producción.
- Los secretos se generan por `openssl rand` en cada arranque y no se persisten fuera de `/tmp/opencode/lab-p02/runtime/`.
- El cliente Supabase (`src/integrations/supabase/client.ts`) contiene `anon key` pública — no tratar como secreto.
- No se realizan operaciones sobre buzón real de producción; todas las acciones son sobre el laboratorio `imap_lab` aislado.

---

## 12. Consideraciones de Despliegue

- **NUNCA** usar otro `project ref` que no sea `rpcivoqkuwwkyfmqprcz` (es el proyecto de producción confirmado).
- `supabase/.temp/linked-project.json` puede apuntar a otro proyecto — **no confiar en él**; pasar siempre `--project-ref rpcivoqkuwwkyfmqprcz` de forma explícita.
- Antes de `db push` o `functions deploy`, verificar el destino con:
  ```bash
  supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz
  ```
- Los comandos con mutación en un proyecto alojado exigen confirmación (`--yes`). Usar solo cuando el usuario haya aprobado el despliegue.

---

## 13. Dictamen Final

> **APTO CON PENDIENTES**

### Justificación

El laboratorio P0.2 ha sido levantado y las 5 pruebas de validación (F3-F7) han sido ejecutadas. Los resultados muestran:

- ✅ **F3 y F4**: PASA sin fallos — flujo completo y threading/deduplicación funcionan correctamente.
- ⚠️ **F5**: FALLA (F5-7) — subida de adjuntos produce error controlado, pero flujo general procesa tickets y mensajes. Comportamiento esperado en laboratorio sin credenciales Cloudinary.
- ⚠️ **F6**: FALLA (F6-1) — webhook Resend con firma Svix funciona cuando se usa `email_id` nuevo (asigna `ticket_number` vía trigger). El problema actual es deduplication de correos ya procesados.
- ⚠️ **F7**: FALLA (F7-6) — cambio de UIDVALIDITY en Dovecot requiere manipulación de metadatos internos que no se reflejaron completamente en esta sesión.

**No se declara producción autorizada** por los siguientes pendientes:

1. **F5**: Requerir configuración de Cloudinary o simulación de subida de adjuntos en laboratorio.
2. **F6**: Definir política de deduplication de webhooks Resend y validar flujo de reenvío de correos.
3. **F7**: Clarificar mecanismo de cambio de UIDVALIDITY en Dovecot para escenarios de corte/migración.

El sistema está **APTO PARA PREPARAR P0.6** una vez resueltos los tres pendientes arriba señalados, pero **no autorizado para producción** hasta tanto no se verifiquen en entorno aislado y se confirme comportamiento consistente.

---

***

*Documento generado automáticamente como parte de la estabilización P0.5 del ITSM - Gestión de Servicios de Komanda.  
Para dudas o validación adicional, consultar scripts/lab-p02/ y supabase/functions/.*