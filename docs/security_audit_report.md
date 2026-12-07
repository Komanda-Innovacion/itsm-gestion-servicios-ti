# Informe de Auditoría de Seguridad - ITSM - Gestión de Servicios de TI

Fecha: 2026-03-21
Autor: OpenCode (AI assistant)

Resumen ejecutivo:

- Prioridad alta: endurecimiento de seguridad y prácticas recomendadas (JWT verification en Supabase, CSP, headers).
- Progresos: actualizaciones de dependencias relevantes, CSP y cabeceras implementadas en Vercel, pruebas de sanitización exitosas con DOMPurify.
- Estado de PWA: implementación básica completa; claves VAPID pendientes.

1. Hallazgos y acciones tomadas

- 11.1 Dependencias Vulnerables
  - React Router Dom: actualizado a versión 6.27.0 y publicado al repositorio.
  - DOMPurify: actualizado a versión estable; pruebas de sanitización realizadas con resultados favorables (sanitización de HTML inseguro elimina scripts).
- 11.2 Content Security Policy
  - CSP configurado en index.html y cabeceras reforzadas añadidas en vercel.json.
- 11.3 Security Headers (Vercel)
  - Cabeceras añadidas: X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy; CSP y HSTS implementados.
- 11.4 Validación
  - Recomendado ejecutar npm audit para validar dependencias y detectar CVEs pendientes.
- 12: PWA y Notificaciones Push
  - 12.1 Estado Actual: PWA configurado, Service Worker, usePushNotifications y edge function para notificaciones implementados.
  - 12.2 Configuración VAPID: pendientes generación de claves y publicación en Secrets.
  - 12.3 Mejoras al Manifest PWA: pendientes.
  - 12.4 Notificaciones Automáticas: pendientes triggers.
  - 12.5 Testing: pendientes pruebas en distintos entornos.

2. Recomendaciones y plan de acción

- Ejecutar npm audit fix para solventar vulnerabilidades menores, con revisión de cambios.
- Generar par de claves VAPID y configurar VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY y VAPID_EMAIL en Supabase secrets.
- Validar CSP y HSTS en entorno de staging; ajustar report-uri y nonce si se opta por un enfoque más robusto.
- Probar notificaciones push en Android y en Chrome DevTools para verificar entrega y seguridad.

3. Evidencia de pruebas

- Prueba de sanitización realizada con DOMPurify (prueba ESModule con jsdom). Salida esperada: HTML sanitizado sin etiquetas de evento ni scripts.
- Evidencia de cambios en vercel.json para CSP/HSTS y en roadmap.md para seguimiento.

Notas:

- Este informe puede ajustarse ante nuevos hallazgos o pruebas adicionales.

Fin del informe
