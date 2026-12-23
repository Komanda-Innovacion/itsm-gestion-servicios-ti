-- ============================================================================
-- Semilla/actualización de categorías del Help Desk (configuración)
-- Agrega las categorías operativas estándar con color y palabras clave para
-- auto-categorización. Idempotente: actualiza si ya existe el nombre, inserta
-- si no existe.
-- ============================================================================

DO $$
DECLARE
  v_categorias jsonb := '[
    {
      "name": "Incidente de operación",
      "color": "#DC2626",
      "description": "Interrupción no planificada o degradación severa de un servicio crítico que detiene el flujo normal del negocio.",
      "keywords": ["caída", "detenido", "urgente", "bloqueado", "interrupción", "sin servicio", "crítico", "operación parada", "no responde"]
    },
    {
      "name": "Problema de acceso o usuario",
      "color": "#EA580C",
      "description": "Inconvenientes con credenciales, permisos, bloqueo de cuentas, contraseñas o alta/baja de perfiles.",
      "keywords": ["contraseña", "password", "login", "acceso", "bloqueo", "usuario nuevo", "baja", "permisos", "rol", "autenticación", "2FA", "token"]
    },
    {
      "name": "Configuración",
      "color": "#0284C7",
      "description": "Ajustes, parametrización o personalización de reglas, flujos o catálogos dentro de una herramienta existente sin tocar el código.",
      "keywords": ["parámetro", "ajustar", "regla", "flujo", "catálogo", "activar", "desactivar", "personalizar", "plantilla", "correo", "notificación"]
    },
    {
      "name": "Error de aplicación",
      "color": "#BE123C",
      "description": "Fallo técnico o comportamiento inesperado (bug) en el software que impide realizar una función o arroja resultados incorrectos.",
      "keywords": ["error", "bug", "falla", "pantalla blanca", "error 500", "no guarda", "cálculo incorrecto", "se cierra", "mensaje de error", "excepción"]
    },
    {
      "name": "Integración",
      "color": "#7C3AED",
      "description": "Fallos de comunicación, sincronización de datos o conexiones entre dos o más sistemas o plataformas externas.",
      "keywords": ["API", "webhook", "sincronización", "conector", "interfaz", "datos no pasan", "ERP", "CRM", "envío de datos", "recepción", "timeout"]
    },
    {
      "name": "Solicitud de servicio",
      "color": "#2563EB",
      "description": "Petición estándar y rutinaria para obtener información, asistencia operativa, reportes o cambios menores autorizados.",
      "keywords": ["reporte", "consulta", "información", "apoyo", "extracción", "datos", "solicitud", "actualizar registro", "respaldo", "cambio menor"]
    },
    {
      "name": "Capacitación",
      "color": "#10B981",
      "description": "Requerimientos de entrenamiento, sesiones de dudas, manuales o acompañamiento sobre el uso de una herramienta.",
      "keywords": ["duda", "cómo se hace", "manual", "guía", "curso", "entrenamiento", "sesión", "explicar", "funcionamiento", "tutorial", "inducción"]
    },
    {
      "name": "Implementación",
      "color": "#4338CA",
      "description": "Tareas de despliegue, puesta en marcha, instalación o salida a producción de nuevos módulos o proyectos desde cero.",
      "keywords": ["despliegue", "instalación", "salida a vivo", "go-live", "nuevo módulo", "migración", "arranque", "puesta en marcha", "proyecto"]
    },
    {
      "name": "Infraestructura",
      "color": "#475569",
      "description": "Incidencias o requerimientos de hardware, servidores, redes, bases de datos, almacenamiento o nube.",
      "keywords": ["servidor", "red", "internet", "lentitud", "base de datos", "nube", "AWS", "Azure", "disco lleno", "memoria", "VPN", "certificado SSL", "dominio"]
    },
    {
      "name": "Solicitud de mejora",
      "color": "#D97706",
      "description": "Propuestas para agregar nuevas funcionalidades, optimizar procesos o desarrollar características que no existen hoy.",
      "keywords": ["mejora", "nueva función", "desarrollo", "requerimiento", "agregar campo", "automatizar", "cambio de diseño", "optimización", "feature"]
    },
    {
      "name": "Cotización",
      "color": "#15803D",
      "description": "Peticiones comerciales o administrativas para estimar costos, licenciamiento, horas o viabilidad económica.",
      "keywords": ["costo", "precio", "presupuesto", "cotizar", "licencia", "propuesta económica", "horas", "facturación", "ampliación", "plan"]
    }
  ]'::jsonb;
  v_cat jsonb;
  v_name text;
  v_color text;
  v_description text;
  v_keywords text[];
BEGIN
  FOR v_cat IN SELECT * FROM jsonb_array_elements(v_categorias)
  LOOP
    v_name := v_cat->>'name';
    v_color := v_cat->>'color';
    v_description := v_cat->>'description';
    SELECT array_agg(value) INTO v_keywords
    FROM jsonb_array_elements_text(v_cat->'keywords') AS value;

    IF EXISTS (SELECT 1 FROM public.ticket_categories WHERE lower(name) = lower(v_name)) THEN
      UPDATE public.ticket_categories
      SET
        color = v_color,
        description = v_description,
        keywords = v_keywords,
        updated_at = NOW()
      WHERE lower(name) = lower(v_name);
    ELSE
      INSERT INTO public.ticket_categories (name, description, color, keywords)
      VALUES (v_name, v_description, v_color, v_keywords);
    END IF;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
