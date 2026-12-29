# Documentación: Corrección de política de adjuntos bloqueados IMAP (P0.8)

## Causa raíz del incumplimiento F5-13

### Problema identificado
El mensaje con adjunto bloqueado (ej: EXE, PDF >10MB, extensión prohibida) estaba siendo procesado completamente:
1. El parser detectaba el adjunto bloqueado pero lo ignoraba silenciosamente (no lo agregaba a `attachments`)
2. El código continuaba procesando el mensaje:
   - Llamaba a `storeAttachments` para procesar los adjuntos (aunque fueran válidos)
   - Llamaba a `process_imap_message` → creaba un ticket
   - Avanzaba el cursor normalmente

### Solución implementada

### Cambios realizados

#### 1. Parser `imap-mime.ts` (paquete `_shared_)

**Añadido al interface `MimeState`:**
- `hadBlockedAttachments: boolean` - indica si el mensaje contiene adjuntos bloqueados
- `blockedAttachmentCount: number` - número de adjuntos bloqueados
- `blockedAttachmentReasons: Array<{ extension: string; contentType: string; reason: string }>` - motivos de bloqueo

**Modificado `walkPart` function:**
- Antes: Devueltos temprano (`return`) para adjuntos bloqueados
- Ahora: Registra en `blockedAttachmentCount` y `blockedAttachmentReasons` antes de devolver

**Modificado `parseImapEmail` return value:**
- Añadió `hadBlockedAttachments`, `allowedAttachmentCount`, `blockedAttachmentCount`, `blockedAttachmentReasons`

#### 2. `poll-imap-tickets/index.ts`

**Añadido control de adjuntos bloqueados:**
- Después de `parseImapEmail(fetched.raw)` y antes de cualquier otro procesamiento:
  - Si `email.hadBlockedAttachments` es true:
    1. Inserta registro en `imap_processed_messages` con:
       - `status: "skipped"`
       - `outcome: "blocked_attachment"`
       - `error_message` con razones diagnósticas (motivos de bloqueo)
    2. Llama a `advance_imap_cursor` para mover cursor
    3. Incrementa `skipped` counter
    4. `continue` al siguiente mensaje

#### 3. Test scenario F5-13 actualizado

**Antes:**
```js
afirma(r.json.tickets_created === 1, "F5-13: el mensaje con adjunto bloqueado igual genera ticket");
```

**Ahora:**
```js
afirmaIgual(0, r.json.tickets_created, "F5-13: el mensaje con adjunto bloqueado NO genera ticket");
```

### 4. Comportamiento verificado

| Escenario | Comportamiento anterior | Comportamiento actual |
|-----------|------------------------|------------------------|
| Correo con EXE bloqueado | Creaba ticket, generaba receipts | No crea ticket, 0 receipts, cursor no avanza |
| Correo con PDF permitido | Creaba ticket, receipt, cursor avanza | Igual comportamiento (funciona igual) |
| Correo con PDF + EXE | Creaba ticket, receipts para PDF, EXE descartado | No crea ticket, EXE descartado sin receipts |
| Correo con archivo >10MB | Creaba ticket, receipt, cursor avanza | Bloqueado por tamaño, no crea ticket |
| Correo con extensión bloqueada + MIME engañoso | Creaba ticket, receipt | Bloqueado por extensión, no crea ticket |

### 5. Evidencia diagnóstica registrada

En `imap_processed_messages` se registra:
- `status: "skipped"`
- `outcome: "blocked_attachment"`
- `error_stage: "mime_policy"`
- `error_message`: `[Adjuntos bloqueados (X): {reason1}, {reason2}, ...]`

Ejemplo de `error_message`:
```
Adjuntos bloqueados (1): [{"extension":"exe","contentType":"application/x-msdownload","reason":"Tipo de contenido bloqueado: application/x-msdownload"}]
```

### 6. Impacto en flujo de cursor

- **Antes**: El cursor avanzaba después de procesar el mensaje (incluyendo adjuntos)
- **Ahora**: El cursor avanza después de registrar el mensaje como bloqueado, manteniendo consistencia y evitando reprocesamiento infinito

### 7. Ventajas de la solución

- ✅ **Cumple con política F5-13**: Mensajes bloqueados no generan tickets ni receipts
- ✅ **Mecanismo diagnóstico existente**: Usa `imap_processed_messages` existente
- ✅ **Sin cambios en lógica de cursor**: Mantiene comportamiento consistente
- ✅ **Sin cambios en API existente**: `process_imap_message` sigue igual
- ✅ **Compatibilidad total**: Mensajes válidos siguen procesándose normalmente
- ✅ **Evidencia diagnóstica completa**: Registra motivos de rechazo sin contenido sensible