import { describe, expect, it, vi } from "vite-plus/test";
import {
  claveLogicaAnalisis,
  construirContextoCopilot,
  construirMensajeUsuarioCopiloto,
  construirMensajesAnalisis,
  ErrorSanitizacionIA,
  esAnalisisVigente,
  MARCADORES,
  prepararAnalisisComunicacion,
  requiereReprocesamiento,
  SANITIZER_VERSION,
  sanitizarEstructuraParaIA,
  sanitizarErrorParaRegistro,
  sanitizarRespuestaCopilotoIA,
  sanitizarTextoParaIA,
  VERSIONES_ACTUALES,
  validarAnalisisComunicacion,
} from "../supabase/functions/_shared/customer-experience.ts";
import { llamadaChatIA, type ConfigProveedorResuelta } from "../supabase/functions/_shared/ai-proveedores.ts";

function sanitizarOk(texto: string, maxChars?: number): string {
  const resultado = sanitizarTextoParaIA(texto, maxChars ? { maxChars } : undefined);
  expect(resultado.ok).toBe(true);
  if (!resultado.ok) throw new Error(resultado.codigo);
  return resultado.texto;
}

function textoBloqueado(texto: string, ...originales: string[]): string {
  for (const original of originales) {
    expect(texto).not.toContain(original);
  }
  return texto;
}

describe("sanitización de datos personales para proveedores IA", () => {
  it("1. enmascara correos electrónicos y correos ofuscados", () => {
    const salida = sanitizarOk(
      "Escribe a juan.perez@cliente.mx o a soporte+alertas@empresa.com.mx; también juan [at] cliente [dot] mx.",
    );
    textoBloqueado(
      salida,
      "juan.perez@cliente.mx",
      "soporte+alertas@empresa.com.mx",
      "juan [at] cliente [dot] mx",
    );
    expect(salida).toContain(MARCADORES.correo);
  });

  it("2. enmascara teléfonos nacionales e internacionales con extensiones", () => {
    const casos = [
      "+52 55 1234 5678",
      "(55) 1234-5678",
      "5512345678",
      "+1 (415) 555-2671",
      "+34 612 34 56 78",
      "55 1234 5678 ext. 123",
    ];
    for (const telefono of casos) {
      const salida = sanitizarOk(`Puedes llamarme al ${telefono} cuando estés disponible.`);
      expect(salida).toContain(MARCADORES.telefono);
      expect(salida).not.toContain(telefono);
      expect(salida).not.toMatch(/\d{4,}/);
    }
  });

  it("3. enmascara nombres y apellidos en saludos, presentaciones, honoríficos y texto corrido", () => {
    const casos = [
      "Hola Juan Pérez, necesito ayuda con la VPN.",
      "Mi nombre es María Fernanda López y reporto el incidente.",
      "Buenos días Ana, el sistema no responde.",
      "Atendido por el Lic. Roberto Díaz, favor de revisar.",
      "Carlos Ramírez reportó que el servidor no responde.",
      "Contacto: José Luis Hernández.",
      "Soy juan pérez y no puedo entrar.",
      "Mi nombre es brayan y no puedo entrar.",
      "La solicitud de Sofía está pendiente.",
    ];
    const nombres = [
      "Juan Pérez",
      "María Fernanda López",
      "Ana",
      "Roberto Díaz",
      "Carlos Ramírez",
      "José Luis Hernández",
      "juan pérez",
      "brayan",
      "Sofía",
    ];
    casos.forEach((caso, indice) => {
      const salida = sanitizarOk(caso);
      expect(salida).toContain(MARCADORES.nombre);
      expect(salida).not.toContain(nombres[indice]);
    });
  });

  it("4. enmascara direcciones físicas, colonias y códigos postales", () => {
    const casos = [
      "Juan Pérez vive en Calle Reforma 123, Col. Centro, CDMX.",
      "La visita será en Avenida Insurgentes Sur 1602, Col. Crédito Constructor, C.P. 03940.",
      "Enviar a Privada Las Flores #45, Fracc. Jardines.",
      "Domicilio: Calle 5 de Mayo 78, Centro, Puebla.",
      "Mi código postal es C.P. 06600.",
    ];
    for (const caso of casos) {
      const salida = sanitizarOk(caso);
      expect(salida).toContain(MARCADORES.direccion);
      expect(salida).not.toMatch(
        /(?:Calle|Avenida|Privada|Fracc\.|Col\.|C\.?P\.?)\s+(?:Reforma|Insurgentes|Las|5|Centro|06600|Crédito|Jardines)/i,
      );
      expect(salida).not.toContain("Col. Centro");
      expect(salida).not.toContain("03940");
      expect(salida).not.toContain("Jardines");
      expect(salida).not.toContain("Crédito Constructor");
    }
  });

  it("5. enmascara RFC y CURP con [IDENTIFICADOR]", () => {
    const salida = sanitizarOk(
      "RFC: GODE561231GR8. CURP: GODE561231HDFRRN09. Ambos son datos sintéticos.",
    );
    textoBloqueado(salida, "GODE561231GR8", "GODE561231HDFRRN09");
    expect(salida.match(new RegExp(MARCADORES.identificador.replace(/[[\]]/g, "\\$&"), "g"))?.length).toBe(2);
  });

  it("6. elimina firmas de correo y separadores de firma", () => {
    const conFirma = sanitizarOk(
      "Hola, el sistema presenta latencia desde ayer.\n\nAtentamente,\nMaría López\nGerente de Operaciones\nTel. +52 55 1234 5678\nmaria.lopez@empresa.mx",
    );
    textoBloqueado(
      conFirma,
      "María López",
      "Gerente de Operaciones",
      "1234 5678",
      "maria.lopez@empresa.mx",
    );
    expect(conFirma).toContain("latencia desde ayer");
    expect(conFirma).toContain(MARCADORES.datoSensible);

    const conDelimitador = sanitizarOk(
      "Necesito apoyo con el correo.\n--\nJuan Pérez\nSoporte Nivel 2\njuan@empresa.mx",
    );
    textoBloqueado(conDelimitador, "Juan Pérez", "Soporte Nivel 2", "juan@empresa.mx");
    expect(conDelimitador).toContain("[DATO_SENSIBLE]");
    expect(conDelimitador).toContain("Necesito apoyo con el correo");

    const sinFirmaReal = sanitizarOk(
      "Hola, necesito ayuda con el acceso.\nSaludos, necesito que me llamen hoy.",
    );
    expect(sinFirmaReal).toContain("necesito que me llamen hoy");
  });

  it("7. enmascara tokens, credenciales, URLs sensibles y claves privadas", () => {
    const salida = sanitizarOk(
      [
        "Bearer abc.def.ghi-123",
        "Authorization: Basic dXNlcjpwYXNz",
        "api_key=AKIA1234567890ABCD",
        "password: Sup3rSecreta!",
        "sk-abcdef1234567890",
        "https://app.ejemplo.mx/reset?token=abc123456789&email=juan@cliente.mx",
        "https://usuario:clave@interno.ejemplo.mx/login",
        "-----BEGIN PRIVATE KEY-----",
        "MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC",
        "-----END PRIVATE KEY-----",
      ].join("\n"),
    );
    textoBloqueado(
      salida,
      "abc.def.ghi-123",
      "Basic dXNlcjpwYXNz",
      "AKIA1234567890ABCD",
      "Sup3rSecreta!",
      "sk-abcdef1234567890",
      "abc123456789",
      "juan@cliente.mx",
      "usuario:clave",
      "MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC",
    );
    expect(salida).toContain(MARCADORES.datoSensible);
  });

  it("8. enmascara un mensaje combinado con múltiples datos personales", () => {
    const salida = sanitizarOk(
      "Hola, soy Juan Pérez. Mi correo es juan.perez@cliente.mx, teléfono +52 55 1234 5678, RFC GODE561231GR8, CURP GODE561231HDFRRN09. Vivo en Calle Reforma 123, Col. Centro, CDMX. Envié el token sk-abcdef1234567890 al portal.",
    );
    textoBloqueado(
      salida,
      "Juan Pérez",
      "juan.perez@cliente.mx",
      "1234 5678",
      "GODE561231GR8",
      "GODE561231HDFRRN09",
      "Calle Reforma 123",
      "Col. Centro",
      "sk-abcdef1234567890",
    );
    expect(salida).toContain("[NOMBRE]");
    expect(salida).toContain("[CORREO]");
    expect(salida).toContain("[TELEFONO]");
    expect(salida).toContain("[IDENTIFICADOR]");
    expect(salida).toContain("[DIRECCION]");
    expect(salida).toContain("[DATO_SENSIBLE]");
  });

  it("9. conserva información técnica legítima sin enmascararla", () => {
    const entrada =
      "No puedo acceder a Windows Server mediante VPN; aparece el error 500 en el módulo de facturación. El ticket TCK-900001 sigue abierto y la IP 192.168.1.10 no responde. Revisé el archivo /var/log/app.log el 2026-12-29.";
    const salida = sanitizarOk(entrada);
    expect(salida).toContain("Windows Server");
    expect(salida).toContain("VPN");
    expect(salida).toContain("error 500");
    expect(salida).toContain("módulo de facturación");
    expect(salida).toContain("TCK-900001");
    expect(salida).toContain("192.168.1.10");
    expect(salida).toContain("/var/log/app.log");
    expect(salida).toContain("2026-12-29");
    expect(salida).not.toContain("[NOMBRE]");

    const tecnico = sanitizarOk(
      "Reinicié Active Directory y revisé SQL Server; el riesgo alto y el sentimiento negativo siguen en el reporte.",
    );
    expect(tecnico).toContain("Reinicié Active Directory");
    expect(tecnico).toContain("SQL Server");
    expect(tecnico).toContain("riesgo alto");
    expect(tecnico).toContain("sentimiento negativo");
  });

  it("10. controla falsos positivos en saludos, marcas, productos y fechas", () => {
    const entrada =
      "Buenos días, el equipo de Soporte Técnico revisó Microsoft Teams, Office 365, Google Chrome, SQL Server y Active Directory. La fecha 29/12/2026 y la versión 1.2.3.4 son correctas.";
    const salida = sanitizarOk(entrada);
    expect(salida).toBe(entrada);
    expect(salida).not.toContain("[NOMBRE]");
    expect(salida).not.toContain("[TELEFONO]");
    expect(salida).not.toContain("[DIRECCION]");

    const nombresCompuestos = sanitizarOk("María de la Cruz Pérez reportó el problema.");
    expect(nombresCompuestos).not.toContain("María");
    expect(nombresCompuestos).not.toContain("Cruz");
    expect(nombresCompuestos).not.toContain("Pérez");
    expect(nombresCompuestos).toContain(MARCADORES.nombre);

    const direccionCompleta = sanitizarOk("Calle 5 de Mayo 78, Centro, Puebla.");
    expect(direccionCompleta).toBe("[DIRECCION].");

    const credencialNatural = sanitizarOk("Mi contraseña es MiClave123.");
    expect(credencialNatural).not.toContain("MiClave123");
    expect(credencialNatural).toContain(MARCADORES.datoSensible);
  });

  it("11. falla cerrado ante entrada inválida y errores del sanitizador", () => {
    const invalida = sanitizarTextoParaIA(undefined as unknown as string);
    expect(invalida).toEqual({ ok: false, codigo: "entrada_invalida" });

    const maxInvalido = sanitizarTextoParaIA("contenido técnico", { maxChars: -1 });
    expect(maxInvalido.ok).toBe(false);
    if (!maxInvalido.ok) expect(maxInvalido.codigo).toBe("entrada_invalida");

    const estructuraProfunda: Record<string, unknown> = {};
    let actual: Record<string, unknown> = estructuraProfunda;
    for (let i = 0; i < 20; i++) {
      const siguiente: Record<string, unknown> = {};
      actual.siguiente = siguiente;
      actual = siguiente;
    }
    const estructura = sanitizarEstructuraParaIA(estructuraProfunda);
    expect(estructura.ok).toBe(false);
    if (!estructura.ok) expect(estructura.codigo).toBe("error_interno_sanitizacion");

    const preparadoInvalido = prepararAnalisisComunicacion({
      role: "customer",
      channel: "ticket_comment",
      content: undefined as unknown as string,
    });
    expect(preparadoInvalido.ok).toBe(false);
    if (!preparadoInvalido.ok) expect(preparadoInvalido.codigo).toBe("entrada_invalida");

    const mensajeCopilotoInvalido = construirMensajeUsuarioCopiloto(
      undefined as unknown as string,
      {},
    );
    expect(mensajeCopilotoInvalido.ok).toBe(false);

    expect(() =>
      construirMensajesAnalisis({
        role: "agent",
        channel: "ticket_comment",
        content: undefined as unknown as string,
      }),
    ).toThrow(ErrorSanitizacionIA);
    try {
      construirMensajesAnalisis({
        role: "agent",
        channel: "ticket_comment",
        content: undefined as unknown as string,
      });
    } catch (error) {
      expect(error instanceof ErrorSanitizacionIA).toBe(true);
      if (error instanceof ErrorSanitizacionIA) {
        expect(error.message).toBe("excluido_por_privacidad:entrada_invalida");
        expect(error.codigo).toBe("entrada_invalida");
      }
    }
  });

  it("12. reintentos y reprocesamiento producen el mismo texto sanitizado y sin original", () => {
    const entrada =
      "Hola Juan Pérez, escribe a juan.perez@cliente.mx o llama al +52 55 1234 5678. RFC GODE561231GR8.";
    const primera = sanitizarOk(entrada);
    const segunda = sanitizarOk(entrada);
    const tercera = sanitizarOk(segunda);
    expect(segunda).toBe(primera);
    expect(tercera).toContain(MARCADORES.nombre);
    expect(tercera).not.toContain("Juan Pérez");
    expect(tercera).not.toContain("juan.perez@cliente.mx");
    expect(tercera).not.toContain("1234 5678");
    expect(tercera).not.toContain("GODE561231GR8");
  });

  it("13. el proveedor nunca recibe el texto original (análisis cliente/agente)", async () => {
    const original =
      "Soy Juan Pérez, mi correo juan.perez@cliente.mx y teléfono +52 55 1234 5678. Vivo en Calle Reforma 123, Col. Centro, CDMX.";
    const preparado = prepararAnalisisComunicacion({
      role: "customer",
      channel: "email",
      ticketStatus: "abierto",
      categoryName: "Soporte juan.perez@cliente.mx",
      content: original,
    });
    expect(preparado.ok).toBe(true);
    if (!preparado.ok) return;

    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: { content: JSON.stringify({ ok: true }) },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const cfg: ConfigProveedorResuelta = {
      proveedor: "openai",
      modelo: "modelo-prueba",
      apiKey: "clave-prueba",
      baseUrl: "https://proveedor.invalid/v1",
      origenApiKey: "configuracion",
    };
    await llamadaChatIA(cfg, preparado.mensajes, { maxTokens: 50, temperature: 0 });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const cuerpo = String(init.body);
    textoBloqueado(
      cuerpo,
      "Juan Pérez",
      "juan.perez@cliente.mx",
      "1234 5678",
      "Calle Reforma 123",
      "Col. Centro",
    );
    expect(cuerpo).toContain("[NOMBRE]");
    expect(cuerpo).toContain("[CORREO]");
    expect(cuerpo).toContain("[TELEFONO]");
    expect(cuerpo).toContain("[DIRECCION]");
    // El proveedor tampoco recibe el título del ticket (no existe en el payload).
    expect(cuerpo).not.toContain("Título del ticket");

    vi.unstubAllGlobals();
  });

  it("13b. el proveedor de agente tampoco recibe el texto original", async () => {
    const preparado = prepararAnalisisComunicacion({
      role: "agent",
      channel: "ticket_comment",
      ticketStatus: "abierto",
      content:
        "Hola Juan Pérez, le confirmo que revisé su caso. Puede responder a ana.agente@komanda.mx o llamar al +52 55 8765 4321.",
    });
    expect(preparado.ok).toBe(true);
    if (!preparado.ok) return;

    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [
            { message: { content: JSON.stringify({ ok: true }) }, finish_reason: "stop" },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const cfg: ConfigProveedorResuelta = {
      proveedor: "openai",
      modelo: "modelo-prueba",
      apiKey: "clave-prueba",
      baseUrl: "https://proveedor.invalid/v1",
      origenApiKey: "configuracion",
    };
    await llamadaChatIA(cfg, preparado.mensajes, { maxTokens: 50, temperature: 0 });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const cuerpo = String(init.body);
    textoBloqueado(cuerpo, "Juan Pérez", "ana.agente@komanda.mx", "8765 4321");
    expect(cuerpo).toContain("[NOMBRE]");
    expect(cuerpo).toContain("[CORREO]");
    expect(cuerpo).toContain("[TELEFONO]");
    expect(cuerpo).toContain("Analizas una RESPUESTA DE UN AGENTE");
    vi.unstubAllGlobals();
  });

  it("13c. los errores HTTP del proveedor se devuelven sanitizados", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          error:
            "Solicitud rechazada para Juan Pérez juan.perez@cliente.mx +52 55 1234 5678 RFC GODE561231GR8",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const cfg: ConfigProveedorResuelta = {
      proveedor: "openai",
      modelo: "modelo-prueba",
      apiKey: "clave-prueba",
      baseUrl: "https://proveedor.invalid/v1",
      origenApiKey: "configuracion",
    };
    const resultado = await llamadaChatIA(
      cfg,
      [{ role: "user", content: "Contenido ya sanitizado" }],
      { maxTokens: 10 },
    );
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      textoBloqueado(
        resultado.motivo,
        "Juan Pérez",
        "juan.perez@cliente.mx",
        "1234 5678",
        "GODE561231GR8",
      );
    }
    vi.unstubAllGlobals();
  });

  it("13d. el copiloto tampoco envía el texto original al proveedor", async () => {
    const contexto = construirContextoCopilot({
      periodo: { desde: "2026-12-01T00:00:00.000Z", hasta: "2026-12-29T23:59:59.000Z" },
      filtros: { canal: "email", sentimiento: "negative", riesgo: "high" },
      overview: {
        coverage: { customer: { eligible: 2, analyzed: 2, coverage_pct: 100 } },
        last_updated_at: "2026-12-29T10:00:00.000Z",
      },
      tendencias: [{ bucket: "2026-12-28", eligible_customer: 2, analyzed_customer: 2 }],
      ticketsRiesgo: [
        {
          ticket_id: "uuid-secreto",
          ticket_number: "TCK-900001",
          ticket_status: "abierto",
          risk_level: "high",
          risk_reasons: ["Sentimiento negativo de Juan Pérez juan.perez@cliente.mx"],
          customer_interactions: 1,
          analyzed_customer: 1,
        },
      ],
      alertas: [],
    });
    const mensaje = construirMensajeUsuarioCopiloto(
      "¿Por qué está en riesgo el ticket de Juan Pérez? Mi correo es ana@empresa.mx",
      contexto,
    );
    expect(mensaje.ok).toBe(true);
    if (!mensaje.ok) return;

    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [
            { message: { content: "Respuesta de prueba" }, finish_reason: "stop" },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const cfg: ConfigProveedorResuelta = {
      proveedor: "openai",
      modelo: "modelo-prueba",
      apiKey: "clave-prueba",
      baseUrl: "https://proveedor.invalid/v1",
      origenApiKey: "configuracion",
    };
    await llamadaChatIA(
      cfg,
      [
        { role: "system", content: "Sistema" },
        { role: "user", content: mensaje.contenido },
      ],
      { maxTokens: 50, temperature: 0 },
    );
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const cuerpo = String(init.body);
    textoBloqueado(cuerpo, "Juan Pérez", "juan.perez@cliente.mx", "ana@empresa.mx", "Calle Reforma");
    expect(cuerpo).toContain("TCK-900001");
    expect(cuerpo).toContain("[NOMBRE]");
    vi.unstubAllGlobals();
  });

  it("14. los logs y errores sanitizados no contienen información personal", () => {
    const error = new Error(
      "Fallo con Juan Pérez, juan.perez@cliente.mx, +52 55 1234 5678, RFC GODE561231GR8, Calle Reforma 123, token sk-abcdef1234567890",
    );
    const log = sanitizarErrorParaRegistro(error);
    textoBloqueado(
      log,
      "Juan Pérez",
      "juan.perez@cliente.mx",
      "1234 5678",
      "GODE561231GR8",
      "Calle Reforma 123",
      "sk-abcdef1234567890",
    );
    const revisarLogs = (fn: () => void) => {
      const capturado: string[] = [];
      const spy = vi.spyOn(console, "error").mockImplementation((...args) => {
        capturado.push(args.map(String).join(" "));
      });
      try {
        fn();
      } finally {
        spy.mockRestore();
      }
      return capturado.join("\n");
    };
    const salidaLog = revisarLogs(() => {
      console.error("process-customer-interaction:", sanitizarErrorParaRegistro(error));
    });
    expect(salidaLog).not.toContain("Juan Pérez");
    expect(salidaLog).not.toContain("juan.perez@cliente.mx");
    expect(salidaLog).not.toContain("GODE561231GR8");
  });

  it("documenta límites residuales de la capa determinista", () => {
    // Límite aceptado y documentado: un nombre desconocido aislado, sin
    // contexto de presentación, saludo, verbo de reporte ni par capitalizado,
    // no puede resolverse con reglas deterministas (requiere NER privado).
    const aislado = sanitizarOk("Zxqv");
    expect(aislado).toContain("Zxqv");

    // En cambio, los identificadores estructurados y patrones de alto
    // riesgo sí se bloquean siempre en este corpus sintético.
    const estructurado = sanitizarOk(
      "Correo juan@cliente.mx, teléfono +52 55 1234 5678, RFC GODE561231GR8, token sk-abcdef1234567890",
    );
    expect(estructurado).not.toContain("juan@cliente.mx");
    expect(estructurado).not.toContain("1234 5678");
    expect(estructurado).not.toContain("GODE561231GR8");
    expect(estructurado).not.toContain("sk-abcdef1234567890");
  });

  it("sanea también los campos derivados del análisis antes de persistirlos", () => {
    const resultado = validarAnalisisComunicacion(
      {
        speaker_role: "customer",
        sentiment: "negative",
        sentiment_score: 20,
        frustration_level: "high",
        urgency_level: "high",
        experience_risk: "high",
        intent: "Reportar falla de Juan Pérez",
        customer_effort: "high",
        clarity_score: null,
        empathy_score: null,
        professionalism_score: null,
        resolution_orientation_score: null,
        next_steps_clarity_score: null,
        follow_up_commitment: null,
        solution_perception: "not_confirmed",
        topics: ["contacto juan.perez@cliente.mx"],
        evidence: [
          {
            excerpt: "Llevo tres días sin poder acceder al sistema",
            category: "problema",
            explanation: "El cliente Juan Pérez indica que lleva tres días sin poder acceder al sistema.",
          },
        ],
        recommendation: "Llamar a Juan Pérez al +52 55 1234 5678",
        confidence: 0.85,
        insufficient_evidence: false,
      },
      {
        expectedRole: "customer",
        content: "Llevo tres días sin poder acceder al sistema y nadie me responde.",
      },
    );
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    const serializado = JSON.stringify(resultado.value);
    expect(serializado).not.toContain("Juan Pérez");
    expect(serializado).not.toContain("juan.perez@cliente.mx");
    expect(serializado).not.toContain("1234 5678");
    expect(resultado.value.recommendation).toContain("[NOMBRE]");
    expect(resultado.value.topics.join(" ")).toContain("[CORREO]");
  });

  it("15. separa análisis de cliente y de agente conservando el rol de origen", () => {
    const cliente = prepararAnalisisComunicacion({
      role: "customer",
      channel: "ticket_comment",
      ticketStatus: "abierto",
      content: "Hola, soy Ana López. Sigo sin acceso y estoy molesta; mi correo es ana@cliente.mx.",
    });
    const agente = prepararAnalisisComunicacion({
      role: "agent",
      channel: "ticket_comment",
      ticketStatus: "abierto",
      content: "Hola Ana, entiendo la molestia. Revisaré el caso y te contactaré hoy.",
    });
    expect(cliente.ok).toBe(true);
    expect(agente.ok).toBe(true);
    if (!cliente.ok || !agente.ok) return;

    const promptCliente = cliente.mensajes.map((m) => m.content).join("\n");
    const promptAgente = agente.mensajes.map((m) => m.content).join("\n");
    expect(promptCliente).toContain("Analizas un mensaje del CLIENTE");
    expect(promptCliente).toContain("frustration_level");
    expect(promptCliente).not.toContain("clarity_score (0-100");
    expect(promptCliente).not.toContain("Ana López");
    expect(promptCliente).not.toContain("ana@cliente.mx");
    expect(promptCliente).toContain("[NOMBRE]");
    expect(promptCliente).toContain("[CORREO]");

    expect(promptAgente).toContain("Analizas una RESPUESTA DE UN AGENTE");
    expect(promptAgente).toContain("next_steps_clarity_score");
    expect(promptAgente).toContain("no constituye una evaluación laboral automática");
    expect(promptAgente).toContain("Hola [NOMBRE], entiendo la molestia");
    expect(promptAgente).not.toContain("Hola Ana");
    expect(promptAgente).not.toContain("Ana,");
    expect(promptAgente).toContain("[NOMBRE]");
    expect(cliente.contenidoSanitizado).not.toBe(agente.contenidoSanitizado);
  });
});

describe("P21-02: corrección de falsos negativos del sanitizador", () => {
  it("enmascara nombres poco comunes, en minúsculas, apodos e iniciales", () => {
    const casos: Array<[string, string[]]> = [
      ["Brayan reportó la falla.", ["Brayan"]],
      ["brayan reportó la falla.", ["brayan"]],
      ["Juanito solicitó apoyo con la VPN.", ["Juanito"]],
      ["Pepe comentó que el sistema falla.", ["Pepe"]],
      ["Lupita llamó porque no tiene acceso.", ["Lupita"]],
      ["Atendido por J. Pérez, favor de revisar.", ["J. Pérez", "Pérez"]],
    ];
    for (const [entrada, originales] of casos) {
      const salida = sanitizarOk(entrada);
      expect(salida).toContain(MARCADORES.nombre);
      for (const original of originales) expect(salida).not.toContain(original);
    }
  });

  it("enmascara direcciones sin palabra clave de vía y preserva términos técnicos", () => {
    const sinVia = sanitizarOk("Vivo en Reforma 123, Centro.");
    expect(sinVia).toContain(MARCADORES.direccion);
    expect(sinVia).not.toContain("Reforma 123");
    expect(sinVia).not.toContain("Centro");

    const standalone = sanitizarOk("Reforma 123, Centro");
    expect(standalone).toContain(MARCADORES.direccion);
    expect(standalone).not.toContain("Reforma");

    const tecnico = sanitizarOk(
      "El servidor Windows Server 2022, Enterprise falló con error 500 en el ticket TCK-900001.",
    );
    expect(tecnico).toContain("Windows Server 2022, Enterprise");
    expect(tecnico).toContain("error 500");
    expect(tecnico).toContain("TCK-900001");
    expect(tecnico).not.toContain(MARCADORES.direccion);
  });

  it("enmascara teléfonos locales de 7, 8 y 9 dígitos con contexto telefónico sin tocar números de serie", () => {
    for (const numero of ["1234567", "12345678", "123456789"]) {
      const salida = sanitizarOk(`Teléfono ${numero} para contacto.`);
      expect(salida).toContain(MARCADORES.telefono);
      expect(salida).not.toContain(numero);
    }
    const serie = sanitizarOk("Número de serie 12345678 del equipo.");
    expect(serie).toContain("12345678");
    expect(serie).not.toContain(MARCADORES.telefono);
  });

  it("enmascara RFC con guiones", () => {
    const salida = sanitizarOk("RFC GODE-561231-GR8 registrado.");
    expect(salida).toContain(MARCADORES.identificador);
    expect(salida).not.toContain("GODE-561231-GR8");
    expect(salida).not.toContain("561231");
  });

  it("enmascara correos ofuscados, ancho completo, invisibles y entidades HTML", () => {
    const variantes = [
      "Mi correo es juan (arroba) cliente (punto) mx",
      "Mi correo es juan [arroba] cliente [punto] mx",
      "Mi correo es juan at cliente dot com",
      "Mi correo es juan(at)cliente.mx",
      "Mi correo es juan＠cliente.mx",
      "Mi correo es juan\u200B@cliente.mx",
      "Mi correo es juan&#64;cliente.mx",
      "Mi correo es juan [punto] perez [arroba] cliente [punto] mx",
    ];
    for (const variante of variantes) {
      const salida = sanitizarOk(variante);
      expect(salida).toContain(MARCADORES.correo);
      expect(salida).not.toContain("juan");
      expect(salida).not.toContain("cliente");
      expect(salida).not.toContain("arroba");
      expect(salida).not.toContain("(punto)");
      expect(salida).not.toContain("\u200B");
    }
  });

  it("enmascara URLs con códigos cortos y rutas de invitación/restablecimiento", () => {
    const casos = [
      "https://app.ejemplo.mx/invite?code=abc123",
      "https://app.ejemplo.mx/reset/clave",
      "https://app.ejemplo.mx/login?state=xyz1",
    ];
    for (const url of casos) {
      const salida = sanitizarOk(`Ingresa en ${url} para continuar.`);
      expect(salida).toContain(MARCADORES.datoSensible);
      expect(salida).not.toContain(url);
      expect(salida).not.toContain("abc123");
    }
    const tecnica = sanitizarOk("Revisé https://docs.ejemplo.mx/guia/instalacion el 2026-12-29.");
    expect(tecnica).toContain("https://docs.ejemplo.mx/guia/instalacion");
  });

  it("falla cerrado ante sospecha razonable de información personal no resuelta", () => {
    for (const entrada of [
      "Mi RFC es pendiente de captura",
      "Mi teléfono es por definir",
      "Mi CURP es pendiente de captura",
    ]) {
      const resultado = sanitizarTextoParaIA(entrada);
      expect(resultado).toEqual({ ok: false, codigo: "residuo_sensible_detectado" });
      if (!resultado.ok) expect(JSON.stringify(resultado)).not.toContain(entrada);
    }
  });
});

describe("P21-04: estructuras JSON seguras para proveedores", () => {
  it("sanitiza claves y valores con datos personales sin exponer originales", () => {
    const resultado = sanitizarEstructuraParaIA({
      "juan.perez@cliente.mx": "correo de contacto",
      "Juan Pérez": "dato técnico",
      "RFC GODE-561231-GR8": "identificador",
      ticket_number: "TCK-900001",
      notas: ["Brayan reportó la falla", "Teléfono 12345678"],
    });
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    const serializado = JSON.stringify(resultado.valor);
    expect(serializado).not.toContain("juan.perez@cliente.mx");
    expect(serializado).not.toContain("Juan Pérez");
    expect(serializado).not.toContain("GODE-561231-GR8");
    expect(serializado).not.toContain("Brayan");
    expect(serializado).not.toContain("12345678");
    expect(serializado).toContain("ticket_number");
    expect(serializado).toContain("TCK-900001");
    expect(serializado).toContain("[CORREO]");
    expect(serializado).toContain("[NOMBRE]");
    expect(serializado).toContain("[TELEFONO]");
  });

  it("rechaza valores no JSON, ciclos, fechas, getters roto y colisiones de claves", () => {
    expect(sanitizarEstructuraParaIA(10n)).toEqual({ ok: false, codigo: "entrada_invalida" });
    expect(sanitizarEstructuraParaIA(() => 1)).toEqual({ ok: false, codigo: "entrada_invalida" });
    expect(sanitizarEstructuraParaIA(Symbol("x"))).toEqual({ ok: false, codigo: "entrada_invalida" });
    expect(sanitizarEstructuraParaIA({ valor: undefined })).toEqual({
      ok: false,
      codigo: "entrada_invalida",
    });
    expect(sanitizarEstructuraParaIA(new Date())).toEqual({
      ok: false,
      codigo: "entrada_invalida",
    });
    expect(sanitizarEstructuraParaIA(new Map())).toEqual({
      ok: false,
      codigo: "entrada_invalida",
    });
    expect(sanitizarEstructuraParaIA(Number.NaN)).toEqual({
      ok: false,
      codigo: "entrada_invalida",
    });

    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(sanitizarEstructuraParaIA(circular)).toEqual({
      ok: false,
      codigo: "error_interno_sanitizacion",
    });

    const conGetter: Record<string, unknown> = {};
    Object.defineProperty(conGetter, "peligro", {
      enumerable: true,
      get() {
        throw new Error("Juan Pérez juan@cliente.mx");
      },
    });
    expect(sanitizarEstructuraParaIA(conGetter)).toEqual({
      ok: false,
      codigo: "error_interno_sanitizacion",
    });

    expect(sanitizarEstructuraParaIA({ Juan: 1, Pedro: 2 })).toEqual({
      ok: false,
      codigo: "entrada_invalida",
    });
    expect(sanitizarEstructuraParaIA(JSON.parse('{"__proto__":1}'))).toEqual({
      ok: false,
      codigo: "entrada_invalida",
    });
  });

  it("impone límites de profundidad y tamaño total", () => {
    const profunda: Record<string, unknown> = {};
    let actual: Record<string, unknown> = profunda;
    for (let i = 0; i < 20; i++) {
      const siguiente: Record<string, unknown> = {};
      actual.siguiente = siguiente;
      actual = siguiente;
    }
    expect(sanitizarEstructuraParaIA(profunda)).toEqual({
      ok: false,
      codigo: "error_interno_sanitizacion",
    });

    expect(sanitizarEstructuraParaIA("a".repeat(50_001))).toEqual({
      ok: false,
      codigo: "error_interno_sanitizacion",
    });
    expect(sanitizarEstructuraParaIA(Array.from({ length: 5_001 }, () => 1))).toEqual({
      ok: false,
      codigo: "error_interno_sanitizacion",
    });
  });

  it("mantiene compatibilidad con el copiloto y bloquea estructuras inválidas sin lanzar", () => {
    const conBigInt = construirMensajeUsuarioCopiloto("¿Cómo va la experiencia?", {
      metrica: 10n as unknown as number,
    });
    expect(conBigInt).toEqual({ ok: false, codigo: "entrada_invalida" });

    const conGetterRoto: Record<string, unknown> = {};
    Object.defineProperty(conGetterRoto, "malo", {
      enumerable: true,
      get() {
        throw new Error("Brayan reportó falla");
      },
    });
    const resultado = construirMensajeUsuarioCopiloto("Pregunta técnica", conGetterRoto);
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado).toEqual({
      ok: false,
      codigo: "error_interno_sanitizacion",
    });

    const normal = construirMensajeUsuarioCopiloto(
      "¿Cuántos tickets en riesgo hay de Brayan?",
      { ticket_number: "TCK-900001", metrica: 2, etiqueta: "juan@cliente.mx" },
    );
    expect(normal.ok).toBe(true);
    if (!normal.ok) return;
    expect(normal.contenido).not.toContain("Brayan");
    expect(normal.contenido).not.toContain("juan@cliente.mx");
    expect(normal.contenido).toContain("TCK-900001");
    expect(normal.contenido).toContain("[NOMBRE]");
    expect(normal.contenido).toContain("[CORREO]");
  });
});

describe("Integración de flujos de inteligencia con proveedor simulado", () => {
  const cfgOpenAI: ConfigProveedorResuelta = {
    proveedor: "openai",
    modelo: "modelo-prueba",
    apiKey: "clave-prueba",
    baseUrl: "https://proveedor.invalid/v1",
    origenApiKey: "configuracion",
  };
  const cfgAnthropic: ConfigProveedorResuelta = {
    proveedor: "anthropic",
    modelo: "modelo-prueba",
    apiKey: "clave-prueba",
    baseUrl: "https://proveedor.invalid/v1",
    origenApiKey: "configuracion",
  };

  it("análisis de cliente: payload sanitizado y salida derivada sanitizada antes de persistir", async () => {
    const original =
      "Hola, soy Brayan y vivo en Reforma 123, Centro. Mi correo es brayan(at)cliente.mx y mi teléfono es 12345678. El servicio está caído desde ayer.";
    const preparado = prepararAnalisisComunicacion({
      role: "customer",
      channel: "ticket_comment",
      ticketStatus: "abierto",
      categoryName: "Soporte Brayan",
      content: original,
    });
    expect(preparado.ok).toBe(true);
    if (!preparado.ok) return;

    const respuestaModelo = {
      speaker_role: "customer",
      sentiment: "negative",
      sentiment_score: 15,
      frustration_level: "high",
      urgency_level: "high",
      experience_risk: "high",
      intent: "Reportar caída; contacto brayan@cliente.mx",
      customer_effort: "high",
      solution_perception: "not_confirmed",
      topics: ["caída", "contacto Brayan"],
      evidence: [
        {
          excerpt: "El servicio está caído desde ayer",
          category: "problema",
          explanation: "Brayan reporta que el servicio está caído desde ayer; J. Pérez atendió.",
        },
      ],
      recommendation: "Llamar al 12345678 a Brayan y escribir a juan@cliente.mx",
      confidence: 0.9,
      insufficient_evidence: false,
    };
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: { content: JSON.stringify(respuestaModelo) },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const llamada = await llamadaChatIA(cfgOpenAI, preparado.mensajes, {
      maxTokens: 100,
      temperature: 0,
    });
    expect(llamada.ok).toBe(true);
    if (!llamada.ok) return;

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const cuerpoHttp = String(init.body);
    textoBloqueado(
      cuerpoHttp,
      "Brayan",
      "Reforma 123",
      "brayan(at)cliente.mx",
      "12345678",
      "Juan Pérez",
      "J. Pérez",
      "juan@cliente.mx",
    );
    expect(cuerpoHttp).toContain("[NOMBRE]");
    expect(cuerpoHttp).toContain("[DIRECCION]");
    expect(cuerpoHttp).toContain("[CORREO]");
    expect(cuerpoHttp).toContain("[TELEFONO]");

    const extraido = JSON.parse(llamada.contenido);
    const validado = validarAnalisisComunicacion(extraido, {
      expectedRole: "customer",
      content: preparado.contenidoSanitizado,
    });
    expect(validado.ok).toBe(true);
    if (!validado.ok) return;
    const persistido = JSON.stringify(validado.value);
    for (const originalSensible of [
      "Brayan",
      "J. Pérez",
      "brayan@cliente.mx",
      "juan@cliente.mx",
      "12345678",
    ]) {
      expect(persistido).not.toContain(originalSensible);
    }
    expect(validado.value.recommendation).toContain("[NOMBRE]");
    expect(validado.value.recommendation).toContain("[TELEFONO]");
    expect(validado.value.intent).toContain("[CORREO]");
    vi.unstubAllGlobals();
  });

  it("análisis de agente: payload sanitizado y salida derivada sin PII", async () => {
    const preparado = prepararAnalisisComunicacion({
      role: "agent",
      channel: "email",
      ticketStatus: "abierto",
      content:
        "Hola Brayan, atiendo tu caso. Te contactará J. Pérez al 12345678 o desde ana.agente@komanda.mx.",
    });
    expect(preparado.ok).toBe(true);
    if (!preparado.ok) return;

    const respuestaModelo = {
      speaker_role: "agent",
      sentiment: "neutral",
      sentiment_score: 60,
      experience_risk: "low",
      clarity_score: 80,
      empathy_score: 75,
      professionalism_score: 85,
      resolution_orientation_score: 70,
      next_steps_clarity_score: 75,
      follow_up_commitment: true,
      topics: ["seguimiento Brayan"],
      evidence: [
        {
          excerpt: "Te contactará [NOMBRE] al [TELEFONO]",
          category: "contacto",
          explanation: "La respuesta indica que J. Pérez contactará al 12345678.",
        },
      ],
      recommendation: "Confirmar con Brayan al 12345678",
      confidence: 0.82,
      insufficient_evidence: false,
    };
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: { content: JSON.stringify(respuestaModelo) },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const llamada = await llamadaChatIA(cfgOpenAI, preparado.mensajes, { maxTokens: 100 });
    expect(llamada.ok).toBe(true);
    if (!llamada.ok) return;
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const cuerpoHttp = String(init.body);
    textoBloqueado(
      cuerpoHttp,
      "Brayan",
      "J. Pérez",
      "ana.agente@komanda.mx",
      "12345678",
    );
    expect(cuerpoHttp).toContain("Analizas una RESPUESTA DE UN AGENTE");
    expect(cuerpoHttp).toContain("[NOMBRE]");
    expect(cuerpoHttp).toContain("[CORREO]");
    expect(cuerpoHttp).toContain("[TELEFONO]");

    const validado = validarAnalisisComunicacion(JSON.parse(llamada.contenido), {
      expectedRole: "agent",
      content: preparado.contenidoSanitizado,
    });
    expect(validado.ok).toBe(true);
    if (!validado.ok) return;
    const persistido = JSON.stringify(validado.value);
    expect(persistido).not.toContain("Brayan");
    expect(persistido).not.toContain("J. Pérez");
    expect(persistido).not.toContain("12345678");
    expect(validado.value.recommendation).toContain("[NOMBRE]");
    expect(validado.value.recommendation).toContain("[TELEFONO]");
    vi.unstubAllGlobals();
  });

  it("reintentos HTTP no omiten la sanitización ni filtran el error original", async () => {
    const preparado = prepararAnalisisComunicacion({
      role: "customer",
      channel: "ticket_comment",
      content: "Brayan reportó la falla; su correo es brayan(at)cliente.mx.",
    });
    expect(preparado.ok).toBe(true);
    if (!preparado.ok) return;

    let intento = 0;
    const fetchMock = vi.fn(async () => {
      intento += 1;
      if (intento === 1) {
        return new Response(
          JSON.stringify({ error: "Error de prueba para Brayan brayan@cliente.mx" }),
          { status: 500, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          choices: [
            { message: { content: JSON.stringify({ ok: true }) }, finish_reason: "stop" },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const resultado = await llamadaChatIA(cfgOpenAI, preparado.mensajes, { maxTokens: 20 });
    expect(resultado.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [, init] of fetchMock.mock.calls as unknown as Array<[string, RequestInit]>) {
      const cuerpo = String(init.body);
      expect(cuerpo).not.toContain("Brayan");
      expect(cuerpo).not.toContain("brayan@cliente.mx");
      expect(cuerpo).not.toContain("brayan(at)cliente.mx");
      expect(cuerpo).toContain("[NOMBRE]");
      expect(cuerpo).toContain("[CORREO]");
    }
    vi.unstubAllGlobals();
  });

  it("fallback multi proveedor reutiliza únicamente los mensajes sanitizados", async () => {
    const preparado = prepararAnalisisComunicacion({
      role: "customer",
      channel: "ticket_comment",
      content: "Brayan vive en Reforma 123, Centro y su teléfono es 12345678.",
    });
    expect(preparado.ok).toBe(true);
    if (!preparado.ok) return;

    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes("api.openai") || !String(url).includes("/messages")) {
        return new Response(
          JSON.stringify({ error: "Fallo para Brayan brayan@cliente.mx 12345678" }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          content: [{ type: "text", text: JSON.stringify({ ok: true }) }],
          stop_reason: "end_turn",
          usage: { input_tokens: 1, output_tokens: 1 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const intentos = [cfgOpenAI, cfgAnthropic];
    let resultadoFinal: Awaited<ReturnType<typeof llamadaChatIA>> | null = null;
    for (const cfg of intentos) {
      const intento = await llamadaChatIA(cfg, preparado.mensajes, { maxTokens: 20 });
      if (intento.ok) {
        resultadoFinal = intento;
        break;
      }
      expect(intento.ok).toBe(false);
      if (!intento.ok) {
        expect(intento.motivo).not.toContain("Brayan");
        expect(intento.motivo).not.toContain("brayan@cliente.mx");
        expect(intento.motivo).not.toContain("12345678");
      }
    }
    expect(resultadoFinal?.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [, init] of fetchMock.mock.calls as unknown as Array<[string, RequestInit]>) {
      const cuerpo = String(init.body);
      expect(cuerpo).not.toContain("Brayan");
      expect(cuerpo).not.toContain("Reforma 123");
      expect(cuerpo).not.toContain("12345678");
      expect(cuerpo).toContain("[NOMBRE]");
      expect(cuerpo).toContain("[DIRECCION]");
      expect(cuerpo).toContain("[TELEFONO]");
    }
    vi.unstubAllGlobals();
  });

  it("errores de sanitización impiden cualquier llamada al proveedor", async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error("No debió llamarse al proveedor");
    });
    vi.stubGlobal("fetch", fetchMock);

    const preparado = prepararAnalisisComunicacion({
      role: "customer",
      channel: "ticket_comment",
      content: "Mi RFC es pendiente de captura",
    });
    expect(preparado.ok).toBe(false);
    if (!preparado.ok) expect(preparado.codigo).toBe("residuo_sensible_detectado");

    const copiloto = construirMensajeUsuarioCopiloto("¿Resumen?", {
      valor_invalido: 10n as unknown as number,
    });
    expect(copiloto.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("reprocesamiento e idempotencia respetan la versión del sanitizador", () => {
    const entrada = "Brayan reportó la falla; correo brayan(at)cliente.mx.";
    const salida1 = sanitizarOk(entrada);
    const salida2 = sanitizarOk(entrada);
    expect(salida1).toBe(salida2);
    expect(salida1).not.toContain("Brayan");
    expect(salida1).not.toContain("brayan(at)cliente.mx");

    expect(SANITIZER_VERSION).toBe(VERSIONES_ACTUALES.sanitizer_version);
    expect(esAnalisisVigente(VERSIONES_ACTUALES)).toBe(true);
    expect(esAnalisisVigente({
      prompt_version: VERSIONES_ACTUALES.prompt_version,
      schema_version: VERSIONES_ACTUALES.schema_version,
      sanitizer_version: "1.0",
    })).toBe(false);
    expect(esAnalisisVigente({
      prompt_version: VERSIONES_ACTUALES.prompt_version,
      schema_version: VERSIONES_ACTUALES.schema_version,
    })).toBe(false);
    expect(requiereReprocesamiento({
      prompt_version: VERSIONES_ACTUALES.prompt_version,
      schema_version: VERSIONES_ACTUALES.schema_version,
      sanitizer_version: "1.0",
    })).toBe(true);

    const claveActual = claveLogicaAnalisis("interaction-1", "hash-1");
    expect(claveLogicaAnalisis("interaction-1", "hash-1", VERSIONES_ACTUALES)).toBe(claveActual);
    expect(
      claveLogicaAnalisis("interaction-1", "hash-1", {
        ...VERSIONES_ACTUALES,
        sanitizer_version: "1.0",
      }),
    ).not.toBe(claveActual);
  });

  it("la salida del modelo se sanitiza antes de persistir también para casos nuevos", () => {
    const resultado = validarAnalisisComunicacion(
      {
        speaker_role: "customer",
        sentiment: "negative",
        sentiment_score: 20,
        frustration_level: "high",
        urgency_level: "medium",
        experience_risk: "high",
        intent: "Consulta de Brayan",
        customer_effort: "high",
        solution_perception: "not_confirmed",
        topics: ["contacto juan[arroba]cliente[punto]mx", "Brayan"],
        evidence: [
          {
            excerpt: "El servicio está caído",
            category: "problema",
            explanation: "Brayan reportó que el servicio está caído; J. Pérez atendió. RFC GODE-561231-GR8.",
          },
        ],
        recommendation: "Escribir a juan(at)cliente.mx o llamar al 12345678 a Lupita",
        confidence: 0.85,
        insufficient_evidence: false,
      },
      {
        expectedRole: "customer",
        content: "El servicio está caído desde ayer y no responde.",
      },
    );
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    const serializado = JSON.stringify(resultado.value);
    for (const sensible of [
      "Brayan",
      "J. Pérez",
      "juan@cliente.mx",
      "juan(at)cliente.mx",
      "juan[arroba]cliente[punto]mx",
      "GODE-561231-GR8",
      "12345678",
      "Lupita",
    ]) {
      expect(serializado).not.toContain(sensible);
    }
    expect(resultado.value.intent).toContain("[NOMBRE]");
    expect(resultado.value.topics.join(" ")).toContain("[CORREO]");
    expect(resultado.value.evidence[0].explanation).toContain("[NOMBRE]");
    expect(resultado.value.evidence[0].explanation).toContain("[IDENTIFICADOR]");
    expect(resultado.value.recommendation).toContain("[CORREO]");
    expect(resultado.value.recommendation).toContain("[TELEFONO]");
    expect(resultado.value.recommendation).toContain("[NOMBRE]");
  });
});

describe("Fase 2.4 — correcciones de auditoría H-23-02/03/04/08", () => {
  it("H-23-02: enmascara nombres antes de verbos acentuados y tras 'por' sin fragmentos", () => {
    const casos: Array<[string, string[]]> = [
      ["Zulema reportó la falla", ["Zulema"]],
      ["zulema informó el problema", ["zulema"]],
      ["Reportado por José", ["José"]],
      ["José reportó el problema", ["José"]],
      ["María informó la incidencia", ["María"]],
      ["El problema fue reportado por Ángel", ["Ángel"]],
    ];
    for (const [entrada, originales] of casos) {
      const salida = sanitizarOk(entrada);
      expect(salida).toContain(MARCADORES.nombre);
      for (const original of originales) expect(salida).not.toContain(original);
      expect(salida).not.toMatch(/\[NOMBRE\][A-Za-zÁÉÍÓÚÑáéíóúñü]/);
    }
  });

  it("H-23-03: sanitizarErrorParaRegistro nunca lanza con valores hostiles", () => {
    const lanzador = {
      toString() {
        throw new Error("PII secreta en toString");
      },
      valueOf() {
        throw new Error("PII secreta en valueOf");
      },
    };
    const errorGetter = new Error("inocuo");
    Object.defineProperty(errorGetter, "message", {
      get() {
        throw new Error("PII secreta en getter");
      },
    });
    const objetoSinPrototipo = Object.create(null) as Record<string, unknown>;
    objetoSinPrototipo.dato = "PII secreta";

    const casos: Array<[unknown, string]> = [
      [lanzador, "error_sanitizado:valor_no_soportado"],
      [errorGetter, "error_sanitizado:error_interno_sanitizacion"],
      [objetoSinPrototipo, "error_sanitizado:valor_no_soportado"],
      [null, "error_sanitizado:sin_detalle"],
      [undefined, "error_sanitizado:sin_detalle"],
      [Symbol("secreto"), "error_sanitizado:sin_detalle"],
      [() => "PII secreta", "error_sanitizado:sin_detalle"],
      [10n, "error_sanitizado:sin_detalle"],
    ];
    for (const [valor, esperado] of casos) {
      let salida = "";
      expect(() => {
        salida = sanitizarErrorParaRegistro(valor);
      }).not.toThrow();
      expect(salida).toBe(esperado);
      expect(salida).not.toContain("PII secreta");
    }

    const cadena = sanitizarErrorParaRegistro("Falla con juan@cliente.mx");
    expect(cadena).toContain("[CORREO]");
    expect(cadena).not.toContain("juan@cliente.mx");
    const estandar = sanitizarErrorParaRegistro(new Error("Error técnico 500"));
    expect(estandar).toContain("Error técnico 500");
  });

  it("H-23-04: preserva texto técnico y evita falsos positivos", () => {
    const ip = sanitizarOk("La dirección de red es 192.168.1.10");
    expect(ip).toContain("192.168.1.10");
    expect(ip).not.toContain(MARCADORES.direccion);

    const monitor = sanitizarOk("El monitor reporta una falla");
    expect(monitor).toContain("El monitor reporta una falla");
    expect(monitor).not.toContain(MARCADORES.nombre);

    const proceso = sanitizarOk("El proceso reporta un error");
    expect(proceso).toContain("El proceso reporta un error");
    expect(proceso).not.toContain(MARCADORES.nombre);

    const desarrollador = sanitizarOk("Soy desarrollador y necesito acceso");
    expect(desarrollador).toContain("Soy desarrollador y necesito acceso");
    expect(desarrollador).not.toContain(MARCADORES.nombre);

    const contador = sanitizarOk("Soy contador y requiero soporte");
    expect(contador).toContain("Soy contador y requiero soporte");

    const ticket = sanitizarOk("Contacto para el ticket 1234567");
    expect(ticket).toContain("ticket 1234567");
    expect(ticket).not.toContain(MARCADORES.telefono);

    const codigoError = sanitizarOk("El error 1234567 aparece en el log");
    expect(codigoError).toContain("1234567");
    expect(codigoError).not.toContain(MARCADORES.telefono);

    // Teléfonos reales de 7–9 dígitos siguen protegidos con contexto.
    const telefono = sanitizarOk("Mi teléfono es 5512345678");
    expect(telefono).toContain(MARCADORES.telefono);
    expect(telefono).not.toContain("5512345678");
    const local = sanitizarOk("Llámame al 1234567");
    expect(local).toContain(MARCADORES.telefono);
    expect(local).not.toContain("1234567");
  });

  it("H-23-08: cubre homóglifos de correo y documenta límites residuales", () => {
    // Homóglifos cirílicos dentro del correo: se reconocen como correo completo.
    for (const correo of ["juan@сliente.mx", "juаn@cliente.mx"]) {
      const salida = sanitizarOk(`Escribe a ${correo} por favor.`);
      expect(salida).toContain(MARCADORES.correo);
      expect(salida).not.toContain(correo);
    }

    // Límites residuales aceptados de la capa determinista (no anonimización completa):
    // nombre desconocido aislado, apodo fuera del léxico y texto no latino.
    expect(sanitizarOk("Zxqv")).toContain("Zxqv");
    expect(sanitizarOk("Tito")).toContain("Tito");
    expect(sanitizarOk("Иван")).toContain("Иван");

    // Nombres en minúsculas sí se enmascaran cuando hay contexto.
    const minusculas = sanitizarOk("zulema reportó la falla");
    expect(minusculas).toContain(MARCADORES.nombre);
    expect(minusculas).not.toContain("zulema");

    // Referencias implícitas no se tratan como nombre propio.
    const implicita = sanitizarOk("El usuario reportó el problema y el cliente informó la falla");
    expect(implicita).toBe("El usuario reportó el problema y el cliente informó la falla");
    expect(implicita).not.toContain(MARCADORES.nombre);

    // Datos técnicos que no deben eliminarse.
    const tecnico = sanitizarOk(
      "IP 192.168.1.10, IPv6 2001:db8::1, error 500, ticket TCK-900001, versión v2.4.1, puerto 5432, ruta /var/log/app.log.",
    );
    for (const esperado of [
      "192.168.1.10",
      "2001:db8::1",
      "error 500",
      "TCK-900001",
      "v2.4.1",
      "5432",
      "/var/log/app.log",
    ]) {
      expect(tecnico).toContain(esperado);
    }
    expect(tecnico).not.toContain(MARCADORES.nombre);
    expect(tecnico).not.toContain(MARCADORES.telefono);
  });
});

describe("Fase 4.4 — coherencia entre enmascarado y residuo de nombres/acrónimos", () => {
  it("conserva acrónimos técnicos antes de verbos de reporte sin marcarlos como residuo", () => {
    const casos: Array<[string, string]> = [
      ["ERP reportó la falla en el módulo de compras.", "ERP"],
      ["CRM indicó un error de sincronización.", "CRM"],
      ["SISTEMA comentó una alerta de disco.", "SISTEMA"],
    ];
    for (const [entrada, conservado] of casos) {
      const resultado = sanitizarTextoParaIA(entrada);
      expect(resultado.ok).toBe(true);
      if (!resultado.ok) continue;
      expect(resultado.texto).toContain(conservado);
      expect(resultado.texto).not.toContain(MARCADORES.nombre);

      const preparado = prepararAnalisisComunicacion({
        role: "customer",
        channel: "email",
        content: entrada,
      });
      expect(preparado.ok).toBe(true);
    }
  });

  it("enmascara nombres personales en mayúsculas o mixtos antes de verbos de reporte", () => {
    const casos: Array<[string, string]> = [
      ["BRAYAN reportó la falla del servicio.", "BRAYAN"],
      ["Zulema indicó el problema de acceso.", "Zulema"],
      ["brayan comentó la incidencia.", "brayan"],
    ];
    for (const [entrada, original] of casos) {
      const resultado = sanitizarTextoParaIA(entrada);
      expect(resultado.ok).toBe(true);
      if (!resultado.ok) continue;
      expect(resultado.texto).toContain(MARCADORES.nombre);
      expect(resultado.texto).not.toContain(original);

      const preparado = prepararAnalisisComunicacion({
        role: "agent",
        channel: "ticket_comment",
        content: entrada,
      });
      expect(preparado.ok).toBe(true);
      if (preparado.ok) {
        expect(preparado.contenidoSanitizado).toContain(MARCADORES.nombre);
        expect(preparado.contenidoSanitizado).not.toContain(original);
      }
    }
  });

  it("mantiene fail-closed ante token en mayúsculas ambiguo antes de verbo de reporte", () => {
    const resultado = sanitizarTextoParaIA("ZXQV reportó la falla del servicio.");
    expect(resultado).toEqual({ ok: false, codigo: "residuo_sensible_detectado" });

    const preparado = prepararAnalisisComunicacion({
      role: "customer",
      channel: "email",
      content: "ZXQV reportó la falla del servicio.",
    });
    expect(preparado.ok).toBe(false);
    if (!preparado.ok) expect(preparado.codigo).toBe("residuo_sensible_detectado");
  });

  it("no marca ni altera texto sin nombres ni acrónimos", () => {
    const entrada = "El servicio de correo presenta latencia desde ayer.";
    const resultado = sanitizarTextoParaIA(entrada);
    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.texto).toBe(entrada);
      expect(resultado.marcadores).toEqual({
        nombre: 0,
        correo: 0,
        telefono: 0,
        direccion: 0,
        identificador: 0,
        datoSensible: 0,
      });
    }
  });

  it("mantiene fail-closed en declaraciones personales ambiguas", () => {
    for (const entrada of [
      "Mi RFC es pendiente de captura.",
      "Mi teléfono es por definir.",
      "Mi nombre es pendiente de confirmar.",
    ]) {
      expect(sanitizarTextoParaIA(entrada)).toEqual({
        ok: false,
        codigo: "residuo_sensible_detectado",
      });
    }
  });

  it("sanitiza múltiples patrones sensibles en una misma descripción sin residuos", () => {
    const entrada =
      "Ana Prueba reportó la falla; correo ana.prueba@ejemplo.invalid, teléfono +52 55 0000 0000, RFC PRUE000101AB1, dirección Calle Ejemplo 123, Centro.";
    const resultado = sanitizarTextoParaIA(entrada);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    for (const marcador of [
      MARCADORES.nombre,
      MARCADORES.correo,
      MARCADORES.telefono,
      MARCADORES.identificador,
      MARCADORES.direccion,
    ]) {
      expect(resultado.texto).toContain(marcador);
    }
    for (const original of [
      "Ana Prueba",
      "ana.prueba@ejemplo.invalid",
      "55 0000 0000",
      "PRUE000101AB1",
      "Calle Ejemplo 123",
    ]) {
      expect(resultado.texto).not.toContain(original);
    }

    const preparado = prepararAnalisisComunicacion({
      role: "customer",
      channel: "email",
      content: entrada,
    });
    expect(preparado.ok).toBe(true);
  });
});

describe("Fase 4.18 — endurecimiento del sanitizador (datos sintéticos)", () => {
  it("reproduce y corrige los tres tipos de residuos detectados en Fase 4.17", () => {
    // Clase 1: nombre de remitente de una sola palabra fuera del léxico.
    const clase1 = sanitizarOk("De: Brenda\nEl sistema no responde.");
    expect(clase1).toContain("[NOMBRE]");
    expect(clase1).not.toContain("Brenda");

    // Clase 2: identificador/usuario de remitente y número de 9 dígitos.
    const clase2 = sanitizarOk("Remitente: brenda.salgado\nID 123456789");
    expect(clase2).not.toContain("brenda");
    expect(clase2).not.toContain("salgado");
    expect(clase2).not.toContain("123456789");
    expect(clase2).toContain("[NOMBRE]");
    expect(clase2).toContain("[IDENTIFICADOR]");

    // Clase 3: número de 9 dígitos seguido de punto o en contexto de folio.
    const clase3 = sanitizarOk("La referencia es 123456789.");
    expect(clase3).not.toContain("123456789");
    expect(clase3).toContain(MARCADORES.telefono);

    const folio = sanitizarOk("El folio 123456789.");
    expect(folio).not.toContain("123456789");
    expect(folio).toContain(MARCADORES.telefono);
  });

  it("enmascara nombres de remitente, encabezados, citas, firmas y usuarios", () => {
    const casos: Array<[string, string[]]> = [
      ["**De:** Brenda <brenda.sintetica@ejemplo.invalid>", ["Brenda", "brenda.sintetica"]],
      ["Remitente: brenda.salgado\nHola, necesito apoyo.", ["brenda.salgado"]],
      ["Enviado por brenda el 12/12/2026.", ["brenda"]],
      ["Cita de Brenda: no tengo acceso.", ["Brenda"]],
      ["El 12/12/2026, Brenda escribió: no tengo acceso.", ["Brenda"]],
      ["Saludos cordiales,\nAtentamente,\nBrenda", ["Brenda"]],
      ["El servicio falla.\n\nAtentamente,\nZxqv", ["Zxqv"]],
      ["Brenda <brenda.sintetica@ejemplo.invalid>", ["Brenda", "brenda.sintetica"]],
      [
        'Cita: "Hola, soy Brenda; mi correo es brenda@ejemplo.invalid y mi teléfono es +52 55 0000 0000."',
        ["Brenda", "brenda@ejemplo.invalid", "55 0000 0000"],
      ],
    ];
    for (const [entrada, originales] of casos) {
      const salida = sanitizarOk(entrada);
      expect(salida).toMatch(/\[(?:NOMBRE|CORREO|TELEFONO|DATO_SENSIBLE)\]/);
      for (const original of originales) expect(salida).not.toContain(original);
    }
  });

  it("cubre correos, teléfonos y formatos con separadores o contextos variados", () => {
    const telefono = sanitizarOk("Teléfono +52 (55) 0000-0000 y 55.0000.0000.");
    expect(telefono).not.toContain("0000-0000");
    expect(telefono).not.toContain("55.0000.0000");
    expect(telefono.match(/\[TELEFONO\]/g)?.length).toBe(2);

    for (const numero of ["123456789", "+123456789", "123456789.", "123456789,"]) {
      const salida = sanitizarOk(`La referencia es ${numero}`);
      expect(salida).not.toContain("123456789");
      expect(salida).toContain(MARCADORES.telefono);
    }

    const ofuscado = sanitizarOk("Escribe a brenda [at] ejemplo [dot] invalid.");
    expect(ofuscado).toContain(MARCADORES.correo);
    expect(ofuscado).not.toContain("brenda");

    const conQuotes = sanitizarOk("Mi correo es \"brenda@ejemplo.invalid\".");
    expect(conQuotes).toContain(MARCADORES.correo);
    expect(conQuotes).not.toContain("brenda@ejemplo.invalid");
  });

  it("conserva números legítimos (fechas, cantidades, versiones y referencias operativas)", () => {
    const monto = sanitizarOk("El monto es 1234567.89 pesos.");
    expect(monto).toContain("1234567.89");
    expect(monto).not.toContain(MARCADORES.telefono);

    const fecha = sanitizarOk("Fecha 20261230 del reporte.");
    expect(fecha).toContain("20261230");

    const serie = sanitizarOk("Número de serie 12345678 del equipo.");
    expect(serie).toContain("12345678");
    expect(serie).not.toContain(MARCADORES.telefono);

    const ticket = sanitizarOk("Contacto para el ticket 1234567");
    expect(ticket).toContain("ticket 1234567");

    const codigoError = sanitizarOk("El error 1234567 aparece en el log");
    expect(codigoError).toContain("1234567");

    const tecnico = sanitizarOk(
      "IP 192.168.1.10, IPv6 2001:db8::1, error 500, ticket TCK-900001, versión v2.4.1, puerto 5432, ruta /var/log/app.log.",
    );
    for (const esperado of [
      "192.168.1.10",
      "2001:db8::1",
      "error 500",
      "TCK-900001",
      "v2.4.1",
      "5432",
      "/var/log/app.log",
    ]) {
      expect(tecnico).toContain(esperado);
    }
  });

  it("enmascara identificadores numéricos, UUID y referencias internas sensibles", () => {
    const salida = sanitizarOk(
      "UUID 123e4567-e89b-42d3-a456-426614174000, ID 123456789 y cuenta 123456789.",
    );
    expect(salida).not.toContain("123e4567-e89b-42d3-a456-426614174000");
    expect(salida).not.toContain("123456789");
    expect(salida.match(/\[IDENTIFICADOR\]/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("enmascara URLs/dominios sensibles y tokens, pero conserva URLs técnicas públicas", () => {
    const publica = sanitizarOk("Revisé https://docs.ejemplo.mx/guia/instalacion el 2026-12-29.");
    expect(publica).toContain("https://docs.ejemplo.mx/guia/instalacion");

    const bareDomain = sanitizarOk("Ingresa a ejemplo.invalid/login?token=abc12345678901234567890");
    expect(bareDomain).not.toContain("ejemplo.invalid");
    expect(bareDomain).not.toContain("abc12345678901234567890");
    expect(bareDomain).toContain(MARCADORES.datoSensible);

    const www = sanitizarOk("Ingresa a www.ejemplo.invalid/login?token=abc12345678901234567890");
    expect(www).not.toContain("www.ejemplo.invalid");
    expect(www).toContain(MARCADORES.datoSensible);

    const token = sanitizarOk("La llave es sbp_pruebasintetica0001abcdef");
    expect(token).toContain(MARCADORES.datoSensible);
    expect(token).not.toContain("sbp_pruebasintetica0001abcdef");

    const publicPath = sanitizarOk("Ingresa a docs.ejemplo.mx/guia/instalacion");
    expect(publicPath).toContain("docs.ejemplo.mx/guia/instalacion");
  });

  it("bloquea entradas ambiguas sin filtrar contenido en el resultado", () => {
    for (const entrada of [
      "ZXQV reportó la falla del servicio.",
      "Mi RFC es pendiente de captura.",
      "Mi teléfono es por definir.",
    ]) {
      const resultado = sanitizarTextoParaIA(entrada);
      expect(resultado).toEqual({ ok: false, codigo: "residuo_sensible_detectado" });
      expect(JSON.stringify(resultado)).not.toContain(entrada);
    }
    expect(sanitizarTextoParaIA(123 as unknown as string)).toEqual({
      ok: false,
      codigo: "entrada_invalida",
    });
    expect(sanitizarTextoParaIA("texto válido", { maxChars: 0 })).toEqual({
      ok: false,
      codigo: "entrada_invalida",
    });
  });

  it("protege evidencias y salidas derivadas de IA con datos sintéticos", () => {
    const content = "El servicio está caído desde ayer.";
    const resultado = validarAnalisisComunicacion(
      {
        speaker_role: "customer",
        sentiment: "negative",
        sentiment_score: 20,
        frustration_level: "high",
        urgency_level: "high",
        experience_risk: "high",
        intent: "Llamar a Brenda al +123456789",
        customer_effort: "high",
        clarity_score: null,
        empathy_score: null,
        professionalism_score: null,
        resolution_orientation_score: null,
        next_steps_clarity_score: null,
        follow_up_commitment: null,
        solution_perception: "not_confirmed",
        topics: ["De: Brenda", "referencia 123456789"],
        evidence: [
          {
            excerpt: "El servicio está caído desde ayer",
            category: "problema",
            explanation: "De: Brenda indica que el servicio está caído desde ayer.",
          },
        ],
        recommendation: "Remitente: brenda.salgado; referencia 123456789.",
        confidence: 0.85,
        insufficient_evidence: false,
      },
      { expectedRole: "customer", content },
    );
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    const serializado = JSON.stringify(resultado.value);
    for (const sensible of ["Brenda", "brenda.salgado", "123456789"]) {
      expect(serializado).not.toContain(sensible);
    }
    expect(serializado).toContain("[NOMBRE]");
    expect(serializado).toContain("[TELEFONO]");

    const noSanitizable = validarAnalisisComunicacion(
      {
        speaker_role: "customer",
        sentiment: "negative",
        sentiment_score: 20,
        frustration_level: "high",
        urgency_level: "high",
        experience_risk: "high",
        intent: "Falla reportada",
        customer_effort: "high",
        clarity_score: null,
        empathy_score: null,
        professionalism_score: null,
        resolution_orientation_score: null,
        next_steps_clarity_score: null,
        follow_up_commitment: null,
        solution_perception: "not_confirmed",
        topics: [],
        evidence: [
          {
            excerpt: "El servicio está caído desde ayer",
            category: "problema",
            explanation: "ZXQV reportó la falla del servicio y pide seguimiento.",
          },
        ],
        recommendation: null,
        confidence: 0.8,
        insufficient_evidence: false,
      },
      { expectedRole: "customer", content },
    );
    expect(noSanitizable.ok).toBe(false);
    if (!noSanitizable.ok) expect(noSanitizable.error).toContain("no sanitizable");
  });

  it("sanitiza la respuesta del copiloto antes de devolverla y falla cerrado si no es segura", () => {
    const normal = sanitizarRespuestaCopilotoIA(
      "HECHO: De: Brenda se contactó; referencia 123456789 y correo brenda@ejemplo.invalid.",
    );
    expect(normal.ok).toBe(true);
    if (!normal.ok) return;
    for (const sensible of ["Brenda", "123456789", "brenda@ejemplo.invalid"]) {
      expect(normal.texto).not.toContain(sensible);
    }
    expect(normal.texto).toContain("[NOMBRE]");
    expect(normal.texto).toContain("[TELEFONO]");
    expect(normal.texto).toContain("[CORREO]");

    const rechazada = sanitizarRespuestaCopilotoIA("Mi RFC es pendiente de captura.");
    expect(rechazada).toEqual({ ok: false, codigo: "residuo_sensible_detectado" });
    expect(JSON.stringify(rechazada)).not.toContain("pendiente");

    const vacia = sanitizarRespuestaCopilotoIA("   ");
    expect(vacia.ok).toBe(false);
  });

  it("bloquea la invocación al proveedor cuando la preparación de entrada falla", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    try {
      const preparado = prepararAnalisisComunicacion({
        role: "customer",
        channel: "email",
        content: "ZXQV reportó la falla del servicio.",
      });
      expect(preparado.ok).toBe(false);
      if (!preparado.ok) {
        expect(preparado.codigo).toBe("residuo_sensible_detectado");
      }
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("mantiene la versión del sanitizador alineada con el endurecimiento 2.1", () => {
    expect(SANITIZER_VERSION).toBe("2.1");
    expect(VERSIONES_ACTUALES.sanitizer_version).toBe("2.1");
  });
});

describe("Fase 4.19 — validación integral de privacidad (datos sintéticos)", () => {
  it("A. cubre nombres, remitentes, firmas, correos asociados y contactos", () => {
    const casos: Array<[string, string[]]> = [
      ["De: Zxqv\nReporte técnico del servicio.", ["Zxqv"]],
      ["Remitente: persona.sintetica", ["persona.sintetica"]],
      ["Enviado por Zxqv el 12/12/2026.", ["Zxqv"]],
      ["El servicio falla.\n\nAtentamente,\nZxqv", ["Zxqv"]],
      ["Hola, zxqv, necesito apoyo con el acceso.", ["zxqv"]],
      ["zxqv reportó la falla del servicio.", ["zxqv"]],
      ["Brenda <brenda.sintetica@ejemplo.invalid>", ["Brenda", "brenda.sintetica"]],
      ["<brenda.sintetica@ejemplo.invalid>", ["brenda.sintetica"]],
      ["Teléfono: +52 55 **** 5678", ["****", "5678"]],
      ["Contacto: bre***@ejemplo.invalid", ["bre***", "ejemplo.invalid"]],
      ["Correo juan.***@ejemplo.invalid", ["juan", "ejemplo.invalid"]],
    ];
    for (const [entrada, originales] of casos) {
      const salida = sanitizarOk(entrada);
      expect(salida).toMatch(/\[(?:NOMBRE|CORREO|TELEFONO|IDENTIFICADOR|DATO_SENSIBLE)\]/);
      for (const original of originales) expect(salida).not.toContain(original);
    }
  });

  it("B. cubre identificadores numéricos, UUID, parciales y referencias personales", () => {
    const casos: Array<[string, string[]]> = [
      ["La referencia es 123456789.", ["123456789"]],
      ["La referencia es +123456789.", ["123456789"]],
      ["La referencia es 123456789, según el reporte.", ["123456789"]],
      ["UUID 123e4567-e89b-42d3-a456-426614174000", ["123e4567-e89b-42d3-a456-426614174000"]],
      ["ID 123456789 del usuario", ["123456789"]],
      ["cuenta 987654321 del cliente", ["987654321"]],
      ["contrato 12345678 vigente", ["12345678"]],
      ["ID ****1234", ["****1234"]],
      ["cuenta: ****5678", ["****5678"]],
    ];
    for (const [entrada, originales] of casos) {
      const salida = sanitizarOk(entrada);
      expect(salida).toMatch(/\[(?:TELEFONO|IDENTIFICADOR)\]/);
      for (const original of originales) expect(salida).not.toContain(original);
    }

    const operativas = sanitizarOk(
      "ticket TCK-900001, ticket 1234567, error 1234567, serie 12345678, modelo 87654321, orden 7654321.",
    );
    for (const permitido of [
      "TCK-900001",
      "ticket 1234567",
      "error 1234567",
      "serie 12345678",
      "modelo 87654321",
      "orden 7654321",
    ]) {
      expect(operativas).toContain(permitido);
    }
    expect(operativas).not.toContain(MARCADORES.telefono);
  });

  it("C. cubre URLs, dominios, tokens, prefijos y fragmentos de secretos", () => {
    const sensibles: Array<[string, string[]]> = [
      ["https://app.ejemplo.invalid/reset/clave?token=sintetico1234567890", ["ejemplo.invalid", "sintetico"]],
      ["app.ejemplo.invalid/login?token=sintetico1234567890", ["ejemplo.invalid", "sintetico"]],
      ["www.ejemplo.invalid/login?token=sintetico1234567890", ["ejemplo.invalid", "sintetico"]],
      ["sk-sintetica1234567890", ["sk-sintetica1234567890"]],
      ["ghp_sintetica1234567890abcd", ["ghp_sintetica1234567890abcd"]],
      ["glpat-sintetica1234567890abcd", ["glpat-sintetica1234567890abcd"]],
      ["npm_sintetica1234567890abcd", ["npm_sintetica1234567890abcd"]],
      ["sbp_sintetica1234567890abcdef", ["sbp_sintetica1234567890abcdef"]],
      ["sb_secret_sintetica1234567890", ["sb_secret_sintetica1234567890"]],
      ["AKIASINTETICA0000000", ["AKIASINTETICA0000000"]],
      [
        "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJzeW50ZXRpY28ifQ.firmaSintetica123456",
        ["eyJhbGciOiJIUzI1NiJ9"],
      ],
      ["Bearer tokenSintetico123456", ["tokenSintetico123456"]],
      [
        "-----BEGIN PRIVATE KEY-----\nABC123sintetica\n-----END PRIVATE KEY-----",
        ["ABC123sintetica"],
      ],
      ["api_key=sintetica1234567890", ["sintetica1234567890"]],
      ["0123456789abcdef0123456789abcdef", ["0123456789abcdef0123456789abcdef"]],
    ];
    for (const [entrada, originales] of sensibles) {
      const salida = sanitizarOk(`Dato sensible: ${entrada}`);
      expect(salida).toMatch(/\[(?:DATO_SENSIBLE|CORREO|IDENTIFICADOR|TELEFONO)\]/);
      for (const original of originales) expect(salida).not.toContain(original);
    }

    const publica = sanitizarOk(
      "Revisé https://docs.ejemplo.mx/guia/instalacion y docs.ejemplo.mx/guia/instalacion.",
    );
    expect(publica).toContain("https://docs.ejemplo.mx/guia/instalacion");
    expect(publica).toContain("docs.ejemplo.mx/guia/instalacion");
  });

  it("D. preserva fechas, cantidades, porcentajes, decimales y referencias permitidas", () => {
    const entrada =
      "Fecha 2026-12-30 y reporte 20261230; monto $1,234,567.89 (1234567.89); " +
      "avance 98.5% y variación 0.125; ticket TCK-900001, folio 12345678, " +
      "error 1234567, serie 12345678, orden 7654321; IP 192.168.1.10, versión v2.4.1, puerto 5432.";
    const salida = sanitizarOk(entrada);
    for (const esperado of [
      "2026-12-30",
      "20261230",
      "$1,234,567.89",
      "1234567.89",
      "98.5%",
      "0.125",
      "TCK-900001",
      "folio 12345678",
      "error 1234567",
      "serie 12345678",
      "orden 7654321",
      "192.168.1.10",
      "v2.4.1",
      "5432",
    ]) {
      expect(salida).toContain(esperado);
    }
    expect(salida).not.toContain(MARCADORES.telefono);
    expect(salida).not.toContain(MARCADORES.identificador);
  });

  it("E. mezcla información personal y técnica sin filtrar datos ni bloquear referencias legítimas", () => {
    const entrada =
      "El servidor 192.168.1.10 falló; De: Zxqv, correo zxqv@ejemplo.invalid, " +
      "teléfono +52 55 0000 0000, UUID 123e4567-e89b-42d3-a456-426614174000 y ticket TCK-900001.";
    const salida = sanitizarOk(entrada);
    for (const sensible of [
      "Zxqv",
      "zxqv@ejemplo.invalid",
      "0000 0000",
      "123e4567-e89b-42d3-a456-426614174000",
    ]) {
      expect(salida).not.toContain(sensible);
    }
    for (const tecnico of ["192.168.1.10", "TCK-900001"]) {
      expect(salida).toContain(tecnico);
    }
    expect(salida).toContain(MARCADORES.nombre);
    expect(salida).toContain(MARCADORES.correo);
    expect(salida).toContain(MARCADORES.telefono);
    expect(salida).toContain(MARCADORES.identificador);

    for (const entradaAmbigua of [
      "ZXQV reportó la falla del servicio.",
      "Mi RFC es pendiente de captura.",
      "Mi teléfono es por definir.",
      "Mi CURP es pendiente de captura.",
    ]) {
      expect(sanitizarTextoParaIA(entradaAmbigua)).toEqual({
        ok: false,
        codigo: "residuo_sensible_detectado",
      });
    }
  });

  it("protege registros de error con los nuevos patrones sin exponer contenido", () => {
    const salida = sanitizarErrorParaRegistro(
      new Error("De: Zxqv; referencia 123456789; contacto bre***@ejemplo.invalid"),
    );
    for (const sensible of ["Zxqv", "123456789", "bre***", "ejemplo.invalid"]) {
      expect(salida).not.toContain(sensible);
    }
    const bloqueada = sanitizarErrorParaRegistro(
      new Error("Mi RFC es pendiente de captura"),
    );
    expect(bloqueada).toBe("error_sanitizado:residuo_sensible_detectado");
    expect(bloqueada).not.toContain("pendiente");
  });
});
