import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { prepararAnalisisComunicacion } from "../supabase/functions/_shared/customer-experience.ts";
import { CHANNEL_LABEL, type CanalInteraccion } from "../src/types/customerExperience.ts";
import {
  INTERACTION_CHANNEL_OPTIONS,
  INTERACTION_ROLE_OPTIONS,
} from "../src/types/helpdesk.ts";

const RAIZ = process.cwd();
const MIGRACION_MANUAL = readFileSync(
  join(RAIZ, "supabase/migrations/20261230150000_manual_ticket_interaction_capture.sql"),
  "utf-8",
);
const CREAR_TICKET = readFileSync(
  join(RAIZ, "src/components/helpdesk/CreateTicketDialog.tsx"),
  "utf-8",
);
const COPILOTO = readFileSync(
  join(RAIZ, "supabase/functions/intelligence-copilot/index.ts"),
  "utf-8",
);
const PROCESADOR = readFileSync(
  join(RAIZ, "supabase/functions/process-customer-interaction/index.ts"),
  "utf-8",
);
const FILTROS = readFileSync(
  join(RAIZ, "src/components/intelligence-dashboard/CommunicationFilters.tsx"),
  "utf-8",
);

describe("Fase 4.32 — captura de comunicaciones en tickets manuales (contrato SQL)", () => {
  it("es una migración nueva posterior a la Fase 4.31 y no toca migraciones históricas", () => {
    expect(MIGRACION_MANUAL).toContain("Fase 4.32");
    expect(MIGRACION_MANUAL).toContain("ADD COLUMN IF NOT EXISTS interaction_channel text");
    expect(MIGRACION_MANUAL).toContain("ADD COLUMN IF NOT EXISTS interaction_role text");
    expect(MIGRACION_MANUAL).toMatch(
      /interaction_channel IN \('phone', 'whatsapp', 'in_person', 'other'\)/,
    );
    expect(MIGRACION_MANUAL).toMatch(
      /interaction_role\s+IN \('customer', 'agent', 'internal'\)/,
    );
    expect(MIGRACION_MANUAL).toMatch(
      /CHECK \(channel IN \(\s*'email', 'ticket_comment', 'phone', 'whatsapp', 'in_person', 'other'\s*\)\)/,
    );
  });

  it("clasifica como customer/agent solo con declaración explícita de personal interno", () => {
    expect(MIGRACION_MANUAL).toContain("p_ticket.channel::text = 'email'");
    expect(MIGRACION_MANUAL).toContain("p_ticket.channel::text = 'manual'");
    expect(MIGRACION_MANUAL).toContain("p_ticket.interaction_role = 'internal'");
    expect(MIGRACION_MANUAL).toContain(
      "p_ticket.interaction_role IN ('customer', 'agent')",
    );
    expect(MIGRACION_MANUAL).toContain(
      "p_ticket.interaction_channel IN ('phone', 'whatsapp', 'in_person', 'other')",
    );
    expect(MIGRACION_MANUAL).toMatch(
      /IF v_rol IN \('admin', 'owner', 'tecnico'\) THEN\s+IF p_ticket\.interaction_role = 'internal' THEN\s+RETURN 'internal';\s+END IF;[\s\S]*?RETURN p_ticket\.interaction_role;/,
    );
    // Sin rol/canal explícito no se infiere voz del cliente.
    expect(MIGRACION_MANUAL).toContain("RETURN 'unknown';");
    expect(MIGRACION_MANUAL).not.toMatch(
      /p_ticket\.channel::text = 'manual'[\s\S]{0,120}RETURN 'customer';/,
    );
  });

  it("conserva la clasificación previa de read_only y bloquea captura por actores no staff", () => {
    // Fase 4.33 (H-01/H-02): con campos explícitos solo se honra la
    // declaración de staff; sin campos explícitos se conserva la regla previa
    // de identidad read_only para tickets del Portal.
    expect(MIGRACION_MANUAL).toContain("ambos NULL");
    expect(MIGRACION_MANUAL).toContain(
      "Declaración incompleta o hecha por un usuario no staff",
    );
    const inicioBloqueManual = MIGRACION_MANUAL.indexOf(
      "IF p_ticket.channel::text = 'manual' THEN",
    );
    const finBloqueManual = MIGRACION_MANUAL.indexOf(
      "IF p_ticket.created_by IS NOT NULL THEN\n    SELECT p.role::text INTO v_rol FROM public.profiles p WHERE p.id = p_ticket.created_by;",
      inicioBloqueManual,
    );
    expect(inicioBloqueManual).toBeGreaterThan(-1);
    expect(finBloqueManual).toBeGreaterThan(inicioBloqueManual);
    const bloqueManual = MIGRACION_MANUAL.slice(inicioBloqueManual, finBloqueManual);
    // El retorno unknown del bloque explícito no debe ejecutarse cuando ambos
    // campos son NULL: el bloque de identidad read_only queda fuera del IF.
    expect(bloqueManual).toContain("IF p_ticket.interaction_role IS NOT NULL");
    expect(bloqueManual.match(/END IF;/g)?.length).toBeGreaterThanOrEqual(3);
    // El trigger de update ignora actores autenticados que no sean staff.
    expect(MIGRACION_MANUAL).toContain("v_actor_role text;");
    expect(MIGRACION_MANUAL).toMatch(
      /IF auth\.uid\(\) IS NOT NULL THEN\s+SELECT p\.role::text INTO v_actor_role/,
    );
    expect(MIGRACION_MANUAL).toMatch(
      /IF v_actor_role IS NULL OR v_actor_role NOT IN \('admin', 'owner', 'tecnico'\) THEN\s+RETURN NEW;/,
    );
  });

  it("mapea los canales nuevos en triggers y backfill sin ejecutar backfill", () => {
    const aparicionesCanal = MIGRACION_MANUAL.match(
      /NEW\.interaction_channel IN \('phone', 'whatsapp', 'in_person', 'other'\)/g,
    );
    expect(aparicionesCanal?.length).toBe(2);
    expect(MIGRACION_MANUAL).toMatch(
      /v_ticket\.interaction_channel IN \('phone', 'whatsapp', 'in_person', 'other'\)/,
    );
    expect(MIGRACION_MANUAL).toContain(
      "AFTER UPDATE OF description, interaction_channel, interaction_role ON public.tickets",
    );
    expect(MIGRACION_MANUAL).not.toMatch(
      /(?:SELECT|PERFORM)\s+public\.encolar_interacciones_historicas\s*\(/,
    );
    expect(MIGRACION_MANUAL).not.toMatch(/configurar_procesamiento_experiencia\s*\(/);
    expect(MIGRACION_MANUAL).not.toMatch(/\bcron\./);
    expect(MIGRACION_MANUAL).not.toMatch(/\bvault\./);
  });

  it("evita encolar contenido vacío o insuficiente y conserva idempotencia por fuente", () => {
    expect(MIGRACION_MANUAL).toContain(
      "char_length(public.normalizar_texto_interaccion(p_content))",
    );
    expect(MIGRACION_MANUAL).toContain("v_content_length >= 2");
    expect(MIGRACION_MANUAL).toContain("WHEN EXCLUDED.content_length < 2 THEN 'skipped'");
    expect(MIGRACION_MANUAL).toContain("ON CONFLICT (source_type, source_id) DO UPDATE");
    expect(MIGRACION_MANUAL).toContain("ON CONFLICT (interaction_id, content_hash) DO NOTHING");
    expect(MIGRACION_MANUAL).toContain("AND status IN ('pending', 'processing', 'error')");
  });

  it("preserva RLS, ACL y privilegios mínimos sin otorgar acceso nuevo", () => {
    expect(MIGRACION_MANUAL).not.toMatch(/\b(CREATE|ALTER|DROP)\s+POLICY\b/i);
    expect(MIGRACION_MANUAL).not.toMatch(/\b(ENABLE|DISABLE)\s+ROW LEVEL SECURITY\b/i);
    expect(MIGRACION_MANUAL).not.toMatch(/\bGRANT\s+[^;]*\bON\s+(?:TABLE\s+)?public\./i);
    expect(MIGRACION_MANUAL).not.toMatch(/\bGRANT\s+EXECUTE[^;]*registrar_customer_interaction/i);
    expect(MIGRACION_MANUAL).toMatch(
      /REVOKE ALL ON FUNCTION public\.registrar_customer_interaction\([\s\S]*?\) FROM PUBLIC, anon, authenticated;/,
    );
    expect(MIGRACION_MANUAL).toMatch(
      /REVOKE ALL ON FUNCTION public\.clasificar_descripcion_ticket\(public\.tickets\)\s+FROM PUBLIC, anon, authenticated;/,
    );
    expect(MIGRACION_MANUAL).toContain("SECURITY DEFINER");
    expect(MIGRACION_MANUAL).toContain("SET search_path = pg_catalog, public");
    expect(MIGRACION_MANUAL).toContain("NOTIFY pgrst, 'reload schema';");
  });

  it("no contiene secretos ni DDL/DML destructivo de datos productivos", () => {
    expect(MIGRACION_MANUAL).not.toMatch(/(eyJ[A-Za-z0-9._-]+|sbp_[A-Za-z0-9_-]+|sk-[A-Za-z0-9]{20,})/);
    expect(MIGRACION_MANUAL).not.toMatch(/\bDROP\s+(TABLE|SCHEMA|DATABASE)\b/i);
    expect(MIGRACION_MANUAL).not.toMatch(/\bTRUNCATE\b/i);
    expect(MIGRACION_MANUAL).not.toMatch(/\bALTER\s+TABLE\b[^;]*\bDROP\s+COLUMN\b/i);
    expect(MIGRACION_MANUAL).not.toMatch(/\bDELETE\s+FROM\b/i);
    expect(MIGRACION_MANUAL).not.toMatch(/\bINSERT\s+INTO\s+public\.tickets\b/i);
  });
});

describe("Fase 4.32 — canales, rol y sanitización en frontend y copiloto", () => {
  it("expone el catálogo oficial Fase 4.40 con etiquetas en español", () => {
    expect(INTERACTION_CHANNEL_OPTIONS.map((o) => o.value)).toEqual([
      "email",
      "phone",
      "manual",
      "in_person",
      "whatsapp",
    ]);
    expect(INTERACTION_CHANNEL_OPTIONS.map((o) => o.label)).toEqual([
      "Correo",
      "Llamada",
      "Manual",
      "Presencial",
      "WhatsApp",
    ]);
    expect(INTERACTION_ROLE_OPTIONS.map((o) => o.value)).toEqual([
      "customer",
      "agent",
      "internal",
    ]);
    const canales: CanalInteraccion[] = ["email", "phone", "manual", "in_person", "whatsapp"];
    for (const canal of canales) {
      expect(CHANNEL_LABEL[canal]).toBeTruthy();
    }
    expect(CHANNEL_LABEL.whatsapp).toBe("WhatsApp");
    expect(CHANNEL_LABEL.in_person).toBe("Presencial");
    // Los valores históricos siguen teniendo etiqueta de lectura.
    expect(CHANNEL_LABEL.ticket_comment).toBeTruthy();
    expect(CHANNEL_LABEL.other).toBeTruthy();
  });

  it("el formulario de creación permite declarar canal y rol sin romper el alta existente", () => {
    expect(CREAR_TICKET).toContain("INTERACTION_CHANNEL_OPTIONS");
    expect(CREAR_TICKET).toContain("INTERACTION_ROLE_OPTIONS");
    expect(CREAR_TICKET).toContain('interaction_channel: ""');
    expect(CREAR_TICKET).toContain('interaction_role: ""');
    expect(CREAR_TICKET).toContain("interaction_channel: formData.interaction_channel || null");
    expect(CREAR_TICKET).toContain("interaction_role: formData.interaction_role || null");
    expect(CREAR_TICKET).toContain("Sin clasificar");
    expect(CREAR_TICKET).toContain("No especificado");
    // Los campos existentes siguen siendo los únicos obligatorios.
    expect(CREAR_TICKET).not.toMatch(/!formData\.interaction_(?:channel|role)/);
  });

  it("los filtros y el copiloto usan el catálogo oficial Fase 4.40", () => {
    expect(FILTROS).toContain("CANAL_OPTIONS");
    expect(FILTROS).not.toContain("ticket_comment");
    expect(COPILOTO).toContain("CANALES_OFICIALES");
  });

  it("prepararAnalisisComunicacion acepta los canales oficiales y mantiene la privacidad fail-closed", () => {
    for (const channel of ["email", "phone", "manual", "in_person", "whatsapp"]) {
      const preparado = prepararAnalisisComunicacion({
        role: "customer",
        channel,
        ticketStatus: "abierto",
        categoryName: "Soporte",
        content: "El cliente reporta que no puede acceder al sistema desde ayer.",
      });
      expect(preparado.ok).toBe(true);
      if (preparado.ok) {
        expect(preparado.mensajes[1].content).toContain(`Canal (dato): ${channel}`);
        expect(preparado.mensajes[1].content).toContain("<<<CONTENIDO_NO_CONFIABLE>>>");
      }
    }

    const sensible = prepararAnalisisComunicacion({
      role: "customer",
      channel: "whatsapp",
      ticketStatus: "abierto",
      categoryName: "Soporte",
      content: "Mi RFC es pendiente de captura",
    });
    expect(sensible.ok).toBe(false);
    if (!sensible.ok) {
      expect(sensible.codigo).toBe("residuo_sensible_detectado");
    }
  });

  it("el procesador mantiene la guarda de contenido vacío/corto antes del proveedor", () => {
    expect(PROCESADOR).toContain("preparado.contenidoSanitizado.length < 2");
    expect(PROCESADOR).toContain("Contenido vacío o demasiado corto para analizar");
    expect(PROCESADOR).toContain("ErrorExclusionPrivacidad");
  });
});
