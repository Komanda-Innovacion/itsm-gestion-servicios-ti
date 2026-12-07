---
version: 1
slug: "tions-subscription-notifications-index-ts-601b8fca"
primary_target: "supabase/functions/subscription-notifications/index.ts"
related_targets: ["src/pages/servicios/ServiciosConfig.tsx"]
---

# Avisos por correo de Servicios · Leer y actuar

## Alcance
Correos transaccionales de suscripciones enviados por `subscription-notifications`; vista previa dentro del editor de plantillas de Servicios.

## Trabajo del lector
Administradores y responsables necesitan reconocer el motivo del aviso, entender el estado y costo/vigencia del servicio y abrir el registro correcto para actuar, desde escritorio o móvil y con clientes de correo que interpretan CSS de forma limitada.

## Dirección
Claro institucional, confirmado por la persona usuaria. Marco de correo blanco con fondo exterior gris azulado, encabezado azul marino con el nombre real la organización y un acento teal reservado para la acción primaria. Tabla de datos compacta y legible; tablas HTML de presentación e estilos inline para compatibilidad de email. Sin depender de fuentes, imágenes, gradientes ni CSS moderno.

## Comportamiento
El asunto y variables actuales se conservan. La plantilla predeterminada prioriza evento y servicio, explica la acción, organiza proveedor/categoría/vencimiento/días/importe/responsable/estado y ofrece un enlace inequívoco al registro. Una envoltura común mantiene marca, fondo y pie también en plantillas editables. La vista previa de configuración muestra el correo completo con datos de ejemplo declarados.

## Restricciones
No cambiar destinatarios, reglas, datos, enlaces ni lógica de notificación. No afirmar éxito ni urgencia que el evento no indique. Compatibilidad con Outlook, Gmail y móvil; texto alternativo no requiere imágenes. Mantener edición de plantillas existente.

## Direction contract
THESIS: cada aviso debe responder de inmediato «qué pasó y qué hago», en vez de parecer texto suelto flotando sobre el tema oscuro del cliente.
OWN-WORLD: marco institucional claro; masthead azul marino, superficie blanca, separadores gris azulado, acento teal sólo en el CTA; Arial/Helvetica y estilos inline como gramática de email.
STORY: el lector identifica la organización, entiende evento y servicio, escanea los datos relevantes y llega al registro con una sola acción.
FIRST VIEWPORT: correo de hasta 600px centrado sobre fondo gris azulado; masthead compacto, título y explicación al inicio, tabla de datos en el cuerpo y botón visible antes del pie; en 390px ocupa el ancho con márgenes interiores reducidos.
FORM: extensión del correo transaccional existente; tabla HTML de presentación, sin cambio de modelo ni sistema visual de la aplicación; dirección clara institucional elegida por la persona usuaria; concept-seed no aplica a esta extensión.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
