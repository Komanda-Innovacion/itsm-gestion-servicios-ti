# Requisitos previos para el proyecto Supabase de staging

**Estado:** lista de requisitos preparada; **ninguna comprobación remota
ejecutada**, **ningún proyecto staging confirmado** y **staging no desplegado**.
**Fecha:** 2026-12-29 (actualizado 2026-12-30 en Fase 3.0.1)
**Rama:** `feature/komanda-intelligence-dashboard`
**Commit de consolidación vigente:** `d90f011cce382a563be679e0263f504368a2ea54` (`d90f011`), que incorpora los cambios de Fases 2.4–2.8 aprobados en Fase 2.9 (su HEAD base histórico fue `304dff12c8bdd43615f53929976678d714fbf5a9`, sin las correcciones posteriores; no usar ese commit base para staging). Los informes de Fase 3.0/3.0.1 y la documentación de staging son adiciones locales posteriores y no forman parte de `d90f011`.
**Referencia de producción (prohibida para staging):** `rpcivoqkuwwkyfmqprcz`

**Documentos de apoyo Fase 3.0 / 3.0.1:** `staging-discovery-phase-3-0.md` (hallazgos H-30-01..18), `staging-remediation-phase-3-0-1.md`, `staging-infrastructure-matrix.md`, `staging-backup-restore-plan.md` y `staging-environment-variables.md`. **Ningún requisito remoto está ejecutado ni validado; backup y restauración de staging siguen sin confirmar.**

> Esta lista es una puerta de entrada. Mientras algún requisito obligatorio
> esté pendiente no se debe aplicar la migración, desplegar Edge Functions ni
> crear secretos en staging. No se usan credenciales de producción como
> sustituto ni se consultan proyectos remotos sin autorización explícita.

## 1. Identidad e independencia del proyecto

| # | Requisito | Criterio de aceptación | Estado |
| --- | --- | --- | --- |
| 1.1 | Project-ref de staging confirmado | `<STAGING_PROJECT_REF>` documentado, distinto de `rpcivoqkuwwkyfmqprcz` y validado dos veces antes de cualquier comando | **PENDIENTE** |
| 1.2 | URL exclusiva de staging | URL base `https://<STAGING_PROJECT_REF>.supabase.co` registrada; `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` del entorno staging apuntan solo a esa URL | **PENDIENTE** |
| 1.3 | Organización/proyecto separado | Proyecto Supabase propio de staging (no una tabla, esquema ni rama lógica dentro de producción); idealmente proyecto/organización de staging con acceso restringido | **PENDIENTE** |
| 1.4 | Sin recursos compartidos con producción | Sin base de datos, Auth, Storage, Vault, Realtime, Edge Functions, dominios ni claves compartidas con `rpcivoqkuwwkyfmqprcz` | **PENDIENTE** |
| 1.5 | Registro de entorno | Documento o gestor de configuración con project-ref, URL, región, responsable y fecha de vigencia; sin secretos en el repositorio | **PENDIENTE** |
| 1.6 | Guardas anti-producción | Variables y comandos del runbook usan `--project-ref "$STAGING_PROJECT_REF"` explícito; los scripts abortan si el ref es `rpcivoqkuwwkyfmqprcz` o está vacío. No se confía en `supabase/.temp/linked-project.json` | **PENDIENTE** |

## 2. Credenciales dedicadas

Todas las credenciales deben ser exclusivas de staging, emitirse con el mínimo
privilegio posible y almacenarse fuera del repositorio (gestor de secretos o
variables protegidas de CI). No se imprimen en logs, chat, capturas ni commits.

| # | Credencial | Uso previsto | Requisito de seguridad | Estado |
| --- | --- | --- | --- | --- |
| 2.1 | Token de acceso de Supabase para staging | CLI `migration`, `functions`, `secrets` | Token dedicado de staging, rotativo, no reutilizado de producción; alcance mínimo posible | **PENDIENTE** |
| 2.2 | Contraseña de base de datos de staging | Respaldos y consultas de verificación | Contraseña propia de staging; nunca en URL versionada ni en historial de shell | **PENDIENTE** |
| 2.3 | `anon`/publishable key de staging | Frontend staging y pruebas de rol anónimo | Solo para el proyecto staging; no sirve para producción | **PENDIENTE** |
| 2.4 | `service_role` de staging | Pruebas backend, Vault de cron y Edge Functions | Secreto de staging; no se expone en frontend, respuestas, logs ni capturas | **PENDIENTE** |
| 2.5 | Claves de proveedor IA de pruebas | Edge Functions/procesador en staging | Cuenta/proyecto de pruebas separado con límite de gasto y cuota; no claves de producción; rotables y revocables | **PENDIENTE** |
| 2.6 | Credenciales de usuarios de prueba | Matriz de roles JWT/RLS | Usuarios Auth sintéticos con correos de staging; contraseñas en gestor de secretos; no personas reales | **PENDIENTE** |
| 2.7 | Secretos de correo/notificaciones (si aplica) | Regresión de correo/tickets | Destinatarios y proveedor de pruebas o sink; nunca envío real a clientes ni credenciales de producción | **PENDIENTE** |
| 2.8 | Confirmación de no uso de producción | Evidencia operativa | Comprobar que el entorno de ejecución no contiene `SUPABASE_ACCESS_TOKEN`, `SERVICE_ROLE_KEY` ni claves de producción | **PENDIENTE** |

## 3. Aislamiento funcional y de datos

| # | Requisito | Criterio de aceptación | Estado |
| --- | --- | --- | --- |
| 3.1 | Datos sintéticos o anonimizados | Fixtures creados para staging; prohibido copiar clientes, contactos, correos, teléfonos o contenidos reales de producción sin proceso de anonimización aprobado | **PENDIENTE** |
| 3.2 | Auth aislado | Usuarios de prueba solo en staging; sin enlaces de recuperación ni correos reales a dominios de clientes; usar dominios de prueba o buzones controlados | **PENDIENTE** |
| 3.3 | Correo saliente controlado | Envíos limitados a un sink o buzón de pruebas; verificar remitentes y webhooks de staging, sin apuntar a producción | **PENDIENTE** |
| 3.4 | IMAP deshabilitado | El proyecto staging no configura credenciales IMAP de producción ni ejecuta `poll-imap-tickets`; la rama IMAP no se toca | **PENDIENTE** |
| 3.5 | Integraciones externas aisladas | Sin webhooks, Slack, Telegram, Resend, GoTo u otras integraciones apuntando a cuentas productivas | **PENDIENTE** |
| 3.6 | Almacenamiento y URLs | Buckets, dominios, redirects de Auth y URLs de Edge Functions exclusivos de staging | **PENDIENTE** |
| 3.7 | Frontend de staging | Build con variables staging, servido en URL de staging/preview; no se publica en el dominio de producción ni se modifica el entorno Vercel productivo sin autorización | **PENDIENTE** |
| 3.8 | Límite de daño | Presupuesto/cuota de staging definido; proveedor IA con tope de gasto; notificaciones limitadas a pruebas | **PENDIENTE** |

## 4. Respaldo verificable y restauración

| # | Requisito | Criterio de aceptación | Estado |
| --- | --- | --- | --- |
| 4.1 | Respaldo previo a cualquier cambio | Snapshot o `pg_dump` lógico de staging tomado inmediatamente antes de la migración, con fecha, tamaño y checksum | **PENDIENTE** |
| 4.2 | Almacenamiento seguro del respaldo | Fuera del repositorio y con acceso restringido; si contiene datos de prueba, tratarlos como datos del proyecto staging | **PENDIENTE** |
| 4.3 | Prueba de restauración | Restaurar el respaldo en una instancia desechable (contenedor PostgreSQL/Supabase local o proyecto staging temporal) y verificar que arranca sin errores | **PENDIENTE** |
| 4.4 | Verificación de integridad | Tras restaurar: esquema, `supabase_migrations.schema_migrations`, tablas base, funciones RLS, triggers y conteos de referencia coinciden con el origen | **PENDIENTE** |
| 4.5 | Evidencia de restauración | Registro firmado o en documento operativo con hora, comando ejecutado (sin secretos), resultado y diferencias encontradas | **PENDIENTE** |
| 4.6 | Procedimiento de reversión probado | Runbook con restauración completa y/o reversión funcional (desactivar IA/cron, retirar funciones) revisado antes de ejecutar | **PENDIENTE** |
| 4.7 | Retención del respaldo | Conservar el respaldo hasta que el responsable apruebe el cierre de staging y la limpieza posterior | **PENDIENTE** |

**Nota:** si el plan de Supabase de staging no ofrece respaldo automático o
PITR, el respaldo lógico manual y su prueba de restauración son obligatorios
antes de continuar.

## 5. Proveedores IA de pruebas

| # | Requisito | Criterio de aceptación | Estado |
| --- | --- | --- | --- |
| 5.1 | Proveedor/cuenta de pruebas | Clave de OpenAI, Anthropic u OpenRouter de un proyecto de pruebas dedicado, o proveedor simulado equivalente si se autoriza | **PENDIENTE** |
| 5.2 | Límite de gasto y cuota | Tope de gasto, cuota y alertas configurados en la cuenta de pruebas; modelo económico permitido | **PENDIENTE** |
| 5.3 | Tratamiento de datos | Revisar términos del proveedor de pruebas: retención, entrenamiento, región y DPA; documentar si no hay retención cero | **PENDIENTE** |
| 5.4 | Configuración aislada | Claves de staging en Edge Function secrets o en `knowledge_config` de staging (`ia_api_key_*`), nunca en git ni en valores de producción | **PENDIENTE** |
| 5.5 | Respaldo y fallo controlado | Proveedor/modelo de respaldo configurado o simulable; forma de provocar error, timeout, cuota agotada y respuesta inválida sin afectar producción | **PENDIENTE** |
| 5.6 | Captura de payload de prueba | Mecanismo para verificar el cuerpo exacto enviado al proveedor (proveedor simulado o logs controlados del mock) sin guardar PII real | **PENDIENTE** |

## 6. Extensiones e infraestructura de Supabase

| # | Requisito | Criterio de aceptación | Estado |
| --- | --- | --- | --- |
| 6.1 | `pg_cron` disponible | Extensión habilitada/verificada en staging; consulta de solo lectura a `pg_extension` y `cron.job` | **PENDIENTE** |
| 6.2 | `pg_net` disponible | Extensión habilitada/verificada; salida HTTP desde el job permitida hacia la URL de staging | **PENDIENTE** |
| 6.3 | Vault operativo | Esquema `vault` disponible y capacidad de crear secretos de staging mediante autorización; nombres `resumen_itsm_base_url` e `intelligence_cron_service_key` apuntando a staging | **PENDIENTE** |
| 6.4 | Versión de PostgreSQL y esquema base | Versión y migraciones base compatibles con el repositorio; estado inicial registrado antes de aplicar la migración de inteligencia | **PENDIENTE** |
| 6.5 | RLS y roles base | Helpers existentes (`profiles`, `portal_is_support_staff()`, `is_admin()`, etc.) presentes y funcionales en staging | **PENDIENTE** |
| 6.6 | Plan B si faltan extensiones | Si `pg_cron` o `pg_net` no están disponibles, se documenta el bloqueo y no se declara validado el cron; solo se permite invocación manual autorizada del procesador para pruebas acotadas | **PENDIENTE** |

## 7. Identidades y datos de prueba mínimos

| Elemento | Detalle mínimo | Estado |
| --- | --- | --- |
| Usuarios por rol | `admin`, `owner`, `tecnico`, `auditor`, `read_only` interno, `read_only` con correo coincidente con cliente del ticket (portal), cliente portal adicional y `anon` | **PENDIENTE** |
| Perfiles | Filas en `profiles` con el rol correcto y relación coherente con Auth | **PENDIENTE** |
| Ticket de prueba | Cliente con `email` de staging, ticket con `sender_email`, categoría, agente asignado y estado controlado | **PENDIENTE** |
| Contenido sintético | Mensajes de cliente/agente con sentimiento positivo/negativo, queja, cierre, respuesta de agente; comentarios internos, de sistema y de auditor; canales email/portal/comentario | **PENDIENTE** |
| Casos de privacidad | Nombres, direcciones, correos, teléfonos, RFC/CURP, tokens, HTML, texto ambiguo y datos de terceros, todos ficticios | **PENDIENTE** |
| Casos de cola | URL de fallo, cuota, respuesta inválida, timeout, reintento, dead-letter e idempotencia por hash | **PENDIENTE** |
| Limpieza | Procedimiento para borrar datos/usuarios de prueba al terminar o restaurar el respaldo | **PENDIENTE** |

## 8. Observabilidad y evidencia

| # | Requisito | Criterio de aceptación | Estado |
| --- | --- | --- | --- |
| 8.1 | Logs sin contenido sensible | Revisar logs de Edge Functions, Postgres y proveedor de pruebas; no deben contener cuerpos, correos, tokens ni texto original | **PENDIENTE** |
| 8.2 | Evidencia de pruebas | Matriz de resultados con rol, endpoint/consulta, estado esperado, estado obtenido, código HTTP y evidencia sanitizada | **PENDIENTE** |
| 8.3 | Capturas y reportes | Sin tokens, JWT, claves ni PII; guardar fuera de git si incluyen datos de prueba sensibles | **PENDIENTE** |
| 8.4 | Alertas operativas | Forma de detectar fallos de cron, dead-letter, errores de proveedor y fallos de privacidad antes de cerrar staging | **PENDIENTE** |

## 9. Criterios de entrada y autorización

Para pasar del estado "preparado" al estado "ejecutable" deben cumplirse todos
los puntos obligatorios anteriores y además:

1. Project-ref de staging confirmado por el responsable y verificado como
   distinto de `rpcivoqkuwwkyfmqprcz`.
2. Credenciales dedicadas de staging disponibles en el gestor acordado, sin
   credenciales de producción en el entorno.
3. Respaldo de staging tomado y restauración verificada.
4. `pg_cron` y `pg_net` verificados (o bloqueo documentado y aceptado).
5. Proveedor IA de pruebas con límites configurados.
6. Autorización explícita del usuario para ejecutar el runbook de staging.
7. Confirmación de que no se tocará la rama IMAP, no se hará merge/PR y no se
   ejecutará nada contra producción.

**Resultado actual:** todos los requisitos remotos permanecen **PENDIENTES**.
No se ha consultado la API de Supabase, no se han usado credenciales de
producción y no se ha ejecutado ningún comando de despliegue. El paquete de
código está consolidado en el commit `d90f011` (Fase 2.9), pero el entorno
staging no existe/está confirmado, no se ha desplegado nada y el backup de
staging es **NO CONFIRMADO** con restauración **NO PROBADA**.
