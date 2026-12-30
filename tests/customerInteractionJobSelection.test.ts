import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  esUuidValido,
  interpretarSolicitudProcesador,
  parametrosReclamo,
  reclamarTrabajo,
  type ClienteRpcReclamo,
} from "../supabase/functions/_shared/customer-interaction-processor.ts";
import { prepararAnalisisComunicacion } from "../supabase/functions/_shared/customer-experience.ts";

const RAIZ = process.cwd();
const MIGRACION = readFileSync(
  join(RAIZ, "supabase/migrations/20261230050000_customer_experience_job_id_claim.sql"),
  "utf-8",
);

const JOB_A = "11111111-1111-4111-8111-111111111111";
const JOB_B = "22222222-2222-4222-8222-222222222222";
const INTERACTION_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const INTERACTION_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function clienteRpc(resultado: { data: unknown; error: { message?: string } | null }) {
  const rpc = vi.fn(async () => resultado);
  const cliente: ClienteRpcReclamo = { rpc };
  return { cliente, rpc };
}

describe("Fase 4.7 — selección determinista de job por UUID (contrato TS)", () => {
  it("1. UUID válido y job elegible solicita exclusivamente el UUID", async () => {
    expect(esUuidValido(JOB_A)).toBe(true);
    const solicitud = interpretarSolicitudProcesador({ job_id: JOB_A, batch_size: 5 });
    expect(solicitud.ok).toBe(true);
    if (!solicitud.ok) return;
    expect(solicitud.solicitud).toEqual({ jobId: JOB_A, batchSize: 1 });

    const { cliente, rpc } = clienteRpc({
      data: { job_id: JOB_A, interaction_id: INTERACTION_A, attempts: 1, max_attempts: 4 },
      error: null,
    });
    const reclamo = await reclamarTrabajo(cliente, "worker-1", JOB_A.toLowerCase());
    expect(reclamo.ok).toBe(true);
    if (reclamo.ok) {
      expect(reclamo.job?.job_id).toBe(JOB_A);
      expect(reclamo.job?.interaction_id).toBe(INTERACTION_A);
    }
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("reclamar_customer_interaction_job", {
      p_worker_id: "worker-1",
      p_job_id: JOB_A.toLowerCase(),
    });
  });

  it("2. UUID inexistente devuelve job null y no intenta reclamar otro", async () => {
    const { cliente, rpc } = clienteRpc({ data: null, error: null });
    const reclamo = await reclamarTrabajo(cliente, "worker-1", JOB_A);
    expect(reclamo).toEqual({ ok: true, job: null });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_job_id: JOB_A });
  });

  it("3. UUID inválido devuelve error controlado sin llamar a la RPC", () => {
    for (const invalido of ["no-es-uuid", "", 123, "11111111-1111-1111-1111-11111111111z"]) {
      const resultado = interpretarSolicitudProcesador({ job_id: invalido });
      expect(resultado.ok).toBe(false);
      if (!resultado.ok) expect(resultado.error).toContain("job_id inválido");
    }
  });

  it("4. Job completed no es elegible en el contrato SQL del modo UUID", () => {
    expect(MIGRACION).toContain("j.status = 'pending'");
    expect(MIGRACION).toContain("j.id = p_job_id");
    expect(MIGRACION).toContain("j.available_at <= now()");
  });

  it("5. Job dead_letter no es elegible por el filtro de estado y no se toca", () => {
    expect(MIGRACION).toMatch(/WHERE j\.id = p_job_id\s+AND j\.status = 'pending'/);
    expect(MIGRACION).not.toMatch(/j\.status = 'dead_letter'/);
  });

  it("6. Job pending no disponible no se reclama (available_at)", () => {
    expect(MIGRACION).toMatch(/WHERE j\.id = p_job_id[\s\S]*AND j\.available_at <= now\(\)/);
  });

  it("7. Job con intentos agotados no se reclama en modo UUID", () => {
    expect(MIGRACION).toMatch(/WHERE j\.id = p_job_id[\s\S]*AND j\.attempts < j\.max_attempts/);
  });

  it("8. Dos jobs elegibles: la solicitud de uno nunca reclama el otro", async () => {
    const { cliente, rpc } = clienteRpc({
      data: { job_id: JOB_A, interaction_id: INTERACTION_A },
      error: null,
    });
    const reclamo = await reclamarTrabajo(cliente, "worker-1", JOB_A);
    expect(reclamo.ok).toBe(true);
    if (reclamo.ok) expect(reclamo.job?.job_id).toBe(JOB_A);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0][1]).toEqual({ p_worker_id: "worker-1", p_job_id: JOB_A });

    // Si la RPC devolviera el otro UUID, el contrato lo rechaza y no lo procesa.
    const ajeno = clienteRpc({
      data: { job_id: JOB_B, interaction_id: INTERACTION_B },
      error: null,
    });
    const rechazado = await reclamarTrabajo(ajeno.cliente, "worker-1", JOB_A);
    expect(rechazado.ok).toBe(false);
    if (!rechazado.ok) expect(rechazado.error).toContain("distinto al UUID solicitado");
    expect(ajeno.rpc).toHaveBeenCalledTimes(1);
  });

  it("9. Dos workers concurrentes: reclamación atómica con SKIP LOCKED en ambos modos", () => {
    const coincidencias = MIGRACION.match(/FOR UPDATE OF j SKIP LOCKED/g) ?? [];
    expect(coincidencias.length).toBeGreaterThanOrEqual(2);
    expect(MIGRACION).toContain("SET status = 'processing'");
    expect(MIGRACION).toContain("attempts = j.attempts + 1");
  });

  it("10. Sin job_id el modo batch conserva orden, límites y parámetros anteriores", async () => {
    expect(interpretarSolicitudProcesador({}).ok).toBe(true);
    const vacio = interpretarSolicitudProcesador({});
    if (vacio.ok) expect(vacio.solicitud).toEqual({ jobId: null, batchSize: 5 });

    const cinco = interpretarSolicitudProcesador({ batch_size: 5 });
    if (cinco.ok) expect(cinco.solicitud).toEqual({ jobId: null, batchSize: 5 });
    const alto = interpretarSolicitudProcesador({ batch_size: 100 });
    if (alto.ok) expect(alto.solicitud.batchSize).toBe(20);
    const cero = interpretarSolicitudProcesador({ batch_size: 0 });
    if (cero.ok) expect(cero.solicitud.batchSize).toBe(1);
    const negativo = interpretarSolicitudProcesador({ batch_size: -3 });
    if (negativo.ok) expect(negativo.solicitud.batchSize).toBe(1);

    expect(parametrosReclamo("worker-1", null)).toEqual({ p_worker_id: "worker-1" });
    const { cliente, rpc } = clienteRpc({
      data: { job_id: JOB_A, interaction_id: INTERACTION_A },
      error: null,
    });
    const reclamo = await reclamarTrabajo(cliente, "worker-1", null);
    expect(reclamo.ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith("reclamar_customer_interaction_job", {
      p_worker_id: "worker-1",
    });
    expect(rpc.mock.calls[0][1]).not.toHaveProperty("p_job_id");

    expect(MIGRACION).toMatch(
      /ELSE[\s\S]*ORDER BY j\.available_at, j\.created_at[\s\S]*FOR UPDATE OF j SKIP LOCKED[\s\S]*LIMIT 1/,
    );
  });

  it("11. Los controles de privacidad fail-closed siguen funcionando", () => {
    const preparado = prepararAnalisisComunicacion({
      role: "customer",
      channel: "email",
      content: "Mi RFC es pendiente de captura",
    });
    expect(preparado.ok).toBe(false);
    if (!preparado.ok) expect(preparado.codigo).toBe("residuo_sensible_detectado");
  });

  it("12. Errores de reclamación no producen reclamaciones alternativas", async () => {
    const errorRpc = clienteRpc({ data: null, error: { message: "fallo simulado" } });
    const r1 = await reclamarTrabajo(errorRpc.cliente, "worker-1", JOB_A);
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error).toContain("No se pudo reclamar trabajo");
    expect(errorRpc.rpc).toHaveBeenCalledTimes(1);

    const lanza = vi.fn(async () => {
      throw new Error("red caída");
    });
    const clienteLanza: ClienteRpcReclamo = { rpc: lanza };
    const r2 = await reclamarTrabajo(clienteLanza, "worker-1", JOB_A);
    expect(r2.ok).toBe(false);
    expect(lanza).toHaveBeenCalledTimes(1);

    const malformado = clienteRpc({ data: "no-objeto", error: null });
    const r3 = await reclamarTrabajo(malformado.cliente, "worker-1", JOB_A);
    expect(r3.ok).toBe(false);
    expect(malformado.rpc).toHaveBeenCalledTimes(1);
  });

  it("13. Contrato SQL: firma opcional, recuperación de expirados, permisos y atomicidad", () => {
    expect(MIGRACION).toContain(
      "CREATE OR REPLACE FUNCTION public.reclamar_customer_interaction_job(\n  p_worker_id text,\n  p_job_id uuid DEFAULT NULL\n)",
    );
    expect(MIGRACION).toContain("DROP FUNCTION IF EXISTS public.reclamar_customer_interaction_job(text);");
    expect(MIGRACION).toContain("SECURITY DEFINER");
    expect(MIGRACION).toContain("SET search_path = pg_catalog, public");
    expect(MIGRACION).toContain("locked_at < now() - interval '15 minutes'");
    expect(MIGRACION).toContain("AND j.content_hash = i.content_hash");
    expect(MIGRACION).toContain("AND i.processing_status IN ('pending', 'error')");
    expect(MIGRACION).toContain("REVOKE ALL ON FUNCTION public.reclamar_customer_interaction_job(text, uuid)");
    expect(MIGRACION).toContain("FROM PUBLIC, anon, authenticated;");
    expect(MIGRACION).toContain("GRANT EXECUTE ON FUNCTION public.reclamar_customer_interaction_job(text, uuid)");
    expect(MIGRACION).toContain("TO service_role;");
  });
});
