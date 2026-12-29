import { describe, expect, it } from "vite-plus/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildCutoverRequest,
  buildDryRunCutoverDiagnostic,
  isHistoricalCutoverMode,
  readCutoverToken,
  type ImapCutoverApplyResult,
  type ImapCutoverRequest,
} from "../supabase/functions/_shared/imap-cutover";

/**
 * FASE CORRECTIVA P0.1 — pruebas reales del mecanismo de corte IMAP.
 *
 * Dos niveles:
 *  1. Unitarias de las funciones puras del contrato Edge.
 *  2. Contract-locks: leen los artefactos REALES (migración SQL y Edge) y
 *     fallan si alguien rompe el contrato RPC ↔ TypeScript (P0-1) o reintroduce
 *     un defecto corregido (token en claro, consumo sin lock, dry_run con
 *     escrituras, validación de campos inexistentes).
 *
 * El comportamiento SQL (atomicidad, concurrencia, recuperación, permisos) se
 * verifica en PostgreSQL aislado: scripts/test-imap-cutover-isolated.sh.
 */

const MIGRACION_CORRECTIVA = readFileSync(
  join(process.cwd(), "supabase/migrations/20261224203005_imap_cutover_p01_correcciones.sql"),
  "utf8",
);
const EDGE = readFileSync(
  join(process.cwd(), "supabase/functions/poll-imap-tickets/index.ts"),
  "utf8",
);

const TOKEN_VALIDO = "123e4567-e89b-42d3-a456-426614174000";

function headersConToken(token: string | null): Headers {
  const headers = new Headers();
  if (token !== null) headers.set("x-imap-cutover-token", token);
  return headers;
}

/** Extrae la función SQL completa (firma + cuerpo) desde la migración correctiva. */
function bloqueFuncion(nombre: string): string {
  const inicio = MIGRACION_CORRECTIVA.indexOf(`FUNCTION public.${nombre}(`);
  if (inicio < 0) return "";
  const fin = MIGRACION_CORRECTIVA.indexOf("$$;", inicio);
  return MIGRACION_CORRECTIVA.slice(inicio, fin > inicio ? fin + 3 : undefined);
}

/** Extrae las columnas de un RETURNS TABLE en orden. */
function columnasRetorno(bloque: string): Array<{ nombre: string; tipo: string }> {
  const match = bloque.match(/RETURNS TABLE \(\s*([\s\S]*?)\)/);
  if (!match) return [];
  return match[1]
    .split(",")
    .map((columna) => columna.trim().split(/\s+/))
    .filter((partes) => partes.length === 2)
    .map((partes) => ({ nombre: partes[0], tipo: partes[1] }));
}

describe("IMAP Cutover P0.1 — readCutoverToken (regex UUID estricto, P0-8)", () => {
  it("acepta un token UUIDv4 válido", () => {
    expect(readCutoverToken(headersConToken(TOKEN_VALIDO))).toBe(TOKEN_VALIDO);
  });

  it("acepta mayúsculas (el parámetro RPC uuid normaliza en el servidor)", () => {
    expect(readCutoverToken(headersConToken(TOKEN_VALIDO.toUpperCase()))).toBe(TOKEN_VALIDO.toUpperCase());
  });

  it("rechaza ausencia de header", () => {
    expect(readCutoverToken(new Headers())).toBeNull();
  });

  it("rechaza cadena vacía y espacios", () => {
    expect(readCutoverToken(headersConToken(""))).toBeNull();
    expect(readCutoverToken(headersConToken("   "))).toBeNull();
  });

  it("rechaza 36 guiones (el caso del hallazgo B-11)", () => {
    expect(readCutoverToken(headersConToken("-".repeat(36)))).toBeNull();
  });

  it("rechaza UUID truncado o extendido", () => {
    expect(readCutoverToken(headersConToken(TOKEN_VALIDO.slice(0, 35)))).toBeNull();
    expect(readCutoverToken(headersConToken(`${TOKEN_VALIDO}0`))).toBeNull();
  });

  it("rechaza caracteres no hexadecimales", () => {
    expect(readCutoverToken(headersConToken("123e4567-e89b-42d3-a456-42661417400g"))).toBeNull();
    expect(readCutoverToken(headersConToken("123e4567+e89b-42d3-a456-426614174000"))).toBeNull();
  });

  it("no envía a la RPC basura con forma casi válida (evita ecos en bitácoras)", () => {
    // Todo lo que pase el regex es un uuid sintácticamente válido para PostgREST.
    const aceptado = readCutoverToken(headersConToken(TOKEN_VALIDO));
    expect(aceptado).not.toBeNull();
    expect(String(aceptado)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });
});

describe("IMAP Cutover P0.1 — buildCutoverRequest", () => {
  it("modo since válido", () => {
    const body = { cutoff_uid: 500, since: "2026-01-01" };
    expect(buildCutoverRequest("since", body)).toEqual({
      mode: "since",
      cutoffUid: 500,
      fromUid: null,
      sinceDate: "2026-01-01",
      latestLimit: null,
    });
  });

  it("since sin fecha o con fecha mal formada → null", () => {
    expect(buildCutoverRequest("since", { cutoff_uid: 500 })).toBeNull();
    expect(buildCutoverRequest("since", { cutoff_uid: 500, since: "01-01-2026" })).toBeNull();
    expect(buildCutoverRequest("since", { cutoff_uid: 500, since: "" })).toBeNull();
  });

  it("since ignora parámetros ajenos al modo (la incompatibilidad la valida el SQL)", () => {
    // El builder no rechaza extras: el authorize_imap_cutover de PostgreSQL es
    // la autoridad y nunca emite un token 'since' con from_uid.
    const request = buildCutoverRequest("since", { cutoff_uid: 500, since: "2026-01-01", from_uid: 1 });
    expect(request).toEqual({
      mode: "since",
      cutoffUid: 500,
      fromUid: null,
      sinceDate: "2026-01-01",
      latestLimit: null,
    });
  });

  it("modo latest válido", () => {
    const body = { cutoff_uid: 500, latest: 10 };
    expect(buildCutoverRequest("latest", body)).toEqual({
      mode: "latest",
      cutoffUid: 500,
      fromUid: null,
      sinceDate: null,
      latestLimit: 10,
    });
  });

  it("latest sin limit o limit inválido → null", () => {
    expect(buildCutoverRequest("latest", { cutoff_uid: 500 })).toBeNull();
    expect(buildCutoverRequest("latest", { cutoff_uid: 500, latest: 0 })).toBeNull();
    expect(buildCutoverRequest("latest", { cutoff_uid: 500, latest: -3 })).toBeNull();
  });

  it("modo uid válido", () => {
    const body = { cutoff_uid: 500, from_uid: 100 };
    expect(buildCutoverRequest("uid", body)).toEqual({
      mode: "uid",
      cutoffUid: 500,
      fromUid: 100,
      sinceDate: null,
      latestLimit: null,
    });
  });

  it("uid con from_uid fuera de rango → null", () => {
    expect(buildCutoverRequest("uid", { cutoff_uid: 500, from_uid: 501 })).toBeNull();
    expect(buildCutoverRequest("uid", { cutoff_uid: 500, from_uid: 0 })).toBeNull();
    expect(buildCutoverRequest("uid", { cutoff_uid: 500 })).toBeNull();
  });

  it("recovery solo con cutoff_uid", () => {
    const body = { cutoff_uid: 50 };
    expect(buildCutoverRequest("recovery", body)).toEqual({
      mode: "recovery",
      cutoffUid: 50,
      fromUid: null,
      sinceDate: null,
      latestLimit: null,
    });
  });

  it("recovery con parámetros de otro modo → null", () => {
    expect(buildCutoverRequest("recovery", { cutoff_uid: 50, since: "2026-01-01" })).toBeNull();
    expect(buildCutoverRequest("recovery", { cutoff_uid: 50, from_uid: 1 })).toBeNull();
    expect(buildCutoverRequest("recovery", { cutoff_uid: 50, latest: 5 })).toBeNull();
  });

  it("cutoff_uid inválido → null en cualquier modo", () => {
    expect(buildCutoverRequest("uid", { cutoff_uid: 0, from_uid: 1 })).toBeNull();
    expect(buildCutoverRequest("uid", { cutoff_uid: -1, from_uid: 1 })).toBeNull();
    expect(buildCutoverRequest("uid", { cutoff_uid: "abc", from_uid: 1 })).toBeNull();
    expect(buildCutoverRequest("uid", { cutoff_uid: 1.5, from_uid: 1 })).toBeNull();
  });

  it("modos no históricos → null", () => {
    expect(buildCutoverRequest("cold", {})).toBeNull();
    expect(buildCutoverRequest("incremental", {})).toBeNull();
    expect(buildCutoverRequest("dry_run", {})).toBeNull();
    expect(buildCutoverRequest("", {})).toBeNull();
  });
});

describe("IMAP Cutover P0.1 — isHistoricalCutoverMode", () => {
  it("reconoce exactamente los 4 modos históricos", () => {
    expect(isHistoricalCutoverMode("since")).toBe(true);
    expect(isHistoricalCutoverMode("latest")).toBe(true);
    expect(isHistoricalCutoverMode("uid")).toBe(true);
    expect(isHistoricalCutoverMode("recovery")).toBe(true);
  });

  it("rechaza los modos operativos y basura", () => {
    expect(isHistoricalCutoverMode("cold")).toBe(false);
    expect(isHistoricalCutoverMode("incremental")).toBe(false);
    expect(isHistoricalCutoverMode("dry_run")).toBe(false);
    expect(isHistoricalCutoverMode("Since")).toBe(false);
    expect(isHistoricalCutoverMode("historical")).toBe(false);
  });
});

describe("IMAP Cutover P0.1 — buildDryRunCutoverDiagnostic (P0-5: ensayo sin escrituras)", () => {
  const request: ImapCutoverRequest = {
    mode: "uid",
    cutoffUid: 500,
    fromUid: 100,
    sinceDate: null,
    latestLimit: null,
  };

  it("produce exactamente el payload de diagnóstico, sin campos de escritura", () => {
    const uids = [100n, 200n, 300n, 400n];
    const diagnostico = buildDryRunCutoverDiagnostic(request, 111, 501, uids, 2);
    expect(Object.keys(diagnostico).sort()).toEqual([
      "cursor_resultante",
      "cutoff_uid",
      "dry_run",
      "exclusiones_previstas",
      "mensajes_encontrados",
      "mode",
      "nota",
      "ok",
      "requiere_aprobacion",
      "uidnext",
      "uidvalidity",
    ]);
    expect(diagnostico.ok).toBe(true);
    expect(diagnostico.dry_run).toBe(true);
    expect(diagnostico.requiere_aprobacion).toBe(true);
    expect(diagnostico.mensajes_encontrados).toBe(4);
    expect(diagnostico.exclusiones_previstas).toEqual([100, 200]);
    expect(diagnostico.cursor_resultante).toBe(500);
  });

  it("es una función pura: el payload es un objeto plano sin referencias externas", () => {
    const diagnostico = buildDryRunCutoverDiagnostic(request, 111, 501, [], 5);
    const serializado = JSON.stringify(diagnostico);
    expect(serializado).not.toContain("supabase");
    expect(serializado).not.toContain("rpc");
    expect(serializado).not.toContain("insert");
    expect(serializado).not.toContain("update");
    expect(diagnostico.exclusiones_previstas).toEqual([]);
  });
});

describe("IMAP Cutover P0.1 — contrato RPC ↔ TypeScript (P0-1)", () => {
  it("apply_imap_cutover declara EXACTAMENTE las columnas del tipo ImapCutoverApplyResult", () => {
    const bloque = bloqueFuncion("apply_imap_cutover");
    expect(bloque).not.toBe("");
    const columnas = columnasRetorno(bloque);
    expect(columnas).toEqual([
      { nombre: "authorized", tipo: "boolean" },
      { nombre: "authorization_id", tipo: "uuid" },
      { nombre: "applied", tipo: "boolean" },
      { nombre: "reason", tipo: "text" },
    ]);
    // El tipo TS debe tener exactamente esas claves (ni más ni menos).
    const clavesTS: Array<keyof ImapCutoverApplyResult> = [
      "authorized",
      "authorization_id",
      "applied",
      "reason",
    ];
    const columnasSQL = columnas.map((columna) => columna.nombre);
    expect(clavesTS.sort()).toEqual([...columnasSQL].sort());
  });

  it("apply_imap_cutover tiene la firma completa de 11 parámetros", () => {
    const bloque = bloqueFuncion("apply_imap_cutover");
    const esperados: Array<[string, string]> = [
      ["p_approval_token", "uuid"],
      ["p_mailbox", "text"],
      ["p_uidvalidity", "bigint"],
      ["p_uidnext", "bigint"],
      ["p_cutoff_uid", "bigint"],
      ["p_mode", "text"],
      ["p_from_uid", "bigint"],
      ["p_since_date", "date"],
      ["p_latest_limit", "integer"],
      ["p_lock_token", "uuid"],
      ["p_excluded_uids", "bigint[]"],
    ];
    for (const [nombre, tipo] of esperados) {
      expect(bloque).toContain(`${nombre} ${tipo}`);
    }
  });

  it("los 5 motivos del contrato están definidos en SQL y en el tipo TS", () => {
    const motivosSQL = ["aplicado", "no_valida", "sin_lock", "sin_discrepancia", "uidvalidity_cambio"];
    for (const motivo of motivosSQL) {
      expect(MIGRACION_CORRECTIVA).toContain(`'${motivo}'`);
    }
    // Exhaustividad del tipo TS verificada por el compilador; sanity check:
    const motivo: ImapCutoverApplyResult["reason"] = "sin_discrepancia";
    expect(motivo).toBe("sin_discrepancia");
  });

  it("el consumo busca por HASH y valida los 9 campos vinculados + un solo uso + vigencia", () => {
    const bloque = bloqueFuncion("apply_imap_cutover");
    expect(bloque).toContain("a.approval_token_hash = public.sha256_hex(p_approval_token::text)");
    expect(bloque).toContain("a.consumed_at IS NULL");
    expect(bloque).toContain("a.expires_at > now()");
    expect(bloque).toContain("a.mailbox = v_mailbox");
    expect(bloque).toContain("a.uidvalidity = p_uidvalidity");
    expect(bloque).toContain("a.uidnext = p_uidnext");
    expect(bloque).toContain("a.cutoff_uid = p_cutoff_uid");
    expect(bloque).toContain("a.mode = p_mode");
    expect(bloque).toContain("a.from_uid IS NOT DISTINCT FROM p_from_uid");
    expect(bloque).toContain("a.since_date IS NOT DISTINCT FROM p_since_date");
    expect(bloque).toContain("a.latest_limit IS NOT DISTINCT FROM p_latest_limit");
  });

  it("el token ya no se almacena en claro (P0-3)", () => {
    expect(MIGRACION_CORRECTIVA).toContain("DROP COLUMN IF EXISTS approval_token");
    expect(MIGRACION_CORRECTIVA).toContain("approval_token_hash text");
    expect(MIGRACION_CORRECTIVA).toContain("public.sha256_hex(v_token::text)");
    // La columna en claro no debe volver a definirse en la correctiva.
    expect(MIGRACION_CORRECTIVA).not.toMatch(/ADD COLUMN IF NOT EXISTS approval_token\s+uuid/);
  });

  it("los puntos de entrada obsoletos quedan eliminados (P0-1/P0-4)", () => {
    expect(MIGRACION_CORRECTIVA).toContain("DROP FUNCTION IF EXISTS public.consume_imap_cutover");
    expect(MIGRACION_CORRECTIVA).toContain("DROP FUNCTION IF EXISTS public.apply_imap_uidvalidity_recovery");
  });
});

describe("IMAP Cutover P0.1 — Edge: flujo correctivo (P0-4/P0-5/P0-6)", () => {
  it("ya no consume con consume_imap_cutover ni valida con authorizationMatches", () => {
    expect(EDGE).not.toContain("consume_imap_cutover");
    expect(EDGE).not.toContain("authorizationMatches");
    expect(EDGE).not.toContain("apply_imap_uidvalidity_recovery");
    expect(EDGE).not.toContain("ImapCutoverAuthorization");
  });

  it("consume y aplica únicamente con la RPC atómica apply_imap_cutover", () => {
    expect(EDGE).toContain('supabase.rpc("apply_imap_cutover"');
  });

  it("reclama el lock ANTES de invocar apply_imap_cutover (P0-4)", () => {
    const indiceClaim = EDGE.indexOf('"claim_imap_sync"');
    const indiceApply = EDGE.indexOf('"apply_imap_cutover"');
    expect(indiceClaim).toBeGreaterThanOrEqual(0);
    expect(indiceApply).toBeGreaterThan(indiceClaim);
  });

  it("la ruta dry_run del corte histórico NO contiene ninguna escritura (P0-5)", () => {
    const inicio = EDGE.indexOf("P0-5: ENSAYO");
    const fin = EDGE.indexOf("buildDryRunCutoverDiagnostic(", inicio);
    expect(inicio).toBeGreaterThanOrEqual(0);
    expect(fin).toBeGreaterThan(inicio);
    const rutaDryRun = EDGE.slice(inicio, fin);
    expect(rutaDryRun).not.toContain("supabase.");
    expect(rutaDryRun).not.toContain("claim_imap_sync");
    expect(rutaDryRun).not.toContain("run_log");
    expect(rutaDryRun).not.toContain(".rpc(");
    expect(rutaDryRun).not.toContain("markHistorical");
  });

  it("el lock ocupado responde conflicto explícito y declara el token intacto (P0-4)", () => {
    const inicioRutaHistorica = EDGE.indexOf("CORTE HISTÓRICO REAL");
    const finRutaHistorica = EDGE.indexOf("Flujo no-histórico");
    const ruta = EDGE.slice(inicioRutaHistorica, finRutaHistorica);
    expect(inicioRutaHistorica).toBeGreaterThanOrEqual(0);
    expect(finRutaHistorica).toBeGreaterThan(inicioRutaHistorica);
    expect(ruta).toContain('reason: "ejecucion_en_curso"');
    expect(ruta).toContain("el token NO fue consumido");
    expect(ruta).not.toContain("skipped: true");
  });

  it("recovery sin discrepancia responde no-op sin consumir el token (P0-6)", () => {
    expect(EDGE).toContain('reason: "sin_discrepancia"');
    expect(EDGE).toContain("noop: true");
  });

  it("los errores persistidos en bitácoras pasan por sanitización (P0-8)", () => {
    expect(EDGE).toContain("function sanitizeForLog");
    const usos = EDGE.match(/sanitizeForLog\(/g) ?? [];
    expect(usos.length).toBeGreaterThanOrEqual(4);
  });
});

describe("IMAP Cutover P0.1 — locks SQL de la migración correctiva (P0-3/P0-7/P0-8)", () => {
  it("sha256_hex es determinista e inaccesible para roles de API", () => {
    expect(MIGRACION_CORRECTIVA).toContain("IMMUTABLE");
    expect(MIGRACION_CORRECTIVA).toContain(
      "REVOKE ALL ON FUNCTION public.sha256_hex(text)\n  FROM PUBLIC, anon, authenticated",
    );
  });

  it("revoca escrituras de authenticated en las 5 tablas IMAP (P0-7)", () => {
    for (const tabla of [
      "imap_sync_cursor",
      "imap_processed_messages",
      "imap_excluded_message_ids",
      "inbound_message_claims",
      "imap_run_log",
    ]) {
      expect(MIGRACION_CORRECTIVA).toContain(
        `REVOKE ALL ON public.${tabla} FROM authenticated`,
      );
    }
  });

  it("solo re-otorga SELECT de cursor y corridas a authenticated (RLS admin)", () => {
    const grants = MIGRACION_CORRECTIVA.match(
      /GRANT SELECT ON public\.[a-z_]+ TO authenticated;/g,
    ) ?? [];
    expect(grants.sort()).toEqual([
      "GRANT SELECT ON public.imap_run_log TO authenticated;",
      "GRANT SELECT ON public.imap_sync_cursor TO authenticated;",
    ]);
  });

  it("is_admin() fija search_path (P0-7)", () => {
    const inicio = MIGRACION_CORRECTIVA.indexOf("CREATE OR REPLACE FUNCTION public.is_admin()");
    const fin = MIGRACION_CORRECTIVA.indexOf("$$;", inicio);
    const bloque = MIGRACION_CORRECTIVA.slice(inicio, fin);
    expect(bloque).toContain("SET search_path = pg_catalog, public");
    expect(bloque).toContain("SECURITY DEFINER");
  });

  it("update_imap_observation deduplica eventos de discrepancia (P0-8)", () => {
    const inicio = MIGRACION_CORRECTIVA.indexOf(
      "CREATE OR REPLACE FUNCTION public.update_imap_observation(",
    );
    const fin = MIGRACION_CORRECTIVA.indexOf("$$;", inicio);
    const bloque = MIGRACION_CORRECTIVA.slice(inicio, fin);
    expect(bloque).toContain("resolution IS NULL");
    expect(bloque).toContain("IF NOT EXISTS");
  });

  it("documenta retención y expone purga para service_role (P0-8)", () => {
    expect(MIGRACION_CORRECTIVA).toContain("purge_imap_cutover_authorizations");
    expect(MIGRACION_CORRECTIVA).toContain("Retención: purge_imap_cutover_authorizations(30)");
    expect(MIGRACION_CORRECTIVA).toContain(
      "GRANT EXECUTE ON FUNCTION public.purge_imap_cutover_authorizations(integer)\n  TO service_role",
    );
  });

  it("apply_imap_cutover queda reservada a service_role", () => {
    expect(MIGRACION_CORRECTIVA).toContain(
      "REVOKE ALL ON FUNCTION public.apply_imap_cutover(\n  uuid, text, bigint, bigint, bigint, text, bigint, date, integer, uuid, bigint[]\n) FROM PUBLIC, anon, authenticated",
    );
    expect(MIGRACION_CORRECTIVA).toContain(
      "GRANT EXECUTE ON FUNCTION public.apply_imap_cutover(\n  uuid, text, bigint, bigint, bigint, text, bigint, date, integer, uuid, bigint[]\n) TO service_role",
    );
  });
});
