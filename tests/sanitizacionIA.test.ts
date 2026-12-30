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
            explanation: "Caso de Juan Pérez",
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
          explanation: "Caso de Brayan atendido por J. Pérez",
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
          excerpt: "[NOMBRE]",
          category: "contacto",
          explanation: "Se ofreció contacto por J. Pérez",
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
            explanation: "Brayan reportó; J. Pérez atendió; RFC GODE-561231-GR8.",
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
