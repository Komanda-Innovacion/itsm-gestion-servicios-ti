import { describe, expect, it, vi } from "vite-plus/test";
import {
  construirContextoCopilot,
  construirMensajeUsuarioCopiloto,
  construirMensajesAnalisis,
  ErrorSanitizacionIA,
  MARCADORES,
  prepararAnalisisComunicacion,
  sanitizarEstructuraParaIA,
  sanitizarErrorParaRegistro,
  sanitizarTextoParaIA,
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

  it("documenta falsos negativos conocidos de la capa determinista", () => {
    // Límites aceptados y documentados: apodos, nombres poco comunes en
    // minúsculas o sin contexto y direcciones sin palabra clave de vía.
    const apodo = sanitizarOk("Juanito reportó la falla.");
    expect(apodo).toContain("Juanito");

    const nombrePocoComun = sanitizarOk("Brayan reportó la falla.");
    expect(nombrePocoComun).toContain("Brayan");

    const direccionSinVia = sanitizarOk("Vivo en Reforma 123, Centro.");
    expect(direccionSinVia).toContain("Reforma 123");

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
