# Fórmulas de indicadores — Analítica de Endpoints

Población base de todos los KPI: filas de `endpoints` con `agent_status = 'active'`
(agentes instalados y autorizados). Se excluyen `disabled`, `revoked` y
`pending_review`: un agente no autorizado nunca cuenta como endpoint válido.

| KPI                    | Fórmula                                           | Inclusión / exclusión                                                                   |
| ---------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Total registrados      | `COUNT(activos)`                                  | Solo `agent_status='active'`                                                            |
| Reportan (en línea)    | `comm_status='ok'`                                | Reporte dentro de `comm_stale_hours` (def. 24h)                                         |
| Sin comunicación       | `stale + offline + never_seen`                    | Incluye `nunca_reportado` como categoría propia                                         |
| Cobertura del agente   | `agentes_activos / activos_en_inventario(assets)` | `assets` por `business_unit_id`; `null` si no hay inventario                            |
| Updates pendientes     | `pending_updates_count > 0`                       | Servidor agrega por `install_state='pending'`                                           |
| Seguridad prioritarias | `critical_updates_count > 0`                      | Clasificación de la fuente (WU `MsrcSeverity`/categoría), nunca inferida por antigüedad |
| Alertas abiertas       | `COUNT(endpoint_alerts WHERE status='open')`      | Correlación por `correlation_key`, dedup con tickets                                    |
| Poco espacio           | `min_free_pct < disk_crit_pct` (def. 10%)         | Umbral configurable; `null` → desconocido, no cuenta                                    |
| Errores instalación    | `failed_updates_count > 0`                        | `install_state='failed'` o intentos `failed`                                            |
| Reinicio pendiente     | `reboot_pending = true`                           | Señal CBS/WU del agente                                                                 |
| Cumplimiento           | `en_línea_sin_pendientes / agentes_activos`       | Equipos sin reporte reciente **no** cuentan como cumplidos; van a `sin_datos`           |

Variación vs periodo anterior: puntos porcentuales contra el corte previo comparable;
`null` ("sin periodo previo") cuando no hay historial, nunca 0 inventado.

Riesgo (0-100, explicable): suma de pesos de factores activos
(`endpoint_risk_weights`, solo admin). Sin reporte → nivel `sin_datos`
(falta de información, no riesgo cero). Niveles: alto ≥50, medio 25-49, bajo <25.

Antigüedad de pendientes: `published_at` si existe, si no `detected_at`
(columna `fuente_fecha` en `v_endpoint_updates_age`). Soporte SO: solo versiones
confirmadas (Win10 = fin de soporte general; ESU requiere validación por equipo).
Antigüedad del equipo: solo fecha de adquisición de `assets` vía `asset_id`;
sin vínculo → desconocida (la fecha del agente no es sustituto).

Proyección de disco: regresión lineal con ≥5 mediciones en ≥48h y R²≥0.5;
en otro caso se declara "sin proyección". Tickets: solo relaciones verificadas
(`[endpoint:id]` en descripción o `endpoint_alerts.ticket_id`).
