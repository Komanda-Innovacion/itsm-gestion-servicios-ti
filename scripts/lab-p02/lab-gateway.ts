// =============================================================================
// LABORATORIO P0.2 — Gateway de laboratorio (Deno).
//
// Expone en un solo origen lo que supabase-js espera de SUPABASE_URL:
//   /rest/v1/*     → PROXY TRANSPARENTE a PostgREST real (bits intactos).
//   /storage/v1/*  → DOUBLE del Storage API de Supabase (documentado como
//                    double, no como integración real): guarda objetos en
//                    memoria, permite verificar los bytes subidos por el edge
//                    y permite inyectar fallos deterministas.
//   /auth/v1/*, /functions/v1/* → 404 (no usados por el flujo de recepción;
//                    el push del webhook falla con catch, como en producción
//                    si la función no está).
//   /__lab/*       → controles del laboratorio (modo del storage, dumps).
//
// Uso: deno run -A --unstable-net lab-gateway.ts <puerto> <postgrest-url>
// =============================================================================

const PUERTO = Number(Deno.args[0] ?? "13001");
const POSTGREST = Deno.args[1] ?? "http://127.0.0.1:13000";

interface ObjetoLab {
  bytes: Uint8Array;
  contentType: string;
  subidoEn: string;
}

const objetos = new Map<string, ObjetoLab>();
// Modo de fallo del double: "ok" | "fail" | "timeout"
let modoStorage = "ok";
let peticiones = 0;
const logPeticiones: Array<{ ts: string; metodo: string; ruta: string; estado: number }> = [];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
  });
}

async function proxyPostgrest(req: Request, ruta: string): Promise<Response> {
  const destino = `${POSTGREST}${ruta}`;
  const cuerpo = await req.arrayBuffer();
  const cabeceras = new Headers();
  for (const [nombre, valor] of req.headers.entries()) {
    if (nombre.toLowerCase() !== "host") cabeceras.set(nombre, valor);
  }
  const respuesta = await fetch(destino, {
    method: req.method,
    headers: cabeceras,
    body: ["GET", "HEAD"].includes(req.method) ? undefined : cuerpo,
  });
  const cuerpoRespuesta = await respuesta.arrayBuffer();
  const cabecerasRespuesta = new Headers();
  const pasar = [
    "content-type",
    "content-range",
    "content-location",
    "location",
    "x-total-count",
    "prefer",
  ];
  for (const nombre of pasar) {
    const valor = respuesta.headers.get(nombre);
    if (valor) cabecerasRespuesta.set(nombre, valor);
  }
  // 204/304/HEAD no pueden llevar cuerpo: Deno lanza "Response with null
  // body status cannot have body" si se pasa un ArrayBuffer (aunque vacío).
  const sinCuerpo = [204, 304].includes(respuesta.status) ||
    (respuesta.status >= 200 && respuesta.status < 300 && cuerpoRespuesta.byteLength === 0 &&
      !respuesta.headers.get("content-type"));
  return new Response(sinCuerpo ? null : cuerpoRespuesta, {
    status: respuesta.status,
    headers: cabecerasRespuesta,
  });
}

function manejadorStorage(req: Request, ruta: string): Response {
  // Rutas de control del laboratorio: /__lab/...
  if (ruta === "/__lab/storage/mode" && req.method === "PUT") {
    // manejado fuera
  }
  const subida = ruta.match(/^\/object\/([^/]+)\/(.+)$/);
  if (!subida) {
    return json({ statusCode: "404", error: "Not Found", message: "Ruta de storage no soportada por el double" }, 404);
  }
  const [, bucket, resto] = subida;
  if (bucket !== "ticket-attachments") {
    return json({ statusCode: "404", error: "Bucket no encontrado", message: `El bucket ${bucket} no existe en el double` }, 404);
  }
  if (modoStorage === "fail") {
    return json({ statusCode: "500", error: "Internal Server Error", message: "Fallo inyectado por el laboratorio (modo fail)" }, 500);
  }
  if (modoStorage === "timeout") {
    return json({ statusCode: "408", error: "Request Timeout", message: "Timeout simulado por el laboratorio (modo timeout)" }, 408);
  }
  const clave = `${bucket}/${resto}`;
  // El cliente de supabase-js sube con POST (y x-upsert para sobrescribir).
  objetos.set(clave, {
    bytes: new Uint8Array(0),
    contentType: req.headers.get("content-type") || "application/octet-stream",
    subidoEn: new Date().toISOString(),
  });
  return json({ Key: clave });
}

async function guardarCuerpoStorage(req: Request, ruta: string): Promise<Response> {
  // Si el modo es fail y la ruta es un upload (contiene "/object/"), devolver error 500
  if (modoStorage === "fail" && ruta.match(/^\/object\//)) {
    return json({ statusCode: "500", error: "Internal Server Error", message: "Fallo inyectado por el laboratorio (modo fail)" }, 500);
  }

  const respuesta = manejadorStorage(req, ruta);
  if (respuesta.status === 200) {
    const subida = ruta.match(/^\/object\/([^/]+)\/(.+)$/);
    if (subida) {
      const clave = `${subida[1]}/${subida[2]}`;
      const cuerpo = new Uint8Array(await req.arrayBuffer());
      // Guardar los bytes reales para verificación de contenido.
      const previo = objetos.get(clave);
      objetos.set(clave, {
        bytes: cuerpo,
        contentType: req.headers.get("content-type") || "application/octet-stream",
        subidoEn: previo?.subidoEn ?? new Date().toISOString(),
      });
    }
  }
  return respuesta;
}

Deno.serve({ port: PUERTO }, async (req: Request): Promise<Response> => {
  const url = new URL(req.url);
  const ruta = url.pathname;
  // El proxy a PostgREST debe conservar la query string (?select=, ?id=eq.…):
  // supabase-js expresa filtros y proyecciones por ahí. Sin esto, todo query
  // devuelve la tabla completa y falsea los escenarios de deduplicación.
  const rutaConConsulta = `${url.pathname}${url.search}`;
  peticiones += 1;

  let respuesta: Response;
  try {
    if (ruta.startsWith("/rest/v1/")) {
      respuesta = await proxyPostgrest(req, rutaConConsulta.slice("/rest/v1".length));
    } else if (ruta === "/__lab/storage/mode" && req.method === "PUT") {
      const cuerpo = await req.json().catch(() => ({}));
      if (cuerpo.mode && ["ok", "fail", "timeout"].includes(cuerpo.mode)) {
        modoStorage = cuerpo.mode;
        respuesta = json({ ok: true, mode: modoStorage });
      } else {
        respuesta = json({ error: "modo inválido" }, 400);
      }
    } else if (ruta === "/__lab/storage/objects" && req.method === "GET") {
      const listado = [];
      for (const [clave, obj] of objetos.entries()) {
        const digest = await crypto.subtle.digest("SHA-256", obj.bytes.slice().buffer);
        listado.push({
          key: clave,
          bytes: obj.bytes.length,
          contentType: obj.contentType,
          subidoEn: obj.subidoEn,
          sha256: Array.from(new Uint8Array(digest))
            .map((b) => b.toString(16).padStart(2, "0"))
            .join(""),
        });
      }
      respuesta = json(listado);
    } else if (ruta === "/__lab/storage/reset" && req.method === "POST") {
      objetos.clear();
      modoStorage = "ok";
      respuesta = json({ ok: true });
    } else if (ruta === "/__lab/requests" && req.method === "GET") {
      respuesta = json(logPeticiones);
    } else if (ruta.startsWith("/storage/v1/object/")) {
      respuesta = await guardarCuerpoStorage(req, ruta.slice("/storage/v1".length));
    } else if (ruta.startsWith("/auth/v1/") || ruta.startsWith("/functions/v1/")) {
      respuesta = json({ statusCode: "404", error: "Not Found", message: "Servicio no disponible en el laboratorio" }, 404);
    } else {
      respuesta = json({ error: "Gateway de laboratorio P0.2" }, 404);
    }
  } catch (error) {
    respuesta = json(
      { error: "gateway_error", message: String(error instanceof Error ? error.message : error) },
      502,
    );
  }
  logPeticiones.push({
    ts: new Date().toISOString(),
    metodo: req.method,
    ruta,
    estado: respuesta.status,
  });
  if (logPeticiones.length > 2000) logPeticiones.shift();
  return respuesta;
});
