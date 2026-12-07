# Informe de Auditoría de Seguridad - ITSM - Gestión de Servicios de TI

## Resumen Ejecutivo

Este informe presenta un análisis de seguridad del sistema ITSM (Gestión de Servicios de TI) para la organización basado en la inspección de código fuente, configuraciones de base de datos y políticas RLS (Row Level Security).

**Estado General: ALTO RIESGO** - Múltiples vulnerabilidades críticas detectadas que requieren atención inmediata.

---

## 1. Análisis de Componentes Críticos

### 1.1 Cliente Supabase (`src/integrations/supabase/client.ts`)

**Estado: INFORMACIÓN**
- ✅ La clave `anon_key` está hardcodeada (como es intencional - es pública)
- ✅ URL del proyecto está explícita
- ⚠️ No hay configuración de `auth.debug` o medidas anti-fingerprinting

### 1.2 Autenticación y Gestión de Sesiones

**Estado: POTENCIAL DE RIESGO**
- ⚠️ **Clave crítica**: La clave AES para encriptación de sesiones está hardcodeada:
  ```typescript
  const passphrase = encoder.encode("techpulse-secure-session-key");
  ```
  Esto permite a cualquiera con acceso al código frontend decifrar las sesiones.

- ⚠️ **CORS Permisivo**: Múltiples Edge Functions usan:
  ```typescript
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    ...
  };
  ```
  Esto permite peticiones desde cualquier origen.

- ✅ **Validación de sesión**: Implementa verificación de rol contra la base de datos
- ✅ **Autolock de sesión**: Expira sesiones para usuarios no-admin después de 5 minutos
- ⚠️ **Cookie en localStorage**: El "secure cookie" se almacena en localStorage, no es HTTP-only

### 1.3 Password Vault (Bóveda de Contraseñas)

**Estado: BUENO (con advertencias)**

**Aspectos Positivos:**
- ✅ Cifrado E2E con WebCrypto API (AES-256-GCM)
- ✅ Uso de PBKDF2 con 600,000 iteraciones para derivar claves
- ✅ Las contraseñas nunca se persisten en texto plano
- ✅ RLS restringe acceso solo a admins
- ✅ Sistema de versiones para rotación de contraseñas
- ✅ Blind indexing para búsqueda segura

**Riesgos Identificados:**
- ⚠️ **Seed fijo para derivación**: La master password para derivar claves está hardcodeada
- ⚠️ **Clave de sesión en frontend**: La DEK (Data Encryption Key) se deriva con una semilla conocida

### 1.4 Edge Functions - Seguridad de APIs

**Estado: MULTIPLES PROBLEMAS IDENTIFICADOS**

#### 1.4.1 Función `admin-create-user`
- ✅ Verifica rol del usuario solicitante
- ✅ Registra eventos de seguridad
- ⚠️ **CORS abierto**: `Access-Control-Allow-Origin: *`
- ⚠️ **No hay rate limiting** para prevenir abuso

#### 1.4.2 Función `ai-chat`
- ✅ Uso apropiado de service_role
- ⚠️ **CORS abierto**: `Access-Control-Allow-Origin: *`
- ⚠️ **No hay límites de tokens** configurable por usuario

#### 1.4.3 Función `receive-ticket-email`
- ✅ Limpieza robusta de HTML de emails
- ✅ Prevención de duplicados
- ✅ Clasificación de tickets con IA
- ⚠️ **CORS abierto**
- ⚠️ **Firma webhook no verificada**: Solo se registra en logs, no se valida activamente

#### 1.4.4 Función `send-push-notification`
- ✅ Verificación de rol con `rolDelToken`
- ✅ Rechaza tokens `anon` y `null`
- ⚠️ **CORS abierto**

#### 1.4.5 Función `admin-change-password`
- ✅ Permite a usuarios cambiar su propia contraseña
- ⚠️ **CORS abierto**
- ⚠️ **No hay verificación de contraseña actual** antes del cambio (solo email)

#### 1.4.6 Función `classification-ticket`
- ⚠️ **NO requiere autenticación** - Cualquier llamada POST es aceptada
- ⚠️ **CORS abierto**
- ⚠️ **Acceso directo a API externa sin verificación de origen**

### 1.5 Row Level Security (RLS) en Base de Datos

**Estado: BUENO en general, con algunas excepciones**

#### Aspectos Positivos:
- ✅ RLS habilitado en casi todas las tablas críticas
- ✅ Políticas de auditoría bien implementadas (`audit_log`, `security_events`)
- ✅ Sistema de roles (`admin`, `owner`, `tecnico`, `read_only`, `auditor`)
- ✅ Funciones helper `SECURITY DEFINER`: `is_admin_user()`, `is_owner_user()`, `is_technician_or_admin()`

#### Problemas Identificados:

**1. Hardcodeo de emails en políticas RLS (CRÍTICO)**
```sql
-- En migración 20250619002222
AND email = 'eavalos@towerpizza.net'
```
- ❌ **Vulnerabilidad CRÍTICA**: El email del administrador está hardcodeado en múltiples políticas RLS
- ❌ Si el email cambia, el admin pierde acceso
- ❌ Si hay un error de tipeo, se crea una brecha de seguridad

**2. Políticas permisivas en Storage**
```sql
-- bucket 'avatars' - público
public boolean default true

-- bucket 'invoices' - público  
public boolean default true

-- bucket 'activity-report-photos' - público
public boolean default true
```
- ⚠️ Los archivos subidos son accesibles públicamente

**3. Política sobre `helpdesk_clients`** (potencialmente sensible)
- ⚠️ No se encontraron políticas RLS específicas para esta tabla en las migraciones revisadas

### 1.6 Gestión de Secretos

**Estado: ALTO RIESGO**

- ❌ **Secretos Edge Functions**: Se usan `Deno.env.get()` correctamente
- ❌ **No hay secret management visible** para:
  - `SUPABASE_ANON_KEY` - Hardcodeado en el cliente
  - Clave de sesión AES - Hardcodeada en frontend
  - `RESEND_API_KEY` - Necesario pero no existe fallback seguro

### 1.7 Token de Recuperación

**Estado: BUENO con advertencias**
- ✅ Códigos de recuperación con expiración (10 minutos)
- ✅ Rate limiting de solicitudes (60 segundos)
- ✅ Uso de `Math.random()` en lugar de `crypto.getRandomValues()` para generar códigos
  - ⚠️ **No criptográficamente seguro**: `Math.random()` es predecible

---

## 2. Hallazgos por Severidad

### CRÍTICOS

| ID | Descripción | Archivo | Impacto |
|----|-------------|---------|---------|
| C-001 | Email de admin hardcodeado en políticas RLS | `20250619002222-*.sql` | Acceso no autorizado si se descubre el email |
| C-002 | Clave AES de sesiones hardcodeada en frontend | `sessionSecurityService.ts:123` | Decodificación de sesiones de usuarios |
| C-003 | Edge Functions sin autenticación | `classify-ticket/index.ts` | Ejecución arbitraria de funciones |

### ALTOS

| ID | Descripción | Archivo | Impacto |
|----|-------------|---------|---------|
| H-001 | CORS abierto en múltiples Edge Functions | Múltiples archivos | Peticiones maliciosas desde cualquier origen |
| H-002 | Storage público para archivos sensibles | Migraciones storage | Acceso no autorizado a archivos |
| H-003 | Token de recuperación con `Math.random()` | `recovery-request/index.ts:26` | Predicción de códigos de recuperación |

### MEDIUMS

| ID | Descripción | Archivo | Impacto |
|----|-------------|---------|---------|
| M-001 | No verificación de contraseña actual al cambiar | `admin-change-password/index.ts` | Cambio de contraseña sin autenticación |
| M-002 | No rate limiting en funciones admin | Múltiples archivos | Posible abuso de recursos |
| M-003 | Webhook Resend sin verificación de firma | `receive-ticket-email/index.ts` | Spoofing de emails |

### BAJOS

| ID | Descripción | Archivo | Impacto |
|----|-------------|---------|---------|
| L-001 | Registro de auditoría sin campos críticos | Múltiples archivos | Falta de trazabilidad completa |

---

## 3. Recomendaciones de Mitigación

### 3.1 Acción Inmediata (Críticas)

1. **Eliminar hardcodeo de emails en RLS**
   - Reemplazar políticas que comparan email directamente
   - Usar roles en lugar de emails específicos
   - Ejemplo: `auth.role() = 'admin'` o usar función helper

2. **Revocar clave AES hardcodeada**
   - Generar clave aleatoria desde el servidor
   - Usar `crypto.getRandomValues()` para generar semilla
   - Considerar usar clave de servidor para derivación

3. **Agregar autenticación a `classify-ticket`**
   - Verificar token JWT antes de procesar
   - Aplicar límites de uso (rate limiting)

### 3.2 Correcciones Altas Prioridad

4. **Configurar CORS específicamente**
   ```typescript
   const ALLOWED_ORIGINS = [
     "https://ejemplo.com",
     "https://*.supabase.co"
   ];
   ```

5. **Cambiar storage de público a privado**
   - Revocar URLs firmadas para descarga
   - Implementar políticas de acceso por usuario

6. **Usar `crypto.getRandomValues()` para códigos**
   ```typescript
   const code = Array.from(crypto.getRandomValues(new Uint8Array(3)), 
     b => (b % 10).toString()).join('');
   ```

### 3.3 Mejoras de Seguridad General

7. **Implementar verificación de webhook Resend**
   - Verificar firma HMAC del webhook
   - Usar `X-Resend-Signature` y `X-Resend-Timestamp`

8. **Añadir rate limiting a funciones de admin**
   - Usar `pg_cron` o middleware para limitar llamadas

9. **Hardcodear `SUPABASE_ANON_KEY` en frontend**
   - Considerado normal para apps Supabase, pero documentar en el repositorio

10. **Añadir headers de seguridad**
    ```
    Content-Security-Policy
    X-Content-Type-Options: nosniff
    X-Frame-Options: DENY
    Strict-Transport-Security: max-age=31536000
    ```

---

## 4. Arquitectura de Seguridad

### 4.1 Control de Acceso

```
Autenticación: Supabase Auth
├── Rol: admin     (acceso total)
├── Rol: owner    (acceso total, gestión de usuarios)
├── Rol: tecnico  (lectura + operaciones de soporte)
├── Rol: audtar   (solo lectura auditoría)
└── Rol: read_only (solo lectura general)
```

### 4.2 Flujo de Autorización

```
1. Frontend → Edge Function
2. Edge Function verifica: rolDelToken(req)
3. Si "service_role" → Autorizado (backend)
4. Si "authenticated" → Verifica getUser() contra Auth
5. Si "anon" → Rechazado (excepto casos explícitos)
```

### 4.3 Criptografía

```
Password Vault:
- DEK: AES-256-GCM (generada con getRandomValues)
- KEK: AES-KW-256 (derivada con PBKDF2 600k iteraciones)
- Cada campo cifrado con IV único de 12 bytes

Sesiones:
- Token cifrado con AES-GCM
- ❌ Seed hardcodeada: "techpulse-secure-session-key"
- ❌ Almacenado en localStorage (no HTTP-only)
```

---

## 5. Archivos Revisados

### Código Frontend
- `src/integrations/supabase/client.ts`
- `src/contexts/AuthContext.tsx`
- `src/services/sessionSecurityService.ts`
- `src/services/passwordVaultService.ts`
- `src/services/vaultCryptoService.ts`
- `src/utils/securityLogger.ts`

### Edge Functions
- `supabase/functions/admin-create-user/index.ts`
- `supabase/functions/admin-change-password/index.ts`
- `supabase/functions/ai-chat/index.ts`
- `supabase/functions/classify-ticket/index.ts`
- `supabase/functions/receive-ticket-email/index.ts`
- `supabase/functions/send-push-notification/index.ts`
- `supabase/functions/recovery-request/index.ts`
- `supabase/functions/_shared/edge-auth.ts`
- `supabase/functions/_shared/jwt-role.ts`

### Migraciones (RLS y Políticas)
- `supabase/migrations/20250610022040-*.sql` (login_history)
- `supabase/migrations/20250619002222-*.sql` (políticas con hardcodeo de emails)
- `supabase/migrations/20250619014539-*.sql` (storage policies)
- `supabase/migrations/20250619022000-*.sql` (storage attachments)
- `supabase/migrations/20250619024143-*.sql` (avatar storage)
- `supabase/migrations/20260720000002_ai_assistant_tables.sql`
- `supabase/migrations/20260817000000_create_activity_reports.sql`
- `supabase/migrations/20261028000000_add_owner_role.sql`
- `supabase/migrations/20260725000000_fix_rpc_functions.sql`

---

## 6. Conclusiones

El sistema ITSM tiene una base sólida en seguridad con:
- ✅ RLS implementado en la mayoría de tablas
- ✅ Sistema de auditoría con `audit_log` e `security_events`
- ✅ Bóveda de contraseñas con cifrado E2E
- ✅ Validación de roles con funciones helper
- ✅ Cifrado AES-GCM en sesiones

**Sin embargo, hay vulnerabilidades críticas que deben ser abordadas inmediatamente:**

1. **Hardcodeo de credenciales sensibles** en políticas RLS y código cliente
2. **CORS permisivo** en múltiples punto de entrada
3. **Falta de autenticación** en funciones de clasificación de tickets
4. **Storage público** para archivos que deberían ser privados

---

## 7. Próximos Pasos Recomendados

1. **Priorizar**: Corregir hardcodeo de emails en RLS (C-001)
2. **Implementar**: Sistema de gestión de claves seguro
3. **Configurar**: CORS con lista blanca explícita
4. **Auditar**: Funciones que expone datos a internet
5. **Documentar**: Proceso de rotación de claves

---

*Informe generado: 5 de noviembre de 2026*
*Auditor: Security Audit Skill*