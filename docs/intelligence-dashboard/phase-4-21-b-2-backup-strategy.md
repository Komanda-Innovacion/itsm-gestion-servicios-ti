# Fase 4.21-B.2 — Estrategia de respaldo mínimo viable para liberación 2.1

**Proyecto:** Komanda ITSM — Intelligence Dashboard

**Rama:** `feature/komanda-intelligence-dashboard`

**Supabase producción:** `rpcivoqkuwwkyfmqprcz` (solo lectura en esta fase)

**Fecha:** 2026-12-30 (UTC)

**Dictamen:** **B. REQUIERE AUTORIZACIÓN** — existe un método viable (respaldo lógico completo cifrado + restauración aislada verificada), pero requiere autorizar una exportación de datos de producción y la creación temporal de un entorno aislado de restauración.

> **No se ejecutó ninguna operación de respaldo, exportación, restauración, migración ni despliegue.** Este documento no autoriza por sí mismo ninguna operación sobre producción. Se reutiliza la evidencia de las fases 4.21-B y 4.21-B.1.

---

## 1. Alternativas evaluadas

| Alternativa | Disponibilidad actual | Veredicto |
|---|---|---|
| Backup administrado (físico) | `supabase backups list` devuelve `backups: []`, `physical_backup_data: {}` | **No disponible** con la configuración actual; no se contrata ni cambia de plan |
| PITR | `pitr_enabled: false` | **No disponible**; no asumir ni habilitar |
| Exportación lógica con Supabase CLI (`supabase db dump`) / `pg_dump` | CLI 3.6.0 instalado y autenticado; existe antecedente funcional del 2026-12-29 (mismo formato `schema.sql`, `data.sql`) | **Recomendada** |
| Herramientas WAL/backup continuo (WAL-G/pgBackRest) | `walg_enabled: true` es estado del servicio administrado; no hay acceso a backups físicos desde CLI y exigiría infraestructura/credenciales adicionales | **No práctica** para esta liberación |
| Respaldo local existente del 2026-12-29 | Verificado íntegro, pero **anterior a Customer Experience Intelligence**; sin tablas CE ni `schema_migrations` | **No válido** como respaldo actual |

No se creó ni modificó infraestructura, plan, proyecto Supabase, contenedor ni servicio local.

---

## 2. Alternativa recomendada

**Respaldo lógico completo del estado actual de producción + verificación de restauración en un entorno aislado desechable.**

- **Respaldo:** exportación lógica consistente de producción mediante `supabase db dump`/`pg_dump` (misma familia de herramienta que generó el respaldo del 2026-12-29), empaquetada y cifrada con la clave existente sin leer ni imprimir su valor, almacenada fuera del repositorio en `/mnt/Storage1` (184 GiB libres; el disco raíz está al 100 % con ~1.6 GiB).
- **Restauración de prueba:** contenedor PostgreSQL/Supabase **nuevo y desechable** creado a partir de una imagen ya presente en el host, con su directorio de datos y temporales en `/mnt/Storage1`, sin publicar puertos, sin red/volúmenes compartidos con servicios existentes y sin credenciales de producción. Se destruye al finalizar la verificación.
- **Por qué es proporcional:** la base es pequeña (respaldo previo cifrado de 302,591 bytes; `schema.sql` + `data.sql` ~2 MB sin comprimir), la migración solo cambia configuración y una función de fallback, IA/cron permanecen apagados y los artefactos de funciones ya están recuperados. Un respaldo lógico íntegro verificado cubre el riesgo real de rollback de datos/configuración de esta liberación sin necesitar PITR ni plan superior.

---

## 3. Operación que requiere autorización

### 3.1 Autorización 1 — Exportación lógica de producción

- **Qué operación:** ejecutar una exportación lógica de solo lectura (snapshot consistente) de `rpcivoqkuwwkyfmqprcz`, cifrarla, calcular SHA-256 y guardarla en almacenamiento restringido.
- **Recurso:** base de datos de producción `rpcivoqkuwwkyfmqprcz` (lectura) y destino local autorizado `/mnt/Storage1/komanda-backups/production/2026-12-30/` (o fecha real de ejecución), permisos `700`/`600`.
- **Información extraída:**
  - esquema de `public` con tablas, funciones, triggers, políticas RLS, grants y extensiones referenciadas;
  - datos de `public` (incluye información operativa y potencialmente datos personales de tickets/contactos/comentarios; se tratará como material sensible cifrado, sin imprimir ni copiar al repositorio);
  - `supabase_migrations.schema_migrations` (versiones aplicadas);
  - roles/privilegios (`--role-only`);
  - metadatos sanitizados: fecha, ref, conteos, lista de migraciones y valores de versionado CE (`1.1/1.0/2.0`), sin secretos ni contenido de tickets.
- **Qué no se hará:** no se modifica producción, no se leen/imprimen contraseñas, tokens ni claves; no se exportan valores de secretos a evidencia legible; no se incluye el archivo en Git.
- **Riesgo:** bajo. `pg_dump` toma un snapshot de lectura y puede generar carga mínima por el tamaño reducido de la base; el riesgo principal es exposición de datos del archivo, mitigado con cifrado, permisos restrictivos, destino fuera del repo y borrado de copias temporales descifradas.
- **Verificación:** `sha256sum -c` del archivo cifrado; descifrado en copia temporal y comprobación de listado/conteos; comparación de conteos contra consultas de solo lectura de producción; registro de tamaño, fecha, ref y hash.
- **Reversión:** no hay cambios en producción que revertir. Si falla, se descarta el archivo fallido y las copias temporales; el respaldo existente del 2026-12-29 no se toca.

### 3.2 Autorización 2 — Restauración de prueba aislada

- **Qué operación:** crear un contenedor temporal desechable, restaurar el respaldo y ejecutar comprobaciones; destruirlo al terminar.
- **Recurso:** nuevo contenedor Docker aislado (imagen PostgreSQL/Supabase ya local; sin reutilizar contenedores, redes ni volúmenes existentes) con datos y logs en `/mnt/Storage1/komanda-restore-test/`, sin puertos publicados y sin credenciales productivas.
- **Información extraída/modificada:** solo la copia descifrada dentro del contenedor temporal; no se modifica producción.
- **Riesgo:** bajo/medio. Consumo temporal de CPU/RAM/disco en `/mnt/Storage1`; riesgo de confusión con producción mitigado con nombre único, sin credenciales de producción y guardas de ref explícitas. No se detienen ni modifican servicios locales existentes.
- **Verificación:** restauración con `ON_ERROR_STOP=1` (documentando cualquier error de objetos gestionados de plataforma y su alcance); comparación de tablas, RLS, políticas, funciones, triggers, extensiones, `schema_migrations`, tablas CE, `knowledge_config` (`1.1/1.0/2.0`) y conteos de análisis/jobs; prueba de lectura de `customer_experience_processing_versions()`; comprobación de que el respaldo permite volver a los valores previos.
- **Reversión:** eliminar contenedor, volumen temporal y copia descifrada; conservar únicamente el archivo cifrado y la evidencia sanitizada. El respaldo original del 2026-12-29 permanece intacto.

---

## 4. Procedimiento concreto (a ejecutar solo tras autorización)

1. **Preparación:** confirmar ventana, operador y revisor; IA de experiencia `false` y sin cron CE (estado ya conocido). Crear directorio restringido en `/mnt/Storage1`; confirmar espacio y que la clave de cifrado existente está disponible sin leerla ni imprimirla.
2. **Exportación:** obtener `schema.sql`, `data.sql` y `roles.sql` mediante `supabase db dump --remote=rpcivoqkuwwkyfmqprcz` (credenciales por el mecanismo seguro existente, nunca en argumentos visibles, historial ni logs). Exportar aparte `supabase_migrations.schema_migrations` y metadatos sanitizados (conteos, lista de extensiones y valores de versionado CE).
3. **Cifrado y sello:** empaquetar (`tar`), cifrar con GPG usando la clave local existente (sin mostrar el valor), generar `.sha256`, aplicar `chmod 600`/`700`, registrar tamaño y fecha. Eliminar cualquier copia temporal descifrada.
4. **Verificación de integridad:** `sha256sum -c` sobre el archivo cifrado; descifrar en directorio temporal restringido y validar que contiene los archivos esperados y que el volcado incluye objetos CE, `schema_migrations` y `knowledge_config`.
5. **Restauración aislada:** iniciar contenedor desechable con datos en `/mnt/Storage1`; crear roles mínimos (`anon`, `authenticated`, `service_role`) y esquemas/extensiones de plataforma necesarios; restaurar esquema, datos y roles con `ON_ERROR_STOP=1`; capturar log sanitizado.
6. **Comprobaciones comparativas:** contrastar contra el estado de producción (solo lectura) tablas, políticas RLS, funciones, triggers, extensiones, `schema_migrations`, tablas CE, 7 análisis históricos, 9 jobs pendientes, 1 dead_letter, `knowledge_config` previo (`1.1/1.0/2.0`) y privilegios de `customer_experience_processing_versions()`. Verificar que se puede revertir la configuración al estado previo.
7. **Limpieza:** detener y eliminar contenedor y copias descifradas; verificar que el respaldo cifrado y su checksum permanecen; documentar resultados y hashes en `docs/intelligence-dashboard/phase-4-21-b-2-backup-evidence.md` (sin datos sensibles).

---

## 5. Evidencia necesaria para considerar el respaldo válido

- Archivo cifrado identificado por ruta, tamaño, fecha UTC, `project_ref=rpcivoqkuwwkyfmqprcz` y SHA-256; checksum verificado.
- Lista de archivos contenidos y confirmación de que incluye: esquema completo de `public` (tablas, funciones, triggers, políticas RLS, grants), datos, roles/privilegios, `supabase_migrations.schema_migrations`, objetos CE y configuración de versionado previa (`1.1/1.0/2.0`).
- Evidencia de restauración aislada: contenedor temporal sin acceso a producción, log sin errores bloqueantes (o errores de plataforma documentados y acotados), comparación de objetos/conteos con producción y prueba de rollback de configuración en la copia.
- Confirmación de limpieza de copias temporales descifradas y de conservación intacta del respaldo previo.
- Registro de operador, revisor, comandos ejecutados sin secretos y fecha/hora.
- Artefactos de Edge Functions ya verificados en Fase 4.21-B.1 (`process-customer-interaction` v6 e `intelligence-copilot` v4) se mantienen como respaldo de código.

---

## 6. Requisitos, riesgos y limitaciones

**Requisitos:**
- Autorización expresa del usuario para la exportación (3.1) y para la restauración de prueba (3.2).
- Destino con espacio y permisos restrictivos (`/mnt/Storage1`); clave de cifrado existente sin exposición.
- Acceso de lectura a producción mediante el mecanismo de credenciales ya configurado, sin imprimir secretos.
- Un operador y un revisor para confirmar destino y evidencia.

**Riesgos principales y mitigación:**
- Exposición de datos personales/secretos en el volcado: cifrado inmediato, permisos `600`/`700`, fuera del repositorio, sin impresión de contenido, borrado de copias descifradas.
- Confusión de destino en restauración: nombre de contenedor único, sin credenciales de producción, sin puertos publicados, limpieza obligatoria.
- Presión de disco en raíz: datos y temporales en `/mnt/Storage1` (184 GiB libres), no en `/`.
- Cambios ocurridos después del respaldo: tomarlo inmediatamente antes de la liberación y no ejecutar cambios entre respaldo y despliegue.

**Limitaciones:**
- Es un respaldo lógico puntual, no PITR ni backup físico administrado; no sustituye una estrategia de continuidad a largo plazo.
- La restauración en un PostgreSQL/Supabase aislado puede requerir esquemas/roles/extensiones de plataforma; los objetos gestionados por Supabase (Auth, Storage, Vault) pueden validarse de forma parcial fuera de la plataforma. Para el alcance de esta liberación (configuración `public`, función de fallback, RLS y artefactos de funciones ya recuperados) la validación del esquema `public` y datos es suficiente y proporcional.
- Persiste la limitación documentada de que `ezbr_sha256` del bundle remoto no es un hash del código fuente; no afecta al respaldo de base de datos.

---

## 7. Tiempo y esfuerzo estimados

| Actividad | Tiempo estimado |
|---|---:|
| Preparación, confirmación de destino y autorización | 10 min |
| Exportación lógica y metadatos | 5–10 min |
| Cifrado, checksum y verificación de integridad | 5 min |
| Restauración aislada y comprobaciones comparativas | 20–40 min |
| Limpieza y registro de evidencia | 10 min |
| **Total** | **~50–75 min** (1 operador + 1 revisor) |

Esfuerzo bajo; sin costo de infraestructura ni cambio de plan.

---

## 8. Condiciones para continuar con la Fase 4.21-C

1. Autorización expresa de las operaciones 3.1 y 3.2.
2. Respaldo lógico actual ejecutado, cifrado, con checksum verificado y almacenado en destino restringido.
3. Restauración aislada exitosa con comparación de objetos/conteos y prueba de reversión de configuración; evidencia documentada.
4. Confirmación de que IA de experiencia sigue `false`, sin cron CE, sin jobs en `processing` y sin cambios en los 7 análisis históricos ni en las funciones desplegadas (v6/v4 ACTIVE, `verify_jwt=true`).
5. Artefactos de rollback de Edge Functions permanecen íntegros y verificados.
6. Autorización separada y explícita para ejecutar la migración `20261230120000_update_customer_experience_processing_versions.sql` y el despliegue individual de las funciones durante la ventana controlada.

Hasta cumplir estas condiciones, la Fase 4.21-C **no está autorizada**.

---

## 9. Confirmación de integridad de esta fase

- Solo se realizaron consultas y verificaciones locales de solo lectura y la consulta de metadata de backups ya conocida; no se invocó ninguna exportación ni restauración.
- No se modificó producción, ni `knowledge_config`, ni Edge Functions, ni Vercel.
- No se ejecutaron migraciones, despliegues, activación de IA/cron ni procesamiento de jobs.
- No se modificaron servicios locales existentes ni se creó infraestructura de pago.
- No se leyeron ni imprimieron secretos, claves ni tokens; no se eliminó ni sobrescribió ningún respaldo.
- No se realizaron operaciones Git de stage, commit, push ni merge.
- No se inició la Fase 4.21-C.
