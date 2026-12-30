import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  construirContextoCopilot,
  construirMensajeUsuarioCopiloto,
  construirRespuestaCopilotoSinIA,
  ErrorSanitizacionIA,
  sanitizarRespuestaCopilotoIA,
} from "../supabase/functions/_shared/customer-experience.ts";

const PERIODO = {
  from: "2026-12-01T00:00:00.000Z",
  to: "2026-12-29T23:59:59.999Z",
};

const OVERVIEW_SINTETICO = {
  coverage: {
    customer: { eligible: 10, analyzed: 8, coverage_pct: 80 },
    agent: { eligible: 4, analyzed: 4, coverage_pct: 100 },
  },
  customer_sentiment: {
    analyzed: 8,
    distribution: {
      positive: 2,
      neutral: 3,
      negative: 2,
      mixed: 1,
      undetermined: 0,
    },
    avg_sentiment_score: 58.5,
    high_frustration: 2,
  },
  experience: {
    risky_tickets: 3,
    clients_at_risk: 2,
    closed_without_confirmation: 1,
    unanswered_conversations: 2,
    tickets_with_evolution: 2,
    tickets_improving: 1,
    tickets_deteriorating: 1,
    alerts_new: 2,
    alerts_open: 3,
  },
};

describe("construirRespuestaCopilotoSinIA", () => {
  it("resume métricas deterministas sin marcar la respuesta como generada por IA", () => {
    const respuesta = construirRespuestaCopilotoSinIA({
      periodo: PERIODO,
      overview: OVERVIEW_SINTETICO,
      ticketsRiesgo: [
        {
          ticket_id: "t1",
          ticket_number: "TCK-000001",
          risk_level: "critical",
          ticket_status: "abierto",
          risk_reasons: ["Frustración alta"],
        },
        {
          ticket_id: "t2",
          ticket_number: "TCK-000002",
          risk_level: "high",
          ticket_status: "abierto",
          risk_reasons: ["Sentimiento negativo"],
        },
      ],
      alertas: [
        { id: "a1", ticket_id: "t1", status: "new", severity: "critical" },
        { id: "a2", ticket_id: "t2", status: "resolved", severity: "medium" },
      ],
      evidencia: [
        {
          tipo: "ticket",
          id: "t1",
          referencia: "TCK-000001",
          detalle: "Frustración alta",
        },
      ],
    });

    expect(respuesta.respondido_por_ia).toBe(false);
    expect(respuesta.periodo).toEqual(PERIODO);
    expect(respuesta.registros_utilizados).toEqual({
      interacciones_elegibles: 14,
      interacciones_analizadas: 12,
      cobertura_cliente_pct: 80,
      cobertura_agente_pct: 100,
      tickets_riesgo_mostrados: 2,
      alertas_mostradas: 2,
      analisis_undetermined_cliente: 0,
      analisis_undetermined_agente: null,
      analisis_undetermined_total: null,
      analisis_insufficient_evidence_cliente: null,
      analisis_insufficient_evidence_agente: null,
      analisis_insufficient_evidence_total: null,
    });
    expect(respuesta.respuesta).toContain("12 de 14 interacciones elegibles analizadas");
    expect(respuesta.respuesta).toContain("cliente 8/10");
    expect(respuesta.respuesta).toContain("agente 4/4");
    expect(respuesta.respuesta).toContain("Tickets en riesgo mostrados: TCK-000001, TCK-000002.");
    expect(respuesta.respuesta).toContain("Alertas mostradas: 2; abiertas en el feed: 1.");
    expect(respuesta.evidencia).toHaveLength(1);
    expect(respuesta.limitaciones[0]).toContain("IA de experiencia deshabilitada");
    expect(respuesta.limitaciones.some((l) => l.includes("Cobertura parcial"))).toBe(true);
  });

  it("no reporta cobertura parcial cuando ambos roles tienen 100% y no hay datos en riesgo", () => {
    const respuesta = construirRespuestaCopilotoSinIA({
      periodo: PERIODO,
      overview: {
        coverage: {
          customer: { eligible: 1, analyzed: 1, coverage_pct: 100 },
          agent: { eligible: 1, analyzed: 1, coverage_pct: 100 },
        },
        customer_sentiment: {
          analyzed: 1,
          distribution: { positive: 1, neutral: 0, negative: 0, mixed: 0, undetermined: 0 },
          high_frustration: 0,
        },
        experience: {
          risky_tickets: 0,
          clients_at_risk: 0,
          tickets_deteriorating: 0,
          unanswered_conversations: 0,
        },
      },
      ticketsRiesgo: [],
      alertas: [],
      evidencia: [],
    });

    expect(respuesta.respuesta).toContain("2 de 2 interacciones elegibles analizadas");
    expect(respuesta.respuesta).not.toContain("Tickets en riesgo mostrados");
    expect(respuesta.limitaciones.filter((l) => l.includes("Cobertura parcial"))).toHaveLength(0);
    expect(respuesta.evidencia).toEqual([]);
  });

  it("tolera métricas ausentes o no numéricas sin inventar valores", () => {
    const respuesta = construirRespuestaCopilotoSinIA({
      periodo: PERIODO,
      overview: {},
      ticketsRiesgo: [],
      alertas: [],
      evidencia: [],
    });

    expect(respuesta.registros_utilizados.interacciones_elegibles).toBe(0);
    expect(respuesta.registros_utilizados.interacciones_analizadas).toBe(0);
    expect(respuesta.registros_utilizados.cobertura_cliente_pct).toBeNull();
    expect(respuesta.registros_utilizados.analisis_undetermined_cliente).toBeNull();
    expect(respuesta.registros_utilizados.analisis_undetermined_agente).toBeNull();
    expect(respuesta.registros_utilizados.analisis_undetermined_total).toBeNull();
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_cliente).toBeNull();
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_agente).toBeNull();
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_total).toBeNull();
    expect(respuesta.respuesta).toContain("0 de 0 interacciones elegibles analizadas");
    expect(respuesta.respuesta).toContain(
      "Análisis con sentimiento undetermined: cliente no disponible, agente no disponible, total no disponible.",
    );
    expect(respuesta.respuesta).toContain(
      "Análisis con insufficient_evidence=true: cliente no disponible, agente no disponible, total no disponible.",
    );
    expect(respuesta.limitaciones.join(" ")).toContain(
      "undetermined por agente no está disponible",
    );
    expect(respuesta.limitaciones.join(" ")).toContain(
      "insufficient_evidence no está disponible para todos los roles",
    );
    expect(respuesta.respuesta).not.toContain("NaN");
    expect(respuesta.respuesta).not.toContain("undefined");
  });

  it("advierte muestra pequeña, cobertura baja, concentración no verificable y falta de etiquetas humanas", () => {
    const respuesta = construirRespuestaCopilotoSinIA({
      periodo: PERIODO,
      overview: {
        coverage: {
          customer: { eligible: 8, analyzed: 4, insufficient_evidence: 0, coverage_pct: 50 },
          agent: { eligible: 9, analyzed: 3, insufficient_evidence: 1, coverage_pct: 33.3 },
        },
        customer_sentiment: {
          analyzed: 4,
          distribution: { positive: 1, neutral: 3, negative: 0, mixed: 0, undetermined: 0 },
          high_frustration: 0,
        },
        experience: {
          risky_tickets: 0,
          clients_at_risk: 0,
          tickets_deteriorating: 0,
          unanswered_conversations: 0,
        },
      },
      ticketsRiesgo: [],
      alertas: [],
      evidencia: [],
    });

    const limitaciones = respuesta.limitaciones.join(" ");
    expect(respuesta.respondido_por_ia).toBe(false);
    expect(respuesta.registros_utilizados.interacciones_analizadas).toBe(7);
    expect(limitaciones).toContain("Muestra insuficiente o pequeña (7 análisis)");
    expect(limitaciones).toContain("Cobertura baja (cliente 50%, agente 33.3%)");
    expect(limitaciones).toContain("No se dispone de conteo de tickets independientes");
    expect(limitaciones).toContain("no puede descartarse concentración de la muestra");
    expect(limitaciones).toContain("confusión entre rol y canal");
    expect(limitaciones).toContain("No existen etiquetas humanas de referencia");
    expect(limitaciones).not.toContain("NaN");
    expect(limitaciones).not.toContain("undefined");
  });

  it("advierte cuando un rol tiene elegibles pero ningún análisis", () => {
    const respuesta = construirRespuestaCopilotoSinIA({
      periodo: PERIODO,
      overview: {
        coverage: {
          customer: { eligible: 4, analyzed: 0, insufficient_evidence: 0, coverage_pct: 0 },
          agent: { eligible: 3, analyzed: 1, insufficient_evidence: 0, coverage_pct: 33.3 },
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

    const limitaciones = respuesta.limitaciones.join(" ");
    expect(limitaciones).toContain("Sin análisis de cliente en el periodo/filtros");
    expect(limitaciones).not.toContain("Sin análisis de agente en el periodo/filtros");
    expect(limitaciones).toContain("Muestra insuficiente o pequeña (1 análisis)");
    expect(limitaciones).toContain("Cobertura baja (cliente 0%, agente 33.3%)");
  });

  it("no muestra advertencia de muestra pequeña ni de cobertura baja cuando el volumen y la cobertura son suficientes", () => {
    const respuesta = construirRespuestaCopilotoSinIA({
      periodo: PERIODO,
      overview: {
        coverage: {
          customer: { eligible: 12, analyzed: 12, insufficient_evidence: 0, coverage_pct: 100 },
          agent: { eligible: 13, analyzed: 13, insufficient_evidence: 0, coverage_pct: 100 },
        },
        customer_sentiment: {
          analyzed: 12,
          distribution: { positive: 4, neutral: 5, negative: 3, mixed: 0, undetermined: 0 },
          high_frustration: 1,
        },
        experience: {
          risky_tickets: 1,
          clients_at_risk: 1,
          tickets_deteriorating: 0,
          unanswered_conversations: 0,
        },
      },
      ticketsRiesgo: [],
      alertas: [],
      evidencia: [],
    });

    const limitaciones = respuesta.limitaciones.join(" ");
    expect(limitaciones).not.toContain("Muestra insuficiente o pequeña");
    expect(limitaciones).not.toContain("Cobertura parcial");
    expect(limitaciones).not.toContain("Cobertura baja");
    expect(limitaciones).not.toContain("Sin análisis de cliente");
    expect(limitaciones).not.toContain("Sin análisis de agente");
    expect(limitaciones).toContain("No se dispone de conteo de tickets independientes");
    expect(limitaciones).toContain("No existen etiquetas humanas de referencia");
  });

  it("cuenta undetermined e insufficient_evidence por rol y total sin confundirlos", () => {
    const respuesta = construirRespuestaCopilotoSinIA({
      periodo: PERIODO,
      overview: {
        coverage: {
          customer: { eligible: 8, analyzed: 4, insufficient_evidence: 1, coverage_pct: 50 },
          agent: { eligible: 9, analyzed: 3, insufficient_evidence: 1, coverage_pct: 33.3 },
        },
        customer_sentiment: {
          analyzed: 4,
          distribution: { positive: 0, neutral: 2, negative: 1, mixed: 0, undetermined: 1 },
          high_frustration: 0,
        },
        experience: {
          risky_tickets: 0,
          clients_at_risk: 0,
          tickets_deteriorating: 0,
          unanswered_conversations: 0,
        },
      },
      ticketsRiesgo: [],
      alertas: [],
      evidencia: [],
    });

    expect(respuesta.registros_utilizados.analisis_undetermined_cliente).toBe(1);
    expect(respuesta.registros_utilizados.analisis_undetermined_agente).toBeNull();
    expect(respuesta.registros_utilizados.analisis_undetermined_total).toBeNull();
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_cliente).toBe(1);
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_agente).toBe(1);
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_total).toBe(2);
    expect(respuesta.respuesta).toContain(
      "Análisis con sentimiento undetermined: cliente 1, agente no disponible, total no disponible.",
    );
    expect(respuesta.respuesta).toContain(
      "Análisis con insufficient_evidence=true: cliente 1, agente 1, total 2.",
    );
    expect(respuesta.respuesta).toContain("Undetermined no equivale a insufficient_evidence.");
    expect(respuesta.limitaciones.join(" ")).toContain("Muestra insuficiente o pequeña (7 análisis)");
    expect(respuesta.limitaciones.join(" ")).toContain(
      "undetermined por agente no está disponible",
    );
  });

  it("cuenta un análisis que cumple undetermined e insufficient_evidence sin asumirlos equivalentes", () => {
    const respuesta = construirRespuestaCopilotoSinIA({
      periodo: PERIODO,
      overview: {
        coverage: {
          customer: { eligible: 1, analyzed: 1, insufficient_evidence: 1, coverage_pct: 100 },
          agent: { eligible: 1, analyzed: 1, insufficient_evidence: 0, coverage_pct: 100 },
        },
        customer_sentiment: {
          analyzed: 1,
          distribution: { positive: 0, neutral: 0, negative: 0, mixed: 0, undetermined: 1 },
          high_frustration: 0,
        },
        experience: {},
      },
      ticketsRiesgo: [],
      alertas: [],
      evidencia: [],
    });

    expect(respuesta.registros_utilizados.analisis_undetermined_cliente).toBe(1);
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_cliente).toBe(1);
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_agente).toBe(0);
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_total).toBe(1);
    expect(respuesta.respuesta).toContain(
      "Análisis con sentimiento undetermined: cliente 1, agente no disponible, total no disponible.",
    );
    expect(respuesta.respuesta).toContain(
      "Análisis con insufficient_evidence=true: cliente 1, agente 0, total 1.",
    );
    expect(respuesta.respuesta).toContain("Undetermined no equivale a insufficient_evidence.");
  });

  it("no convierte interacciones sin análisis en undetermined ni en insufficient_evidence", () => {
    const respuesta = construirRespuestaCopilotoSinIA({
      periodo: PERIODO,
      overview: {
        coverage: {
          customer: { eligible: 5, analyzed: 0, insufficient_evidence: 0, coverage_pct: 0 },
          agent: { eligible: 4, analyzed: 0, insufficient_evidence: 0, coverage_pct: 0 },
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

    expect(respuesta.registros_utilizados.interacciones_elegibles).toBe(9);
    expect(respuesta.registros_utilizados.interacciones_analizadas).toBe(0);
    expect(respuesta.registros_utilizados.analisis_undetermined_cliente).toBe(0);
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_cliente).toBe(0);
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_agente).toBe(0);
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_total).toBe(0);
    expect(respuesta.respuesta).toContain("0 de 9 interacciones elegibles analizadas");
    expect(respuesta.respuesta).toContain(
      "Análisis con sentimiento undetermined: cliente 0, agente no disponible, total no disponible.",
    );
    expect(respuesta.respuesta).toContain(
      "Análisis con insufficient_evidence=true: cliente 0, agente 0, total 0.",
    );
  });

  it("cuenta cero cuando los análisis existen y ninguno cumple las condiciones", () => {
    const respuesta = construirRespuestaCopilotoSinIA({
      periodo: PERIODO,
      overview: {
        coverage: {
          customer: { eligible: 4, analyzed: 2, insufficient_evidence: 0, coverage_pct: 50 },
          agent: { eligible: 3, analyzed: 2, insufficient_evidence: 0, coverage_pct: 66.7 },
        },
        customer_sentiment: {
          analyzed: 2,
          distribution: { positive: 1, neutral: 1, negative: 0, mixed: 0, undetermined: 0 },
          high_frustration: 0,
        },
        experience: {},
      },
      ticketsRiesgo: [],
      alertas: [],
      evidencia: [],
    });

    expect(respuesta.registros_utilizados.analisis_undetermined_cliente).toBe(0);
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_cliente).toBe(0);
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_agente).toBe(0);
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_total).toBe(0);
    expect(respuesta.respuesta).toContain(
      "Análisis con insufficient_evidence=true: cliente 0, agente 0, total 0.",
    );
    expect(respuesta.respuesta).toContain(
      "Análisis con sentimiento undetermined: cliente 0, agente no disponible, total no disponible.",
    );
  });

  it("trata datos nulos, no numéricos o inconsistentes como no disponibles sin duplicar", () => {
    const respuesta = construirRespuestaCopilotoSinIA({
      periodo: PERIODO,
      overview: {
        coverage: {
          customer: {
            eligible: 5,
            analyzed: 2,
            insufficient_evidence: null,
            coverage_pct: 40,
          },
          agent: {
            eligible: 4,
            analyzed: 2,
            insufficient_evidence: 3,
            coverage_pct: 50,
          },
        },
        customer_sentiment: {
          analyzed: 2,
          distribution: { positive: 1, neutral: 0, negative: 0, mixed: 0, undetermined: 3 },
          high_frustration: 0,
        },
        experience: {},
      },
      ticketsRiesgo: [],
      alertas: [],
      evidencia: [],
    });

    expect(respuesta.registros_utilizados.analisis_undetermined_cliente).toBeNull();
    expect(respuesta.registros_utilizados.analisis_undetermined_agente).toBeNull();
    expect(respuesta.registros_utilizados.analisis_undetermined_total).toBeNull();
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_cliente).toBeNull();
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_agente).toBeNull();
    expect(respuesta.registros_utilizados.analisis_insufficient_evidence_total).toBeNull();
    expect(respuesta.respuesta).toContain(
      "Análisis con sentimiento undetermined: cliente no disponible, agente no disponible, total no disponible.",
    );
    expect(respuesta.respuesta).toContain(
      "Análisis con insufficient_evidence=true: cliente no disponible, agente no disponible, total no disponible.",
    );
    expect(respuesta.respuesta).not.toContain("NaN");
    expect(respuesta.respuesta).not.toContain("undefined");
  });

  it("mantiene IA deshabilitada, no llama al proveedor y conserva advertencias de muestra pequeña", () => {
    const fetchSpy = vi.fn(() => {
      throw new Error("No debe llamarse a fetch");
    });
    vi.stubGlobal("fetch", fetchSpy);
    try {
      const respuesta = construirRespuestaCopilotoSinIA({
        periodo: PERIODO,
        overview: {
          coverage: {
            customer: { eligible: 2, analyzed: 1, insufficient_evidence: 0, coverage_pct: 50 },
            agent: { eligible: 2, analyzed: 1, insufficient_evidence: 0, coverage_pct: 50 },
          },
          customer_sentiment: {
            analyzed: 1,
            distribution: { positive: 0, neutral: 1, negative: 0, mixed: 0, undetermined: 0 },
            high_frustration: 0,
          },
          experience: {},
        },
        ticketsRiesgo: [],
        alertas: [],
        evidencia: [],
      });

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(respuesta.respondido_por_ia).toBe(false);
      expect(respuesta.limitaciones[0]).toContain("IA de experiencia deshabilitada");
      expect(respuesta.limitaciones.join(" ")).toContain("Muestra insuficiente o pequeña (2 análisis)");
      expect(respuesta.registros_utilizados.analisis_insufficient_evidence_total).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("Fase 4.19 — privacidad del Intelligence Copilot de extremo a extremo", () => {
  const FUENTE_COPILOTO = readFileSync(
    join(process.cwd(), "supabase/functions/intelligence-copilot/index.ts"),
    "utf-8",
  );

  it("sanitiza el contexto antes del proveedor y bloquea contextos y preguntas inseguras", () => {
    const contexto = construirContextoCopilot({
      periodo: PERIODO,
      filtros: { canal: "email", sentimiento: "negative", riesgo: "high" },
      overview: {
        coverage: { customer: { eligible: 8, analyzed: 4, coverage_pct: 50 } },
        metricas_tecnicas: 12,
      },
      tendencias: [{ bucket: "2026-12-28", analyzed_customer: 4 }],
      ticketsRiesgo: [
        {
          ticket_number: "TCK-900001",
          ticket_status: "abierto",
          risk_level: "high",
          risk_reasons: [
            "De: Zxqv",
            "referencia 123456789",
            "contacto bre***@ejemplo.invalid",
          ],
          unanswered: true,
          communication_gap: false,
          customer_interactions: 3,
          analyzed_customer: 2,
        },
      ],
      alertas: [
        {
          alert_type: "negative_sentiment",
          severity: "high",
          status: "new",
          created_at: "2026-12-29T09:00:00.000Z",
        },
      ],
    });
    const serializado = JSON.stringify(contexto);
    for (const sensible of ["Zxqv", "123456789", "bre***", "ejemplo.invalid"]) {
      expect(serializado).not.toContain(sensible);
    }
    expect(serializado).toContain("TCK-900001");
    expect(serializado).toContain("[NOMBRE]");
    expect(serializado).toContain("[TELEFONO]");
    expect(serializado).toContain("[CORREO]");
    expect(serializado).toContain('"metricas_tecnicas":12');

    const mensaje = construirMensajeUsuarioCopiloto(
      "¿Qué pasa con el correo brenda@ejemplo.invalid y el teléfono +52 55 0000 0000?",
      {
        metrica: 12,
        ticket_number: "TCK-900001",
        nota: "Remitente: brenda.salgado",
      },
    );
    expect(mensaje.ok).toBe(true);
    if (!mensaje.ok) return;
    for (const sensible of [
      "brenda@ejemplo.invalid",
      "0000 0000",
      "brenda.salgado",
    ]) {
      expect(mensaje.contenido).not.toContain(sensible);
    }
    expect(mensaje.contenido).toContain('"metrica":12');
    expect(mensaje.contenido).toContain('"ticket_number":"TCK-900001"');
    expect(mensaje.contenido).toContain("[CORREO]");
    expect(mensaje.contenido).toContain("[TELEFONO]");
    expect(mensaje.contenido).toContain("[NOMBRE]");

    expect(
      construirMensajeUsuarioCopiloto("Mi RFC es pendiente de captura", { metrica: 1 }),
    ).toEqual({ ok: false, codigo: "residuo_sensible_detectado" });

    expect(() =>
      construirContextoCopilot({
        periodo: PERIODO,
        filtros: { canal: null, sentimiento: null, riesgo: null },
        overview: {},
        tendencias: [],
        ticketsRiesgo: [{ ticket_number: "TCK-900001", risk_reasons: ["ZXQV reportó la falla"] }],
        alertas: [],
      }),
    ).toThrow(ErrorSanitizacionIA);
    try {
      construirContextoCopilot({
        periodo: PERIODO,
        filtros: { canal: null, sentimiento: null, riesgo: null },
        overview: {},
        tendencias: [],
        ticketsRiesgo: [{ ticket_number: "TCK-900001", risk_reasons: ["ZXQV reportó la falla"] }],
        alertas: [],
      });
    } catch (error) {
      expect(error).toBeInstanceOf(ErrorSanitizacionIA);
      if (error instanceof ErrorSanitizacionIA) {
        expect(error.codigo).toBe("residuo_sensible_detectado");
        expect(error.message).not.toContain("ZXQV");
      }
    }
  });

  it("sanitiza respuestas del proveedor y bloquea respuestas inseguras sin devolver parciales", () => {
    const segura = sanitizarRespuestaCopilotoIA(
      "HECHO: El ticket TCK-900001 tiene 4 interacciones analizadas (50%). " +
        "De: Zxqv; referencia 123456789; contacto bre***@ejemplo.invalid.",
    );
    expect(segura.ok).toBe(true);
    if (!segura.ok) return;
    for (const sensible of ["Zxqv", "123456789", "bre***", "ejemplo.invalid"]) {
      expect(segura.texto).not.toContain(sensible);
    }
    for (const esperado of ["TCK-900001", "4 interacciones", "50%", "[NOMBRE]", "[TELEFONO]", "[CORREO]"]) {
      expect(segura.texto).toContain(esperado);
    }

    const insegura = sanitizarRespuestaCopilotoIA(
      "Respuesta con Mi RFC es pendiente de captura y contenido parcial.",
    );
    expect(insegura).toEqual({ ok: false, codigo: "residuo_sensible_detectado" });
    expect(JSON.stringify(insegura)).not.toContain("captura");
  });

  it("no expone una ruta alternativa: el proveedor se invoca después de preparar y la respuesta pasa por el sanitizador", () => {
    expect(FUENTE_COPILOTO).toContain("sanitizarRespuestaCopilotoIA");
    expect(FUENTE_COPILOTO).toContain("respuestaSegura.texto");
    expect(FUENTE_COPILOTO).not.toContain("respuesta: contenidoRespuesta");

    const preparacionContexto = FUENTE_COPILOTO.indexOf("construirContextoCopilot({");
    const preparacionMensaje = FUENTE_COPILOTO.indexOf("construirMensajeUsuarioCopiloto(");
    const bucleProveedor = FUENTE_COPILOTO.indexOf("for (const proveedorIA of proveedoresIA)");
    const llamadaProveedor = FUENTE_COPILOTO.indexOf("llamadaChatIA(proveedorIA");
    const sanitizacionSalida = FUENTE_COPILOTO.indexOf(
      "const respuestaSegura = sanitizarRespuestaCopilotoIA(contenidoRespuesta)",
    );
    const falloSalida = FUENTE_COPILOTO.indexOf("if (!respuestaSegura.ok)");
    const entrega = FUENTE_COPILOTO.indexOf("respuesta: respuestaSegura.texto");

    expect(preparacionContexto).toBeGreaterThan(-1);
    expect(preparacionMensaje).toBeGreaterThan(preparacionContexto);
    expect(bucleProveedor).toBeGreaterThan(preparacionMensaje);
    expect(llamadaProveedor).toBeGreaterThan(bucleProveedor);
    expect(sanitizacionSalida).toBeGreaterThan(llamadaProveedor);
    expect(falloSalida).toBeGreaterThan(sanitizacionSalida);
    expect(entrega).toBeGreaterThan(falloSalida);

    const iaDeshabilitada = FUENTE_COPILOTO.indexOf("if (!configIA.habilitado)");
    expect(iaDeshabilitada).toBeGreaterThan(-1);
    expect(iaDeshabilitada).toBeLessThan(bucleProveedor);
    expect(FUENTE_COPILOTO).toContain("construirRespuestaCopilotoSinIA(");
    expect(FUENTE_COPILOTO).toContain("respuesta excluida por privacidad");
    expect(FUENTE_COPILOTO).not.toMatch(/console\.(?:log|error|warn)\([^\n]*pregunta/);
  });
});
