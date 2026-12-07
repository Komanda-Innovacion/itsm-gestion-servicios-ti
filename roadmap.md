# ITSM - IT System Manager - Roadmap de Mejoras

## Prioridades de Desarrollo

### Fase 1: Performance y Optimización 🔴

#### 1.1 Optimización de Bundles

- [x] Implementar code splitting para rutas no críticas (lazy loading en App.tsx)
- [x] Eliminar imports no utilizados de librerías (tree shaking) - Ya optimizado
- [x] Implementar lazy loading para componentes pesados (React.lazy + Suspense)
- [x] Optimizar imports de Radix UI (vendor chunks separados)
- [x] Configurar tree shaking para vendor chunks (vite.config.ts)

#### 1.2 React Best Practices

- [x] Refactorizar useEffect con patrones correctos - Revisado, código correcto
- [x] Implementar useMemo/useCallback donde aplique - Código ya optimizado
- [x] Eliminar re-renders innecesarios en componentes - React.FC pattern usado
- [x] Aplicar patrón de компонентов Server-Side donde sea posible - No aplica SPA

#### 1.3 Core Web Vitals

**LCP (Largest Contentful Paint) < 2.5s**

- [x] Preload de imagen hero del dashboard - No hay hero image, dashboards con datos
- [x] Critical CSS inlined - Vite optimiza automáticamente
- [x] Defer de JavaScript no crítico (lazy loading routes)
- [x] Optimizar fuentes (preconnect + preload en index.html)

**INP (Interaction to Next Paint) < 200ms**

- [x]分解重型任务 (chunking de tareas pesadas) - Ya implementado con lazy loading
- [x] Optimizar event handlers - Código ya optimizado
- [x] Defer de third-party scripts (cdn.gpteng.co - async attribute)

**CLS (Cumulative Layout Shift) < 0.1**

- [x] Agregar width/height a todas las imágenes (aspect-ratio CSS fallback)
- [x] Reservar espacio para embeds y iframes - No hay iframes en la app
- [x] font-display: optional o matched metrics
- [x] Evitar animaciones que afecten layout (transform-only + reduced-motion)

**Monitoring**

- [x] Agregar Web Vitals monitoring hook para diagnóstico

---

### Pasos por hacer (Siguiente)

- 11.1 Dependencias Vulnerables
- [x] Actualizar react-router-dom a última versión (arregla XSS via Open Redirects)
- [x] Actualizar dompurify a última versión (arregla XSS)
- [ ] Actualizar esbuild a última versión
- [ ] Actualizar brace-expansion a última versión
- [ ] Ejecutar `npm audit fix` para dependencias menores

- 11.2 Content Security Policy
- [x] CSP configurado en index.html
- [ ] Evaluar nonce para scripts inline (avanzado)
- [ ] Agregar CSP report-uri para reportes de violaciones

- 11.3 Security Headers (Vercel)
- [x] Crear vercel.json con headers adicionales:
- [x] X-Frame-Options: DENY
- [x] Referrer-Policy: strict-origin-when-cross-origin
- [x] Permissions-Policy: geolocation=(), microphone=(), camera=()
- [x] Configurar HSTS (requiere dominio configurado)

- 11.4 Validación
- [ ] Ejecutar `npm audit` después de actualizaciones
- [ ] Verificar que build funcione correctamente
- [ ] Probar funcionalidad de la app

- 12.2 Configuración VAPID (Crítico)
- [x] Generar par de claves VAPID
- [x] Registrar VAPID_PUBLIC_KEY en Supabase secrets
- [x] Registrar VAPID_PRIVATE_KEY en Supabase secrets
- [x] Registrar VAPID_EMAIL en Supabase secrets

- 12.3 Mejoras al Manifest PWA
- [x] Agregar más sizes de iconos (48, 72, 96, 128, 152, 192, 384px)
- [x] Agregar categories para notificaciones
- [x] Agregar shortcut items

- 12.4 Notificaciones Automáticas
- [x] Configurar trigger al crear ticket
- [x] Configurar trigger al asignar ticket
- [x] Configurar trigger al cambiar status de ticket
- [ ] Probar notificaciones en Chrome DevTools

- 12.5 Testing
- [ ] Probar Service Worker activo
- [ ] Probar en dispositivo móvil Android
- [ ] Probar en iOS Safari (16.4+)

- 12.6 Mejoras Opcionales (Post-Launch)
- [ ] Offline support - Cachear recursos con workbox
- [ ] Install prompt - Banner para instalar PWA
- [ ] Background sync - Sincronizar datos offline

### Fase 2: Accesibilidad 🟠

#### 2.1 WCAG 2.1 Level A/AA

- [x] Agregar labels a todos los inputs del sistema
- [x] Asegurar contraste de color mínimo 4.5:1
- [x] Implementar skip links
- [x] Agregar roles ARIA donde sea necesario
- [x] Asegurar navegabilidad por teclado
- [ ] Agregar alt text a todas las imágenes

#### 2.2 Formularios y Errores

- [x] Mensajes de error descriptivos y asociados a campos
- [x] Estados de focus visibles
- [x] Validación en tiempo real con feedback claro

#### 2.3 Componentes

- [x] Verificar accesibilidad de modales y dialogs
- [x] Revisar dropdowns y selects
- [ ] Testing con screen readers

---

### Fase 3: Seguridad 🟡

#### 3.1 Headers y CSP

- [x] Configurar Content-Security-Policy (en index.html)
- [x] Agregar security headers (X-Frame-Options, X-Content-Type-Options)
- [ ] Configurar HSTS (requiere配置 en Vercel)
- [x] Revisar mixed content (HTTP vs HTTPS)

#### 3.2 Validación de Inputs

- [x] Sanitizar entradas en formularios (XSS prevention) - DOMPurify usado
- [ ] Validar datos con Zod en cliente y servidor
- [x] Implementar rate limiting en cliente (useRateLimit hook)
- [ ] Revocar tokens de sesión inactive (configurar en Supabase)

#### 3.3 RLS y Permisos

- [ ] Audit de políticas RLS (configurar en Supabase)
- [ ] Verificar que usuarios solo vean datos permitidos
- [ ] Logs de seguridad para acciones sensibles

---

### Fase 4: UI/UX Design System 🟢

#### 4.1 Design System

- [x] Consolidar tokens de diseño (colors, spacing, typography) - CSS variables + Tailwind
- [x] Documentar componentes y variantes - docs/COMPONENTS.md
- [ ] Crear storybook o docs de componentes
- [x] Estandarizar iconografía (Lucide)

#### 4.2 Mejoras Visuales

- [x] Implementar skeleton states - 224+ implementaciones en la app
- [x] Agregar loading states a botones y formularios
- [x] Mostrar indicador de envío en newsletters y tickets (feedback visual)
- [x] Animaciones smooth (150-300ms)
- [x] Respetar prefers-reduced-motion

#### 4.3 Responsive y Mobile

- [ ] Testing en dispositivos reales
- [x] Touch targets mínimos 44x44px
- [x] No horizontal scroll
- [x] Optimizar viewport para mobile

---

### Fase 5: SEO y Discoverability 🔵

#### 5.1 Meta Tags y Estructura

- [ ] Agregar meta titles únicos por página
- [ ] Agregar meta descriptions
- [ ] Implementar canonical URLs

#### 5.2 Técnico

- [ ] Generar y submitting sitemap.xml
- [ ] Configurar robots.txt
- [ ] Open Graph tags para compartir
- [ ] Structured data (JSON-LD) donde aplique

---

## Métricas de Éxito

| Métrica                   | Actual | Objetivo |
| ------------------------- | ------ | -------- |
| LCP                       | -      | < 2.5s   |
| INP                       | -      | < 200ms  |
| CLS                       | -      | < 0.1    |
| Lighthouse Performance    | -      | > 90     |
| Lighthouse Accessibility  | -      | > 90     |
| Lighthouse Best Practices | -      | > 90     |

---

### Fase 6: Asignación de Tickets 👤

Sistema de asignación de tickets a usuarios específicos.

#### 6.1 Modelo de Datos

- [x] Columna `assigned_to` ya existe en tabla tickets

#### 6.2 Interfaz de Usuario

- [x] Mostrar columna "Asignado" en lista de tickets
- [x] Selector de usuario en lista de tickets (solo admins)
- [x] Cambiar asignación desde la lista de tickets
- [ ] Filtrar tickets por usuario asignado
- [ ] Agregar selector de usuario en vista de detalle de ticket

#### 6.3 Notificaciones

- [ ] Notificar al usuario asignado cuando se le asigna un ticket

#### 6.4 Filtrar Tickets por Unidad de Negocio

- [ ] Agregar filtro de unidad de negocio en TicketsFilters
- [ ] Obtener unidades de negocio desde BD
- [ ] Filtrar tickets por business_unit del cliente asociado
- [ ] Persistir filtro en URL o localStorage

---

### Fase 7: AI + UX Improvements 🧠

#### 6.1 Clasificación de Tickets con IA (关键词自动分类)

- [x] Crear servicio de clasificación con IA (OpenRouter API)
- [x] Crear hook useTicketClassification
- [x] Obtener categorías y keywords desde BD (tabla ticket_categories)
- [x] Enviar descripción del ticket a API de IA con keywords como contexto
- [x] IA analiza y devuelve categoría sugerida con confianza
- [x] Aplicar a tickets recibidos por email (Edge Function receive-ticket-email)
- [x] Aplicar a tickets creados manualmente (formulario de creación)
- [x] Mostrar categoría sugerida con badge visual
- [x] Permitir al usuario confirmar o cambiar la categoría
- [x] Registrar resultado para métricas de precisión (requiere feedback del usuario)

#### 6.4 Aprendizaje por Correcciones Manuales

- [x] Crear tabla ticket_category_corrections para tracking
- [x] Crear hook useTicketCorrection para registrar correcciones
- [x] Modificar UI de tickets para registrar corrección al cambiar categoría
- [x] Crear dashboard de métricas de precisión por categoría
- [x] Crear función SQL para calcular precisión
- [x] Agregar sugerencias de keywords basadas en correcciones

#### 6.2 Debounce en Botones de Envío

- [x] Crear hook reutilizable useDebounceSubmit
- [x] Aplicar debounce a todos los botones de guardado (forms)
- [x] Aplicar debounce a botones de envío de tickets
- [x] Aplicar debounce a botones de purchase/asset forms
- [x] Mostrar estado de loading durante operación
- [x] Prevenir double-submit accidental

#### 6.3 Analytics y Monitoring

- [x] Integrar Vercel Analytics para tracking de visitantes
- [ ] Configurar Custom Events para acciones importantes (envío de tickets, newsletters)
- [ ] Configurar Analytics en Vercel Dashboard
- [ ] Revisar Web Vitals desde Vercel Analytics

---

### Fase 8: Control de Facturas 🧾

Sistema de trazabilidad de facturas desde TI hacia Administración.

#### 7.1 Modelo de Base de Datos

- [x] Crear tabla `facturas` (id, folio, proveedor, numero_factura, fecha_factura, tipo_compra, monto, archivo_pdf, archivo_xml, usuario_registro, fecha_registro, estado_actual)
- [x] Crear tabla `factura_estados` (id, nombre, descripcion, es_inicial, es_final)
- [x] Crear tabla `factura_historial` (id, factura_id, estado_anterior_id, estado_nuevo_id, usuario_id, timestamp, comentario)
- [x] Crear tabla `factura_entregas` (id, factura_id, usuario_entrega_id, usuario_recibe_id, fecha_entrega, tipo_entrega, observaciones)
- [x] Crear índices y relaciones

#### 7.2 API REST

- [x] POST /facturas - Registrar factura (facturaService.ts)
- [x] GET /facturas - Listar facturas
- [x] GET /facturas/{id} - Ver detalle
- [x] POST /facturas/{id}/validar - Validar factura (TI)
- [x] POST /facturas/{id}/entregar - Entregar a Administración
- [x] POST /facturas/{id}/confirmar - Confirmar recepción (Administración)
- [x] GET /facturas/{id}/historial - Obtener timeline

#### 7.2.1 Editar y Eliminar Facturas

- [x] Botón "Editar" visible solo para facturas en estado "Registrada TI"
- [x] Botón "Eliminar" visible solo para facturas en estado "Registrada TI"
- [x] Confirmación antes de eliminar
- [x] Registrar eliminación en historial

#### 7.3 Lógica de Estados

- [x] Implementar máquina de estados: Registrada → Validada → Pendiente Entrega → Entregada → Confirmada
- [x] Validar transiciones permitidas
- [x] Registrar historial automático

#### 7.4 Interfaz de Usuario

- [x] Vista de lista de facturas con filtros por estado
- [x] Detalle de factura con timeline de eventos
- [x] Botón "Validar factura" (solo TI)
- [x] Botón "Entregar a Administración" (solo TI)
- [x] Botón "Reenviar Notificación" para facturas entregadas
- [x] Botón "Eliminar" visible solo para facturas en estado "Registrada TI"
- [x] Mostrar "Fecha de Registro" en detalle de factura
- [x] Fecha actual como默认值 en formulario de creación

#### 7.5 Notificaciones por Email

- [x] Edge Function send-factura-notification configurada
- [x] Emisor: "Sistemas Grupo Horizonte <soporte@grupohorizonte.mx>"
- [x] Formato de email con ": " después de cada etiqueta
- [x] Botón de confirmación en el email
- [x] Página pública de confirmación sin login (/facturas/confirmar)
- [x] Mensaje de agradecimiento en página de confirmación
- [x] Botón "Cerrar" en página de confirmación
- [x] Edge Function confirm-factura-reception para procesar confirmación
- [x] Cambio automático de estado a "Confirmada" al confirmar

#### 7.6 Lectura Automática de CFDI (México)

- [x] Implementar parser de XML CFDI 4.0 para extraer datos de factura
- [x] Extraer: UUID, RFC emisor/receptor, subtotal, IVA, total, fecha, número de factura
- [x] Integrar con formulario de registro de facturas
- [x] Implementar extracción de PDF CFDI:
  - [x] Agregar librería pdf.js para leer PDFs en navegador
  - [x] Extraer XML embebido del PDF (cadena Base64 en nodo XML)
  - [x] Parsear XML extraído con parser existente
  - [x] Validar estructura del CFDI嵌入PDF
- [x] Validar estructura del CFDI antes de importar
- [x] Implementar drag and drop para subir archivos XML/PDF

#### 7.7 Mejoras de Login

- [x] Agregar toggle para mostrar/ocultar contraseña en login
- [ ] Implementar toggle en todos los formularios de contraseña

### Fase 9: Integración Compras ↔ Facturas 🔗

Sistema de vinculación entre compras y facturas para evitar duplicidad.

#### 9.1 Modelo de Datos

- [x] FK purchase_id ya existe en tabla facturas
- [x] Agregar índice para búsqueda por numero_factura en purchases

#### 9.2 Auto-vinculación

- [x] Buscar purchase existente por numero_factura al crear factura
- [x] Mostrar sugerencia de vincular si encuentra compra

#### 9.3 Interfaz de Usuario

- [x] Agregar campo purchase_id al formulario de factura
- [x] Mostrar compra vinculada en lista de facturas
- [x] Crear página de detalle de factura (para ver compra relacionada)
- [x] Crear página de detalle de compra (para ver factura)
- [x] (Opcional) Botón "Crear Factura" en PurchaseForm

#### 9.4 Notificaciones de Factura por Email

- [x] Crear tabla factura_email_destinatarios para almacenar destinatarios
- [x] Crear Edge Function send-factura-notification para enviar email al crear factura
- [x] Incluir botón embebido en el email para confirmar recepción
- [x] Crear Edge Function confirm-factura-reception para procesar confirmación
- [x] Actualizar estado de factura a "entregada" al confirmar
- [x] Registrar historial de entrega automática
- [x] Agregar gestión de destinatarios en Configuración (pestaña "Facturas" - solo admins)

### Fase 10: Eliminar Lovable 🔴

El proyecto fue migrado de Lovable a Vercel. Eliminar dependencias y referencias残留.

#### 10.1 Dependencias

- [x] Remover `lovable-tagger` de package.json
- [x] Remover `lovable-agent-playwright-config` de package.json (reescribir configs Playwright)
- [x] Ejecutar `npm install` para limpiar dependencias

#### 10.2 Configuración de Vite

- [x] Remover import de `componentTagger` en vite.config.ts
- [x] Remover uso de `componentTagger()` en plugins
- [x] Actualizar `includeAssets` para usar archivos locales

#### 10.3 Archivos HTML y PWA

- [x] Reemplazar referencias a `/lovable-uploads/` con assets locales o uploads de Vercel
- [x] Actualizar `index.html` para usar iconos locales
- [x] Actualizar `src/push-sw.ts` para usar iconos locales

#### 10.4 Edge Functions

- [x] Actualizar URL en `send-ticket-email` para usar dominio de Vercel
- [x] Actualizar URL en `send-newsletter` para usar dominio de Vercel
- [x] Agregar variable de entorno `PUBLIC_SITE_URL` en Supabase secrets

#### 10.5 Assets

- [x] Copiar icono de lovable-uploads a carpeta public/
- [x] Verificar que todos los iconos funcionan correctamente

#### 10.6 Configuración de Vercel

- [x] Crear vercel.json con rewrites para SPA routing
- [x] Agregar security headers en vercel.json

### Fase 11: Auditoría de Seguridad 🛡️

Corrección de vulnerabilidades encontradas en npm audit y endurecimiento de CSP.

#### 11.0 Log de Auditoría Transversal (NUEVO)

- [x] Crear tabla `audit_log` con índices, triggers y RLS (migración `20260729000000_create_audit_log.sql` aplicada en Supabase)
- [x] Crear tabla `audit_config` con retención, campos sensibles y webhook Slack
- [x] Tabla `audit_log_archive` para histórico (>365 días)
- [x] Trigger `prevent_audit_mod` bloquea UPDATE/DELETE
- [x] Funciones SQL `purge_old_audit_logs()` y `archive_old_audit_logs()`
- [x] Servicio `AuditService` con logEvent, getHistory, search, exportCsv, getMetrics
- [x] Helper `auditHelper` y hook `useAuditLog` para componentes
- [x] Edge Function `send-audit-alert` desplegada en Supabase (Slack + email + push)
- [x] Integración en `ticketCrudService`, `PurchaseRepository`, `tonerTrackingService`
- [x] Pestaña "Auditoría" dentro de Configuración (`/configuracion`), al lado de "Historial de Acceso"
- [x] Componente `AuditSettingsView` para embeber tabla, filtros, métricas y realtime en Configuración
- [x] Componente `AuditDetailModal` (diff visual rojo/verde)
- [x] Componente `EntityHistoryModal` (timeline cronológico)
- [x] Nuevo rol `auditor` en `UserRole`
- [x] Permisos integrados en AuthContext (`canViewAudit`)
- [x] Tests unitarios en `tests/auditService.test.ts`
- [x] Documentación en `docs/AUDIT_MODULE.md`

#### 11.1 Dependencias Vulnerables

- [x] Actualizar react-router-dom a última versión (arregla XSS via Open Redirects)
- [x] Actualizar dompurify a última versión (arregla XSS)
- [ ] Actualizar esbuild a última versión
- [ ] Actualizar brace-expansion a última versión
- [ ] Ejecutar `npm audit fix` para dependencias menores

#### 11.2 Content Security Policy

- [x] CSP configurado en index.html
- [ ] Evaluar nonce para scripts inline (avanzado)
- [ ] Agregar CSP report-uri para reportes de violaciones

#### 11.3 Security Headers (Vercel)

- [x] Crear vercel.json con headers adicionales:
  - [x] X-Frame-Options: DENY
  - [x] Referrer-Policy: strict-origin-when-cross-origin
  - [x] Permissions-Policy: geolocation=(), microphone=(), camera=()
- [x] Configurar HSTS (requiere dominio configurado)

#### 11.4 Validación

- [ ] Ejecutar `npm audit` después de actualizaciones
- [ ] Verificar que build funcione correctamente
- [ ] Probar funcionalidad de la app

### Fase 12: PWA y Notificaciones Push 📱

Implementación de Progressive Web App con notificaciones push.

#### 12.1 Estado Actual

- [x] PWA configurado con vite-plugin-pwa
- [x] Service Worker con handlers de push (sw.ts)
- [x] usePushNotifications hook implementado
- [x] Edge Function send-push-notification implementada
- [x] Tabla push_subscriptions creada
- [x] UI en Profile para activar/desactivar

#### 12.2 Configuración VAPID (Crítico)

- [x] Generar par de claves VAPID
- [x] Registrar VAPID_PUBLIC_KEY en Supabase secrets
- [x] Registrar VAPID_PRIVATE_KEY en Supabase secrets
- [x] Registrar VAPID_EMAIL en Supabase secrets

#### 12.3 Mejoras al Manifest PWA

- [x] Agregar más sizes de iconos (48, 72, 96, 128, 152, 192, 384px)
- [x] Agregar categories para notificaciones
- [x] Agregar shortcut items

#### 12.4 Notificaciones Automáticas

- [x] Configurar trigger al crear ticket
- [x] Configurar trigger al asignar ticket
- [x] Configurar trigger al cambiar status de ticket
- [ ] Probar notificaciones en Chrome DevTools

#### 12.5 Testing

- [ ] Probar Service Worker activo
- [ ] Probar en dispositivo móvil Android
- [ ] Probar en iOS Safari (16.4+)

#### 12.6 Mejoras Opcionales (Post-Launch)

- [ ] Offline support - Cachear recursos con workbox para funcionamiento sin conexión
- [ ] Install prompt - Agregar banner para invitar a instalar la PWA en móviles
- [ ] Background sync - Sincronizar datos cuando se recupera la conexión

---

## Timeline Sugerido

- **Sprint 1-2**: Fase 1 - Performance
- **Sprint 3**: Fase 2 - Accesibilidad
- **Sprint 4**: Fase 3 - Seguridad
- **Sprint 5**: Fase 4 - UI/UX
- **Sprint 6**: Fase 5 - SEO + QA
- **Sprint 7**: Fase 6 - AI + UX Improvements

---

### Fase 13: Asistente Virtual (Ctrl+K / Cmd+K) 🤖

Asistente de inteligencia artificial integrado en la aplicación para mejorar la experiencia del usuario.

#### 13.1 Atajo de Teclado

- [ ] Detectar combinación Ctrl+K (Windows/Linux) o Cmd+K (macOS)
- [ ] Crear hook de teclado reutilizable para atajos globales
- [ ] Mostrar overlay/modal del asistente al presionar el atajo

#### 13.2 Interfaz del Asistente

- [ ] Crear componente de diálogo/modal para el asistente
- [ ] Implementar input de búsqueda/conversación
- [ ] Agregar historial de conversaciones
- [ ] Soporte para markdown en respuestas

#### 13.3 Funcionalidades del Asistente

- [ ] Búsqueda de tickets por número, título o descripción
- [ ] Búsqueda de activos por serie, marca o modelo
- [ ] Consulta de estado de facturas
- [ ] Creación rápida de tickets
- [ ] Resumen de métricas del dashboard
- [ ] Navegación rápida a secciones de la app

#### 13.4 Integración con IA

- [ ] Conectar con OpenRouter API para respuestas inteligentes
- [ ] Personalizar prompts según contexto de la aplicación
- [ ] Implementar streaming de respuestas
- [ ] Manejo de errores y estados de carga

#### 13.5 Persistencia

- [ ] Guardar historial de conversación en localStorage
- [ ] Posibilidad de limpiar historial
- [ ] Soporte para múltiples sesiones

---

### Fase 14: Business Intelligence y Analytics Avanzado 📊

Expansión del módulo de estadísticas para proporcionar insights más profundos y actionable.

#### 14.1 Análisis Temporal Avanzado

**Heatmap de Actividad de Tickets**

- [x] Implementar heatmap calendario (día/hora) para visualizar volumen de tickets
- [x] Identificar picos de actividad y horas pico
- [x] Detectar patrones de demanda por día de la semana
- [x] Componente: `TicketHeatmapCard.tsx`

**Stacked Area Chart - Evolución de Estados**

- [x] Gráfico de área apilada mostrando transición de estados de tickets
- [x] Seguimiento visual de tickets Abiertos → En Progreso → Cerrados
- [x] Componente: `TicketStatusEvolutionCard.tsx`

#### 14.2 Análisis de Proceso

**Funnel de Helpdesk**

- [x] Implementar gráfico funnel para embudo de resolución
- [x] Etapas: Recibido → Asignado → En Progreso → Resuelto → Cerrado
- [x] Calcular conversión entre etapas
- [x] Identificar cuellos de botella
- [x] Componente: `HelpdeskFunnelCard.tsx`

**Gantt de Mantenimiento**

- [x] Timeline visual para mantenimiento preventivo/correctivo
- [x] Mostrar duración y dependencias de tareas
- [x] Integrar con módulo de mantenimiento existente
- [x] Componente: `MaintenanceGanttCard.tsx`

**Sankey Diagram - Flujo de Tickets**

- [x] Diagrama de flujo mostrando: Categoría → Agente → Estado Final
- [x] Visualizar rutas más comunes de resolución
- [x] Identificar patrones de escalamiento
- [x] Componente: `TicketFlowSankeyCard.tsx`

#### 14.3 Análisis de Distribución

**Treemap de Inversión**

- [x] Visualización jerárquica de inversión por UB → Tipo de Activo
- [x] Tamaño = monto de inversión
- [x] Color = categoría
- [x] Componente: `InvestmentTreemapCard.tsx`

**Sunburst - Jerarquía de Equipos**

- [x] Vista jerárquica: UB → Departamento → Tipo de Equipo
- [x] Navegación drill-down
- [x] Componente: `EquipmentHierarchyCard.tsx`

**Radar Chart - Comparación de UB**

- [x] Gráfico radar multi-dimensional por unidad de negocio
- [x] Métricas: Costo, Volumen, Uptime, Satisfacción, Tickets Abiertos
- [x] Comparación lado a lado
- [x] Componente: `UBComparisonRadarCard.tsx`

#### 14.4 Análisis Comparativo

**Bubble Chart - Costo vs Volumen vs Uptime**

- [x] Gráfico de burbujas por UB o tipo de equipo
- [x] Eje X: Costo total
- [x] Eje Y: Volumen de tickets
- [x] Tamaño burbuja: Uptime
- [x] Componente: `CostVolumeUptimeBubbleCard.tsx`

**Correlation Matrix**

- [x] Matriz de correlación entre KPIs del sistema
- [x] Identificar relaciones entre métricas
- [x] Detectar KPIs que se mueven juntos
- [x] Componente: `KPICorrelationMatrixCard.tsx`

**Top/Bottom Rankings**

- [x] Rankings de proveedores por costo, volumen, calidad
- [x] Rankings de agentes por tickets resueltos, SLA, satisfacción
- [x] Rankings de categorías por volumen, tiempo de resolución
- [x] Componente: `RankingsCard.tsx`

#### 14.5 Satisfacción y Calidad

**Likert Scale - Satisfacción por Categoría**

- [x] Visualización de encuestas de satisfacción por categoría
- [x] Escala likert (1-5) con distribución
- [x] Comparación entre categorías
- [x] Componente: `SatisfactionLikertCard.tsx`

**SLA Compliance Gauge**

- [x] Indicadores gauge para SLA de respuesta y resolución
- [x] Porcentaje de cumplimiento visual
- [x] Alertas para SLA en riesgo
- [x] Componente: `SLAGaugeCard.tsx`

#### 14.6 Analytics Predictivo

**Forecasting - Proyección de Compras**

- [x] Línea de tendencia con proyección futura
- [x] Basado en datos históricos (12+ meses)
- [x] Intervalos de confianza
- [x] Componente: `PurchaseForecastCard.tsx`

**Anomaly Detection**

- [x] Detección automática de KPIs excepcionales
- [x] Alertas visuales para valores anómalos
- [x] Comparación con promedio histórico
- [x] Componente: `AnomalyDetectionCard.tsx`

#### 14.7 Implementación Técnica

**Librerías Requeridas**

- [x] Evaluar librerías adicionales para nuevos tipos de gráficos:
  - `recharts` ya cubre la mayoría (verificar features)
  - `react-google-charts` para sankey, treemap, gauge
  - `nivo` para visualizaciones avanzadas

**Servicios Necesarios**

- [x] Extender `helpdeskAnalyticsService.ts` con nuevas queries
- [x] Reutilizar `maintenanceStatsService.ts` existente (cubre analytics de mantenimiento)
- [x] Crear `predictionService.ts` para forecasting

**Base de Datos**

- [x] Verificar que queries existentes soporten los nuevos análisis
- [ ] Agregar índices si es necesario para rendimiento
- [ ] Considerar vistas materializadas para analytics complejos

---

## Resumen Fase 14 - Implementado ✅

| Componente                                      | Estado | Ubicación                                         |
| ----------------------------------------------- | ------ | ------------------------------------------------- |
| TicketHeatmapCard                               | ✅     | src/components/dashboard/helpdesk/                |
| HelpdeskFunnelCard                              | ✅     | src/components/dashboard/helpdesk/                |
| UBComparisonRadarCard                           | ✅     | src/components/dashboard/helpdesk/                |
| TicketStatusEvolutionCard                       | ✅     | src/components/dashboard/helpdesk/                |
| RankingsCard (agentes, proveedores, categorías) | ✅     | src/components/dashboard/helpdesk/                |
| SLAGaugeCard                                    | ✅     | src/components/dashboard/helpdesk/                |
| TicketFlowSankeyCard                            | ✅     | src/components/dashboard/helpdesk/                |
| InvestmentTreemapCard                           | ✅     | src/components/dashboard/                         |
| CostVolumeUptimeBubbleCard                      | ✅     | src/components/dashboard/                         |
| SatisfactionLikertCard                          | ✅     | src/components/dashboard/                         |
| PurchaseForecastCard                            | ✅     | src/components/dashboard/                         |
| EquipmentHierarchyCard                          | ✅     | src/components/dashboard/                         |
| KPICorrelationMatrixCard                        | ✅     | src/components/dashboard/                         |
| AnomalyDetectionCard                            | ✅     | src/components/dashboard/                         |
| MaintenanceGanttCard                            | ✅     | src/components/dashboard/maintenance/             |
| helpdeskAnalyticsService                        | ✅     | Extendido con BI queries + sankey + correlaciones |
| predictionService                               | ✅     | src/services/predictionService.ts                 |
| Statistics.tsx                                  | ✅     | Integración de nuevos componentes                 |

---

### Fase 15: Transferencia de Activos 🔄

Sistema de transferencia de activos entre unidades de negocio con flujo de aprobación, urgencias operativas, auditoría y reportes.

#### 15.1 Modelo de Datos

- [x] Crear enums PG: `transfer_type`, `transfer_status`, `urgency_level`, `approval_role`, `approval_decision`
- [x] Crear tabla `asset_transfers` (UUID PK, transfer_number `TRF-YYYY-####`, asset_id FK, snapshots origen/destino, type/urgency/status, requested_by/approved_by/executed_by, evidence_files JSONB) + índices
- [x] Crear tabla `asset_transfer_approvals` (workflow 1/2/3 aprobaciones según urgencia)
- [x] Crear tabla `asset_transfer_events` (timeline Solicitada → Aprobada → Ejecutada → Completada)
- [x] Crear tabla `transfer_number_sequences` + función `generate_transfer_number()` (numeración anual atómica)
- [x] Agregar `assets.is_transferable BOOLEAN DEFAULT true` (gate de transferibilidad)
- [x] Ampliar constraint `chk_audit_action` de `audit_log` con acciones `TRANSFER_*`
- [x] Crear bucket `transfer-evidence` con políticas de storage (patrón ticket-attachments)
- [x] RLS para `asset_transfers` y tablas hijas (SELECT autenticado, INSERT/UPDATE is_technician_or_admin)

#### 15.2 Backend

- [x] Crear `src/types/transfers.ts` (tipos del módulo)
- [x] Crear `src/schemas/transferSchema.ts` (zod, motivo ≥50 caracteres)
- [x] Servicio `transferService.ts`:
  - [x] `createTransfer` (validaciones: activo no BAJA/INACTIVO, is_transferable, sin transferencia pendiente, custodio destino existe)
  - [x] `approveTransfer` / `rejectTransfer` (admins globales cubren roles ORIGEN/DESTINO/SUPER_ADMIN)
  - [x] `executeTransfer` (EN_TRANSITO + actualiza assets.business_unit_id/location_id)
  - [x] `confirmReception` (COMPLETADA)
  - [x] `cancelTransfer` (CANCELADA + motivo)
  - [x] `getTransferHistory` (filtros + búsqueda + paginación 50 + export CSV)
  - [x] `getAssetTransferHistory` / `getPendingApprovals` (CRITICA primero) / `detectEscalations` (CRITICA >24h)
- [x] Servicio `transferStatsService.ts` (KPI del mes, últimas 10, pendientes, datos reportes)
- [x] Auditoría: acciones `TRANSFER_REQUESTED` (MEDIUM), `_APPROVED/REJECTED/EXECUTED/COMPLETED` (HIGH), `_CANCELLED` (MEDIUM) + `additional_data` JSON completo
- [x] Notificaciones in-app + push + email a admins (extender notificationService)
- [x] Integrar `is_transferable` en PurchaseForm/AssetForm

#### 15.3 Frontend

- [x] Rutas: `/inventory/transfers`, `/inventory/transfers/new`, `/inventory/transfers/pending`, `/inventory/transfers/:id`, `/activos/:id`
- [x] Sidebar: sección "Transferencias" bajo Inventario
- [x] Página Nueva Transferencia (buscador de activos con multi-selección, preview del activo, destino, tipo/urgencia, motivo, uploader evidencia)
- [x] Página Historial de Transferencias (tabla, filtros, paginación, export CSV/Excel)
- [x] Página Pendientes de Aprobación (priorizada por urgencia, contador de tiempo, acciones rápidas)
- [x] Modal/Detalle con timeline, evidencias descargables y botones contextuales
- [x] Ficha de activo `/activos/:id` con tabs (Info + Historial de Transferencias + botón "Solicitar Transferencia")
- [x] Componentes: TransferTable, TransferStatusBadge, TransferTypeBadge, TransferTimeline, AssetSearchCombobox, EvidenceUploader
- [x] Storybook para componentes nuevos

#### 15.4 Dashboard y Reportes

- [x] Alerta "N transferencias pendientes de aprobación"
- [x] Alerta "1 transferencia crítica lleva más de 24h"
- [x] KPI "Transferencias del Mes" (total, % vs mes anterior, por urgencia)
- [x] Widget "Transferencias Recientes" (últimas 10)
- [x] Vista de reportes en `/estadisticas`: por unidad (entrada/salida), activos con más transferencias, por urgencia/motivo, tiempo promedio de aprobación/ejecución
- [x] Exportación Excel vía jszip

#### 15.5 Pruebas y Documentación

- [x] Tests unitarios `tests/transferService.test.ts` (validaciones, workflow 1/2/3, numeración, escalación, filtros)
- [x] Documentación `docs/transferencias.md`
- [x] Verificar `npm run lint` y `npm run build`

---

## Plan de Corrección de Seguridad Crítica

> **Generado a partir de auditoría de seguridad (SEGURIDAD-AUDITORIA.md)**

### Resumen de Vulnerabilidades Críticas Encontradas

| ID | Vulnerabilidad | Severidad | Estado |
|----|-----------------|-----------|--------|
| S-001 | Hardcoded admin email en políticas RLS | Crítica | Pendiente |
| S-002 | Hardcoded AES key en frontend | Crítica | Pendiente |
| S-003 | Edge Function sin autenticación | Crítica | Pendiente |

---

### Fase 2: Corrección de Seguridad (Prioridad Máxima)

#### 2.1 Hardcoded Admin Email en RLS (S-001)

**Situación actual:**
- Emails de administradores hardcodeados en políticas RLS en múltiples archivos de migración
- Difícil de mantener, exposición de credenciales, riesgo de escalamiento de privilegios

**Impacto:**
- Un atacante con acceso al código podría crear usuarios admin falsos
- Si un email admin es comprometido, acceso no revocable al sistema

**Plan de Acción:**
- [ ] Crear columna `role` en tabla `profiles` con valores: `user`, `admin`, `superadmin`
- [ ] Crear tabla `admin_emails` con lista permitida de emails admin (o usar variable de entorno)
- [ ] Actualizar todas las políticas RLS para usar `role = 'admin'` en lugar de emails hardcodeados
- [ ] Migrar usuarios admin existentes a nuevo esquema de roles

**Archivos a modificar:**
- `supabase/migrations/*.sql` (políticas RLS)
- `src/services/profilesService.ts` (gestión de roles)
- `supabase/functions/admin-*/index.ts` (validaciones de rol)

**Tiempo estimado:** 2-3 días

---

#### 2.2 Hardcoded AES Key en Frontend (S-002)

**Situación actual:**
- AES encryption key hardcoded en código frontend
- Cualquier usuario puede ver el código y decodificar datos sensibles

**Impacto:**
- Datos de password vault y documentos sensibles pueden ser leídos por cualquier usuario
- Violación de principio de confidencialidad

**Plan de Acción:**
- [ ] Eliminar encriptación AES del frontend
- [ ] Mover toda la encriptación/decodificación a Edge Functions con secrets
- [ ] Usar claves de Supabase secrets para operaciones sensibles
- [ ] Actualizar `PasswordVaultService` para usar API en lugar de crypto web

**Archivos a modificar:**
- `src/services/passwordVaultService.ts`
- `src/pages/vault/**/*.tsx`
- `supabase/functions/vault-encrypt-decrypt/index.ts` (nuevo endpoint)
- `supabase/functions/vault-retrieve/index.ts` (nuevo endpoint)

**Tiempo estimado:** 3-4 días

---

#### 2.3 Edge Function sin Autenticación (S-003)

**Situación actual:**
- Algunas Edge Functions expuestas sin verificación de autenticación
- Permite acceso no autorizado a funcionalidades sensibles

**Impacto:**
- Acceso a funcionalidades de IA, tickets, notificaciones por usuarios no autenticados
- Posible spam, abuso de recursos, filtrado de datos

**Plan de Acción:**
- [ ] Auditar todas las Edge Functions y aplicar `verifyEdgeAuth` a cada una
- [ ] Crear middleware de autenticación reusable
- [ ] Configurar rate limiting por usuario
- [ ] Agregar logging de acceso para auditoría

**Archivos a revisar:**
- Todas las funciones en `supabase/functions/`
- `supabase/functions/_shared/edge-auth.ts` (usar esta utilidad)

**Tiempo estimado:** 2 días

---

### Cronograma de Corrección

| Semana | Actividad | Objetivo |
|--------|-----------|----------|
| Semana 1 | Implementar esquema de roles (S-001) | Eliminar emails hardcodeados |
| Semana 2 | Migrar políticas RLS a roles | Sistema de roles funcionando |
| Semana 3 | Mover encriptación a Edge Functions (S-002) | Frontend limpio |
| Semana 4 | Auditar y corregir auth en Edge Functions (S-003) | Todas las funciones protegidas |
| Semana 5 | Testing de seguridad y validación | Verificar correcciones |

---

### Lista de Verificación Post-Corrección

- [ ] Todos los admin emails hardcodeados reemplazados por roles
- [ ] Ninguna clave secreta en código frontend
- [ ] Todas las Edge Functions requieren autenticación
- [ ] Rate limiting configurado en funciones críticas
- [ ] Logs de acceso habilitados para auditoría
- [ ] Documentación de seguridad actualizada
- [ ] Pruebas de penetración realizadas

---

### Recomendaciones Adicionales

1. **Implementar Secret Scanning**: Configurar GitHub Advanced Security o similar para detectar secrets en el código
2. **Rotación de Claves**: Establecer proceso periódico para rotar claves API
3. **Security Headers**: Agregar headers de seguridad en respuesta HTTP
4. **WAF**: Considerar implementar Web Application Firewall
5. **Pen Testing**: Programar auditoría externa trimestral

---

### Referencias

- Informe completo: `SEGURIDAD-AUDITORIA.md`
- Guía de seguridad Supabase: [Supabase Security Best Practices](https://supabase.com/docs/guides/auth)
- Documentación RLS: [Row Level Security](https://supabase.com/docs/guides/auth/policies)

---
