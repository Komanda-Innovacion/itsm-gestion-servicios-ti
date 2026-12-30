import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const supabaseMocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  invoke: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: supabaseMocks.rpc,
    from: supabaseMocks.from,
    functions: { invoke: supabaseMocks.invoke },
    auth: { getUser: supabaseMocks.getUser },
  },
}));

import {
  CANALES_HISTORICOS,
  CANALES_OFICIALES,
  CANAL_HISTORICO_LABEL,
  CANAL_LABEL,
  CANAL_OPTIONS,
  etiquetaCanal,
  esCanalOficial,
} from "../src/types/channels.ts";
import {
  CHANNEL_LABEL,
  CUSTOMER_EXPERIENCE_FILTROS_INICIALES,
  type CustomerExperienceFilterState,
} from "../src/types/customerExperience.ts";
import {
  INTERACTION_CHANNEL_OPTIONS,
  INTERACTION_ROLE_OPTIONS,
  getChannelConfig,
} from "../src/types/helpdesk.ts";
import {
  customerExperienceService,
  validarCanalFiltro,
} from "../src/services/customerExperienceService.ts";
import {
  CANALES_OFICIALES as CANALES_OFICIALES_BACKEND,
  ETIQUETAS_CANAL_OFICIAL,
  MENSAJE_CANAL_INVALIDO,
  esCanalOficial as esCanalOficialBackend,
} from "../supabase/functions/_shared/canales.ts";
import {
  construirContextoCopilot,
  construirRespuestaCopilotoSinIA,
  prepararAnalisisComunicacion,
} from "../supabase/functions/_shared/customer-experience.ts";

const RAIZ = process.cwd();
const leer = (rel: string) => readFileSync(join(RAIZ, rel), "utf-8");
const MIGRACION = leer("supabase/migrations/20261230170000_normalize_channel_catalog.sql");
const COPILOTO = leer("supabase/functions/intelligence-copilot/index.ts");
const CREAR_TICKET = leer("src/components/helpdesk/CreateTicketDialog.tsx");
const FILTROS_CE = leer("src/components/intelligence-dashboard/IntelligenceFiltersPopover.tsx");
const FILTROS_TICKETS = leer("src/components/helpdesk/TicketsFilters.tsx");
const TIMELINE = leer("src/components/intelligence-dashboard/TicketSentimentTimeline.tsx");
const TICKET_INFO = leer("src/components/helpdesk/TicketInfo.tsx");
const TICKET_CRUD = leer("src/services/ticketCrudService.ts");
const SERVICE = leer("src/services/customerExperienceService.ts");
const PROCESADOR = leer("supabase/functions/process-customer-interaction/index.ts");
const SQL_BASE = leer("supabase/migrations/20261229180000_customer_experience_intelligence.sql");
const MIGRACION_SIN_COMENTARIOS = MIGRACION.replace(/--[^\n]*/g, "");
const MIGRACION_SIN_FUNCIONES = MIGRACION_SIN_COMENTARIOS.replace(
  /CREATE OR REPLACE FUNCTION[\s\S]*?\$\$;/g,
  "",
);

const FILTROS_BASE: CustomerExperienceFilterState = {
  ...CUSTOMER_EXPERIENCE_FILTROS_INICIALES,
  periodDays: 7,
};

describe("Fase 4.40 — catálogo oficial de canales", () => {
  it("define exactamente los cinco canales oficiales con etiquetas en español", () => {
    expect(CANALES_OFICIALES).toEqual(["email", "phone", "manual", "in_person", "whatsapp"]);
    expect(CANALES_OFICIALES_BACKEND).toEqual(CANALES_OFICIALES);
    expect(CANAL_LABEL).toEqual({
      email: "Correo",
      phone: "Llamada",
      manual: "Manual",
      in_person: "Presencial",
      whatsapp: "WhatsApp",
    });
    expect(ETIQUETAS_CANAL_OFICIAL).toEqual(CANAL_LABEL);
    expect(CANAL_OPTIONS.map((o) => o.label)).toEqual([
      "Correo",
      "Llamada",
      "Manual",
      "Presencial",
      "WhatsApp",
    ]);
    expect(INTERACTION_CHANNEL_OPTIONS.map((o) => o.value)).toEqual([...CANALES_OFICIALES]);
    expect(INTERACTION_CHANNEL_OPTIONS.map((o) => o.label)).toEqual([
      "Correo",
      "Llamada",
      "Manual",
      "Presencial",
      "WhatsApp",
    ]);
    expect(INTERACTION_ROLE_OPTIONS.map((o) => o.value)).toEqual(["customer", "agent", "internal"]);
  });

  it("casos 1-5: correo, llamada, manual, presencial y whatsapp son válidos y se filtran", () => {
    for (const canal of ["email", "phone", "manual", "in_person", "whatsapp"] as const) {
      expect(esCanalOficial(canal)).toBe(true);
      expect(esCanalOficialBackend(canal)).toBe(true);
      expect(validarCanalFiltro(canal)).toBe(canal);
      expect(etiquetaCanal(canal)).toBe(CANAL_LABEL[canal]);
      expect(getChannelConfig(canal).label).toBe(CANAL_LABEL[canal]);

      const contexto = construirContextoCopilot({
        periodo: { desde: "2026-12-01T00:00:00.000Z", hasta: "2026-12-29T23:59:59.999Z" },
        filtros: { canal, sentimiento: null, riesgo: null },
        overview: {},
        tendencias: [],
        ticketsRiesgo: [],
        alertas: [],
      });
      expect((contexto.filtros as { canal: string }).canal).toBe(canal);
    }
  });

  it("casos 6-8: roles customer/agent/internal independientes del canal", () => {
    for (const role of ["customer", "agent"] as const) {
      for (const channel of CANALES_OFICIALES) {
        const preparado = prepararAnalisisComunicacion({
          role,
          channel,
          ticketStatus: "abierto",
          categoryName: "Soporte",
          content: "El cliente reporta que no puede acceder al sistema desde ayer.",
        });
        expect(preparado.ok).toBe(true);
        if (preparado.ok) {
          expect(preparado.mensajes[1].content).toContain(`Canal (dato): ${channel}`);
        }
      }
    }
    // `internal` no es un rol analizable por el procesador.
    expect(() =>
      prepararAnalisisComunicacion({
        role: "internal" as never,
        channel: "manual",
        content: "Nota interna administrativa de prueba.",
      }),
    ).not.toThrow();
    expect(SQL_BASE).toContain("IF v_interaction.speaker_role NOT IN ('customer', 'agent') THEN");
    expect(MIGRACION).toContain("v_eligible boolean := p_speaker_role IN ('customer', 'agent')");
    expect(MIGRACION).toContain("WHEN EXCLUDED.speaker_role NOT IN ('customer', 'agent') THEN 'skipped'");
    expect(MIGRACION).toContain("IF p_ticket.interaction_role = 'internal' THEN\n          RETURN 'internal';");
    expect(MIGRACION).toContain("RETURN 'unknown';");
  });

  it("manual no se interpreta automáticamente como voz del cliente", () => {
    // El clasificador solo honra customer/agent con rol Y canal explícitos de staff.
    expect(MIGRACION).toContain(
      "IF p_ticket.interaction_role IN ('customer', 'agent')\n           AND p_ticket.interaction_channel IN ('email', 'phone', 'manual', 'in_person', 'whatsapp') THEN\n          RETURN p_ticket.interaction_role;",
    );
    expect(MIGRACION).not.toMatch(
      /p_ticket\.interaction_channel\s*=\s*'manual'[\s\S]{0,120}RETURN\s+'customer'/,
    );
    expect(MIGRACION).toContain("Declaración incompleta o hecha por un usuario no staff");
    // Un ticket manual sin declaración explícita de staff no se marca customer.
    expect(MIGRACION).toMatch(
      /IF p_ticket\.channel::text = 'manual' THEN[\s\S]*?IF p_ticket\.interaction_role IS NOT NULL\s+OR p_ticket\.interaction_channel IS NOT NULL THEN/,
    );
  });

  it("caso 9: registros sin canal usan null como 'todos' y nunca inventan un canal", () => {
    expect(validarCanalFiltro(null)).toBeNull();
    expect(validarCanalFiltro(undefined)).toBeNull();
    expect(validarCanalFiltro("")).toBeNull();
    expect(etiquetaCanal(null)).toBe("Sin canal");
    expect(etiquetaCanal(undefined)).toBe("Sin canal");
    // Trigger: ticket manual sin interaction_channel se documenta como `manual`.
    expect(MIGRACION).toContain("WHEN NEW.channel::text = 'manual' THEN 'manual'");
    expect(MIGRACION).toContain("ELSE 'manual'");
    expect(MIGRACION).not.toContain("THEN 'other'");
  });

  it("caso 10 y 15: compatibilidad histórica sin modificar registros existentes", () => {
    expect(CANALES_HISTORICOS).toEqual(["ticket_comment", "other"]);
    for (const histórico of CANALES_HISTORICOS) {
      expect(esCanalOficial(histórico)).toBe(false);
      expect(esCanalOficialBackend(histórico)).toBe(false);
      expect(etiquetaCanal(histórico)).toBe(CANAL_HISTORICO_LABEL[histórico]);
      expect(CHANNEL_LABEL[histórico]).toBe(CANAL_HISTORICO_LABEL[histórico]);
    }
    // El CHECK conserva valores históricos para no invalidar filas existentes.
    expect(MIGRACION).toContain("'ticket_comment', 'other'");
    expect(MIGRACION).toContain("-- Valor histórico de solo lectura/compatibilidad");
    // La captura nueva solo acepta canales oficiales.
    expect(MIGRACION).toContain(
      "IF p_channel NOT IN ('email', 'phone', 'manual', 'in_person', 'whatsapp') THEN",
    );
    expect(MIGRACION).not.toMatch(/IF p_channel NOT IN \([^)]*ticket_comment/);
    // No hay DML/backfill sobre datos históricos.
    expect(MIGRACION_SIN_FUNCIONES).not.toMatch(/\b(?:UPDATE|DELETE\s+FROM|TRUNCATE|INSERT\s+INTO)\s+public\.(?:customer_interactions|tickets|ticket_comments)\b/i);
    expect(MIGRACION_SIN_FUNCIONES).not.toMatch(/\bUPDATE\s+public\.(?:customer_interactions|tickets|ticket_comments)\b/i);
    // La definición de la función de backfill se actualiza, pero no se invoca.
    expect(MIGRACION_SIN_FUNCIONES).not.toMatch(/(?:SELECT|PERFORM)\s+public\.encolar_interacciones_historicas\s*\(/);
    // El clasificador de comentarios nuevos ya no emite ticket_comment como canal.
    const inicioComentarios = MIGRACION.indexOf(
      "CREATE OR REPLACE FUNCTION public.clasificar_comentario_interaccion(",
    );
    const finComentarios = MIGRACION.indexOf("$$;", inicioComentarios) + 3;
    const fnComentarios = MIGRACION.slice(inicioComentarios, finComentarios);
    expect(fnComentarios).not.toContain("'ticket_comment'::text");
    expect(fnComentarios).toContain("'manual'::text");
    expect(fnComentarios).toContain("'email'::text");
    // El procesador puede seguir analizando un job pendiente con canal histórico.
    const legacy = prepararAnalisisComunicacion({
      role: "agent",
      channel: "ticket_comment",
      content: "Respuesta del agente documentada con el registro histórico pendiente.",
    });
    expect(legacy.ok).toBe(true);
  });

  it("caso 11: canal inválido produce error controlado y nunca consulta sin filtro", async () => {
    for (const invalido of ["fax", "ticket_comment", "other", "telefono", "Email", "email "]) {
      expect(esCanalOficial(invalido)).toBe(false);
      expect(() => validarCanalFiltro(invalido)).toThrow("Canal inválido");
    }
    expect(MENSAJE_CANAL_INVALIDO).toContain("Canal inválido");
    expect(MENSAJE_CANAL_INVALIDO).toContain("email");
    expect(MENSAJE_CANAL_INVALIDO).toContain("phone");
    expect(MENSAJE_CANAL_INVALIDO).toContain("manual");
    expect(MENSAJE_CANAL_INVALIDO).toContain("in_person");
    expect(MENSAJE_CANAL_INVALIDO).toContain("whatsapp");
    expect(COPILOTO).toContain("return respuestaJson(400, { error: MENSAJE_CANAL_INVALIDO }, cors.cabeceras);");
    expect(COPILOTO).toContain("CANALES_OFICIALES_SET.has(canalCrudo)");
    expect(COPILOTO).not.toContain("const canal = typeof cuerpo.channel === \"string\" && CANALES.has(cuerpo.channel)");

    // El servicio no llama a RPC si el canal es inválido.
    supabaseMocks.rpc.mockReset();
    await expect(
      customerExperienceService.fetchOverview({ ...FILTROS_BASE, channel: "fax" as never }),
    ).rejects.toThrow("Canal inválido");
    expect(supabaseMocks.rpc).not.toHaveBeenCalled();
    supabaseMocks.invoke.mockReset();
    await expect(
      customerExperienceService.askCopilot("¿Resumen?", { ...FILTROS_BASE, channel: "other" as never }),
    ).rejects.toThrow("Canal inválido");
    expect(supabaseMocks.invoke).not.toHaveBeenCalled();
  });

  it("caso 12 y 13: filtros del copiloto para los cinco canales y salida sin datos", () => {
    expect(COPILOTO).toContain("CANALES_OFICIALES");
    expect(COPILOTO).toContain("p_channel: canal");
    const canalesConfig = COPILOTO.match(/const CANALES = new Set<string>\(([^)]+)\);/);
    expect(canalesConfig?.[1]).toBe("CANALES_OFICIALES");
    expect(COPILOTO).toContain('from "../_shared/canales.ts"');
    const CANALES_BACKEND_FUENTE = leer("supabase/functions/_shared/canales.ts");
    for (const canal of ["email", "phone", "manual", "in_person", "whatsapp"]) {
      expect(CANALES_BACKEND_FUENTE.includes(`"${canal}"`)).toBe(true);
    }
    const respuesta = construirRespuestaCopilotoSinIA({
      periodo: { from: "2026-12-01T00:00:00.000Z", to: "2026-12-29T23:59:59.999Z" },
      overview: {
        coverage: {
          customer: { eligible: 0, analyzed: 0, insufficient_evidence: 0, coverage_pct: null },
          agent: { eligible: 0, analyzed: 0, insufficient_evidence: 0, coverage_pct: null },
        },
        customer_sentiment: {
          analyzed: 0,
          distribution: { positive: 0, neutral: 0, negative: 0, mixed: 0, undetermined: 0 },
          high_frustration: 0,
        },
        experience: {},
      },
      ticketsRiesgo: [],
      alertas: [],
      evidencia: [],
    });
    expect(respuesta.respondido_por_ia).toBe(false);
    expect(respuesta.respuesta).toContain("0 de 0 interacciones elegibles analizadas");
    expect(respuesta.respuesta).not.toContain("NaN");
    expect(COPILOTO).toContain("if (elegibles === 0 && alertasFeed.length === 0 && ticketsRiesgo.length === 0)");
  });

  it("caso 14: conserva RLS, autorización y seguridad sin cambios", () => {
    expect(MIGRACION_SIN_FUNCIONES).not.toMatch(/\b(?:CREATE|DROP|ALTER)\s+POLICY\b/i);
    expect(MIGRACION_SIN_FUNCIONES).not.toMatch(/\b(?:ENABLE|DISABLE)\s+ROW LEVEL SECURITY\b/i);
    expect(MIGRACION_SIN_FUNCIONES).not.toMatch(/\bGRANT\s+[^;]*\bON\s+(?:TABLE\s+)?public\./i);
    expect(MIGRACION_SIN_FUNCIONES).not.toContain("DROP TABLE");
    expect(MIGRACION_SIN_FUNCIONES).not.toContain("TRUNCATE");
    expect(MIGRACION).not.toMatch(/(eyJ[A-Za-z0-9._-]+|sbp_[A-Za-z0-9_-]+|sk-[A-Za-z0-9]{20,})/);
    expect(MIGRACION_SIN_COMENTARIOS).toContain("REVOKE ALL ON FUNCTION public.registrar_customer_interaction");
    expect(MIGRACION_SIN_COMENTARIOS).toContain("FROM PUBLIC, anon, authenticated;");
    expect(MIGRACION_SIN_COMENTARIOS).toContain("SECURITY DEFINER");
    expect(MIGRACION_SIN_COMENTARIOS).toContain("SET search_path = pg_catalog, public");
    expect(COPILOTO).toContain('const ROLES_STAFF = new Set(["admin", "owner", "tecnico", "auditor"])');
    expect(COPILOTO).toContain('if (autorizacion.rol !== "authenticated" || !autorizacion.userId)');
    expect(COPILOTO).toContain("clienteConSesion(req)");
    expect(COPILOTO).not.toMatch(/cuerpo\.(userId|organization_id|tenant_id)/);
  });

  it("frontend normalizado: formularios, filtros, timeline y detalle usan el catálogo", () => {
    expect(CREAR_TICKET).toContain("INTERACTION_CHANNEL_OPTIONS");
    expect(CREAR_TICKET).toContain("Canal de atención");
    expect(CREAR_TICKET).not.toContain("Otro canal");
    expect(CREAR_TICKET).toContain("No especificado");
    expect(CREAR_TICKET).toContain("Sin clasificar");
    expect(FILTROS_CE).toContain("CANAL_OPTIONS");
    expect(FILTROS_CE).not.toContain("ticket_comment");
    expect(FILTROS_CE).not.toContain("Otro canal");
    expect(FILTROS_CE).not.toContain("Correo electrónico");
    expect(FILTROS_TICKETS).toContain("CANAL_OPTIONS");
    expect(FILTROS_TICKETS).not.toContain("Telefónico");
    expect(TIMELINE).toContain("etiquetaCanal(item.channel)");
    expect(TIMELINE).not.toContain("CHANNEL_LABEL[item.channel]");
    expect(TICKET_INFO).toContain("etiquetaCanal(canalVisible)");
    expect(TICKET_CRUD).toContain("Canal inválido");
    expect(SERVICE).toContain("validarCanalFiltro");
    expect(SERVICE).toContain("CANALES_OFICIALES.join");
  });

  it("migración nueva: posterior a 150000, idempotente y sin tocar RLS/cron/vault", () => {
    expect(MIGRACION).toContain("Fase 4.40");
    expect(MIGRACION).toContain("DROP CONSTRAINT IF EXISTS customer_interactions_channel_check");
    expect(MIGRACION).toContain("DROP CONSTRAINT IF EXISTS tickets_interaction_channel_check");
    expect(MIGRACION).toContain("CREATE OR REPLACE FUNCTION");
    expect(MIGRACION).toContain("NOTIFY pgrst, 'reload schema';");
    expect(MIGRACION_SIN_FUNCIONES).not.toMatch(/\bcron\./);
    expect(MIGRACION_SIN_FUNCIONES).not.toMatch(/\bvault\./);
    expect(MIGRACION_SIN_FUNCIONES).not.toContain("knowledge_config");
    expect(MIGRACION_SIN_COMENTARIOS).toMatch(/CREATE\s+TRIGGER\s+trg_tickets_interaccion_inicial_ins[\s\S]*?ON public\.tickets/);
    // No se altera el CHECK de speaker_role ni se amplían roles elegibles.
    expect(MIGRACION_SIN_COMENTARIOS).not.toMatch(/DROP CONSTRAINT IF EXISTS customer_interactions_speaker_role_check/);
    expect(MIGRACION_SIN_COMENTARIOS).not.toContain("'internal', 'customer'");
    expect(PROCESADOR).toContain('preparado.contenidoSanitizado.length < 2');
  });
});

describe("Fase 4.40 — filtros de servicio con canales oficiales", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    supabaseMocks.rpc.mockResolvedValue({ data: [], error: null });
    supabaseMocks.invoke.mockResolvedValue({
      data: {
        respuesta: "Resumen",
        respondido_por_ia: false,
        periodo: { from: "2026-12-01T00:00:00.000Z", to: "2026-12-01T23:59:59.999Z" },
        registros_utilizados: {
          interacciones_elegibles: 0,
          interacciones_analizadas: 0,
          cobertura_cliente_pct: null,
          cobertura_agente_pct: null,
          tickets_riesgo_mostrados: 0,
          alertas_mostradas: 0,
        },
        evidencia: [],
        limitaciones: [],
      },
      error: null,
    });
  });

  it("p_channel y channel viajan con los cinco valores oficiales", async () => {
    for (const canal of CANALES_OFICIALES) {
      await customerExperienceService.fetchOverview({ ...FILTROS_BASE, channel: canal });
      expect(supabaseMocks.rpc).toHaveBeenLastCalledWith(
        "customer_experience_overview",
        expect.objectContaining({ p_channel: canal }),
      );
      await customerExperienceService.askCopilot("¿Resumen?", { ...FILTROS_BASE, channel: canal });
      expect(supabaseMocks.invoke).toHaveBeenLastCalledWith(
        "intelligence-copilot",
        expect.objectContaining({ body: expect.objectContaining({ channel: canal }) }),
      );
    }
  });
});
