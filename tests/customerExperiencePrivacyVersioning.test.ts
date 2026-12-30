import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import {
  claveLogicaAnalisis,
  esAnalisisVigente,
  PROMPT_VERSION,
  requiereReprocesamiento,
  SANITIZER_VERSION,
  SANITIZER_VERSION_LEGACY,
  SCHEMA_VERSION,
  VERSIONES_ACTUALES,
} from "../supabase/functions/_shared/customer-experience.ts";

const RAIZ = process.cwd();
const MIGRACION = readFileSync(
  join(RAIZ, "supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql"),
  "utf-8",
);

describe("H-23-01 — integridad del versionado del sanitizador (contrato SQL/TS)", () => {
  it("A. payload sin sanitizer_version se registra como legacy 1.0, nunca como 2.0", () => {
    expect(MIGRACION).toMatch(
      /v_sanitizer_version := COALESCE\(\s*NULLIF\(btrim\(p_analysis->>'sanitizer_version'\), ''\),\s*'1\.0'\s*\);/,
    );
    expect(MIGRACION).not.toContain("v_target_sanitizer");
    expect(MIGRACION).not.toMatch(
      /sanitizer_version[^\n]*v_target_sanitizer/,
    );
    // Un análisis legacy no es vigente para la versión objetivo actual.
    expect(SANITIZER_VERSION_LEGACY).toBe("1.0");
    expect(SANITIZER_VERSION).toBe("2.1");
    expect(
      esAnalisisVigente({
        prompt_version: PROMPT_VERSION,
        schema_version: SCHEMA_VERSION,
        sanitizer_version: SANITIZER_VERSION_LEGACY,
      }),
    ).toBe(false);
  });

  it("B. payload con sanitizer_version=1.0 se respeta y queda obsoleto", () => {
    expect(MIGRACION).toContain("NULLIF(btrim(p_analysis->>'sanitizer_version'), '')");
    expect(
      esAnalisisVigente({
        prompt_version: PROMPT_VERSION,
        schema_version: SCHEMA_VERSION,
        sanitizer_version: "1.0",
      }),
    ).toBe(false);
    expect(
      requiereReprocesamiento({
        prompt_version: PROMPT_VERSION,
        schema_version: SCHEMA_VERSION,
        sanitizer_version: "1.0",
      }),
    ).toBe(true);
  });

  it("C. payload con la versión actual del sanitizador es vigente e idempotente", () => {
    expect(
      esAnalisisVigente({
        prompt_version: PROMPT_VERSION,
        schema_version: SCHEMA_VERSION,
        sanitizer_version: SANITIZER_VERSION,
      }),
    ).toBe(true);
    expect(claveLogicaAnalisis("int-1", "hash-1")).toBe(
      claveLogicaAnalisis("int-1", "hash-1", VERSIONES_ACTUALES),
    );
    // Un análisis 2.0 histórico sigue siendo conservado, pero deja de ser
    // vigente frente a 2.1 para exigir reprocesamiento controlado.
    expect(
      esAnalisisVigente({
        prompt_version: PROMPT_VERSION,
        schema_version: SCHEMA_VERSION,
        sanitizer_version: "2.0",
      }),
    ).toBe(false);
  });

  it("D. registro histórico sin versión se distingue de uno procesado con la versión actual", () => {
    expect(MIGRACION).toMatch(
      /ADD COLUMN IF NOT EXISTS sanitizer_version text NOT NULL DEFAULT '1\.0'/,
    );
    expect(
      esAnalisisVigente({
        prompt_version: PROMPT_VERSION,
        schema_version: SCHEMA_VERSION,
      }),
    ).toBe(false);
    expect(
      esAnalisisVigente({
        prompt_version: PROMPT_VERSION,
        schema_version: SCHEMA_VERSION,
        sanitizer_version: SANITIZER_VERSION,
      }),
    ).toBe(true);
  });

  it("E. registro obsoleto es detectado para reprocesamiento", () => {
    expect(MIGRACION).toContain("public.customer_experience_analyses_obsoletas");
    expect(MIGRACION).toMatch(
      /latest\.sanitizer_version IS DISTINCT FROM v\.sanitizer_version/,
    );
    expect(
      requiereReprocesamiento({
        prompt_version: PROMPT_VERSION,
        schema_version: SCHEMA_VERSION,
        sanitizer_version: "1.0",
      }),
    ).toBe(true);
  });

  it("F. reintento del mismo análisis conserva clave lógica y UPSERT por versión", () => {
    const clave = claveLogicaAnalisis("int-2", "hash-2");
    expect(clave).toContain(`|${SANITIZER_VERSION}`);
    expect(clave).toBe(claveLogicaAnalisis("int-2", "hash-2"));
    expect(MIGRACION).toContain(
      "ON CONFLICT (interaction_id, content_hash, prompt_version, schema_version, sanitizer_version)",
    );
  });

  it("G. migración aplicada antes de actualizar Edge Functions no certifica 2.0", () => {
    // La Edge antigua no enviaba sanitizer_version; el SQL nuevo debe usar 1.0
    // y, por tanto, el análisis resultante sigue siendo reprocesable.
    const payloadAntiguo: Record<string, unknown> = {
      prompt_version: PROMPT_VERSION,
      schema_version: SCHEMA_VERSION,
    };
    expect(payloadAntiguo.sanitizer_version).toBeUndefined();
    expect(MIGRACION).toContain("'1.0'");
    expect(MIGRACION).not.toMatch(/,\s*v_target_sanitizer\b/);
    expect(
      esAnalisisVigente({
        prompt_version: PROMPT_VERSION,
        schema_version: SCHEMA_VERSION,
        sanitizer_version: SANITIZER_VERSION_LEGACY,
      }),
    ).toBe(false);
  });
});

describe("H-23-05 — alertas ligadas al análisis vigente (contrato SQL)", () => {
  it("actualiza la alerta activa sin duplicarla y registra evento de trazabilidad", () => {
    expect(MIGRACION).toContain("'alerts_updated'");
    expect(MIGRACION).toContain("'alerts_obsolete'");
    expect(MIGRACION).toContain("'reprocesamiento_version'");
    expect(MIGRACION).toContain("'analysis_id_anterior', v_old_analysis_id");
    expect(MIGRACION).toContain("'sanitizer_version_anterior', v_old_sanitizer_version");
    expect(MIGRACION).toMatch(
      /UPDATE public\.customer_experience_alerts\s+SET analysis_id = v_analysis_id,\s+severity = v_new_severity,[\s\S]*?evidence = v_new_evidence,\s+recommendation = v_new_recommendation,/,
    );
  });

  it("resuelve automáticamente alertas que el análisis vigente ya no justifica", () => {
    expect(MIGRACION).toContain("'alerta_obsoleta_por_reprocesamiento'");
    expect(MIGRACION).toMatch(
      /SET status = 'resolved',\s+resolved_at = now\(\),\s+updated_at = now\(\)/,
    );
    expect(MIGRACION).toContain(
      "NOT (a.alert_type = ANY (v_tipos_vigentes))",
    );
    expect(MIGRACION).not.toContain("DELETE FROM public.customer_experience_alerts");
  });
});

describe("H-23-06 — concurrencia y reprocesamiento (contrato SQL)", () => {
  it("bloquea trabajo antes que interacción con SKIP LOCKED y omite processing", () => {
    expect(MIGRACION).toMatch(
      /FROM public\.customer_interaction_jobs j\s+WHERE j\.interaction_id = v_fila\.id\s+AND j\.content_hash = v_fila\.content_hash\s+FOR UPDATE SKIP LOCKED;/,
    );
    expect(MIGRACION).toContain("v_job_status = 'processing'");
    expect(MIGRACION).toContain("WHERE public.customer_interaction_jobs.status <> 'processing'");
    expect(MIGRACION).toContain("AND status <> 'processing'");
    expect(MIGRACION).toContain("'omitidos_ocupados'");
  });

  it("preserva attempts de trabajos pending y solo lo reinicia al reencolar cerrados", () => {
    expect(MIGRACION).toMatch(
      /WHEN public\.customer_interaction_jobs\.status = 'pending'\s+THEN public\.customer_interaction_jobs\.attempts/,
    );
    expect(MIGRACION).toMatch(
      /-- Trabajo aún no reclamado: conservar attempts/,
    );
    expect(MIGRACION).toMatch(
      /-- completed\/error\/dead_letter reencolado explícitamente/,
    );
    expect(MIGRACION).toContain("'obsoletos_detectados'");
    expect(MIGRACION).toContain("'dead_letter_rehabilitados'");
  });

  it("registrar_customer_interaction cierra trabajos pendientes huérfanos sin tocar dead_letter/processing", () => {
    expect(MIGRACION).toContain("Análisis vigente ya disponible");
    expect(MIGRACION).toMatch(
      /WHERE interaction_id = v_id\s+AND content_hash = v_hash\s+AND status IN \('pending', 'error'\);/,
    );
    expect(MIGRACION).toContain("IF v_current_status IN ('dead_letter', 'processing') THEN");
  });
});

describe("H-25-01 — idempotencia de alertas en reintentos", () => {
  it("compara campos relevantes de forma NULL-safe antes de actualizar o auditar", () => {
    expect(MIGRACION).toMatch(
      /IF v_existente\.analysis_id IS NOT DISTINCT FROM v_analysis_id\s+AND v_existente\.severity IS NOT DISTINCT FROM v_new_severity\s+AND v_existente\.title IS NOT DISTINCT FROM v_new_title\s+AND v_existente\.description IS NOT DISTINCT FROM v_new_description\s+AND v_existente\.evidence IS NOT DISTINCT FROM v_new_evidence\s+AND v_existente\.recommendation IS NOT DISTINCT FROM v_new_recommendation THEN\s+CONTINUE;/,
    );
    expect(MIGRACION).toContain("'actualizacion_mismo_analisis'");
    expect(MIGRACION).not.toMatch(
      /UPDATE public\.customer_experience_alerts\s+SET analysis_id = v_analysis_id,[\s\S]*?evidence = COALESCE\(v_alert->'evidence'/,
    );
  });

  it("solo registra updated cuando analysis_id o campos de alerta cambian realmente", () => {
    const bloque = MIGRACION.slice(
      MIGRACION.indexOf("IF v_existente.id IS NOT NULL THEN"),
      MIGRACION.indexOf("ELSE\n      -- Si existe una alerta histórica cerrada"),
    );
    expect(bloque).toContain("IS NOT DISTINCT FROM v_new_evidence");
    expect(bloque.indexOf("CONTINUE;")).toBeLessThan(bloque.indexOf("UPDATE public.customer_experience_alerts"));
    expect(bloque.indexOf("UPDATE public.customer_experience_alerts")).toBeLessThan(
      bloque.indexOf("INSERT INTO public.customer_experience_alert_events"),
    );
  });

  it("la resolución automática de obsoletas conserva el filtro por alertas activas", () => {
    expect(MIGRACION).toContain("AND a.status IN ('new', 'acknowledged', 'in_progress')");
    expect(MIGRACION).toContain("'alerta_obsoleta_por_reprocesamiento'");
  });
});

describe("H-25-02 — contrato de permisos de registrar_customer_interaction", () => {
  it("mantiene EXECUTE restringido al owner y documenta que service_role no lo necesita", () => {
    expect(MIGRACION).not.toMatch(
      /GRANT EXECUTE ON FUNCTION public\.registrar_customer_interaction/,
    );
    expect(MIGRACION).toMatch(
      /-- Las funciones internas siguen siendo ejecutables solo por su dueño[\s\S]*?service_role[\s\S]*?no requiere ni recibe EXECUTE directo/,
    );
    expect(MIGRACION).toMatch(
      /REVOKE ALL ON FUNCTION public\.registrar_customer_interaction\([\s\S]*?\) FROM PUBLIC, anon, authenticated;/,
    );
  });
});

describe("H-23-07 — recarga de esquema y operación de migración", () => {
  it("incluye NOTIFY pgrst y documenta bloqueo de DROP/ADD CONSTRAINT", () => {
    expect(MIGRACION).toContain("NOTIFY pgrst, 'reload schema';");
    expect(MIGRACION).toContain("DROP CONSTRAINT IF EXISTS customer_sentiment_analyses_version_unique");
    expect(MIGRACION).toContain("ADD CONSTRAINT customer_sentiment_analyses_version_unique");
    expect(MIGRACION).toContain("ventana controlada");
    expect(MIGRACION).toContain("TRANSICIÓN DE VERSIONES");
  });
});

describe("Fase 4.21-A — migración preparada de versiones objetivo 2.1 (revisión estática)", () => {
  const MIGRACION_VERSIONES = readFileSync(
    join(
      RAIZ,
      "supabase/migrations/20261230120000_update_customer_experience_processing_versions.sql",
    ),
    "utf-8",
  );

  it("actualiza exclusivamente las tres claves de versión de experiencia mediante upsert idempotente", () => {
    expect(MIGRACION_VERSIONES).toContain("'ia_experiencia_prompt_version'");
    expect(MIGRACION_VERSIONES).toContain("'ia_experiencia_schema_version'");
    expect(MIGRACION_VERSIONES).toContain("'ia_experiencia_sanitizer_version'");
    expect(MIGRACION_VERSIONES).toMatch(
      /'ia_experiencia_prompt_version',\s*'1\.2',\s*'texto'/,
    );
    expect(MIGRACION_VERSIONES).toMatch(
      /'ia_experiencia_schema_version',\s*'1\.1',\s*'texto'/,
    );
    expect(MIGRACION_VERSIONES).toMatch(
      /'ia_experiencia_sanitizer_version',\s*'2\.1',\s*'texto'/,
    );
    expect(MIGRACION_VERSIONES).toContain("INSERT INTO public.knowledge_config");
    expect(MIGRACION_VERSIONES).toContain("ON CONFLICT (clave) DO UPDATE SET");
    expect(MIGRACION_VERSIONES).toContain("valor = EXCLUDED.valor");
    expect(MIGRACION_VERSIONES).toContain("COALESCE(kc.tipo, EXCLUDED.tipo)");
    expect(MIGRACION_VERSIONES).toContain("COALESCE(kc.descripcion, EXCLUDED.descripcion)");
    expect(MIGRACION_VERSIONES).toContain("updated_at = now()");
  });

  it("redefine la función con fallbacks 1.2/1.1/2.1 y conserva sus controles de seguridad", () => {
    expect(MIGRACION_VERSIONES).toContain(
      "CREATE OR REPLACE FUNCTION public.customer_experience_processing_versions()",
    );
    expect(MIGRACION_VERSIONES).toContain(
      "RETURNS TABLE (prompt_version text, schema_version text, sanitizer_version text)",
    );
    expect(MIGRACION_VERSIONES).toContain("LANGUAGE sql");
    expect(MIGRACION_VERSIONES).toContain("STABLE");
    expect(MIGRACION_VERSIONES).toContain("SECURITY DEFINER");
    expect(MIGRACION_VERSIONES).toContain("SET search_path = pg_catalog, public");
    expect(MIGRACION_VERSIONES).toContain("'1.2'");
    expect(MIGRACION_VERSIONES).toContain("'1.1'");
    expect(MIGRACION_VERSIONES).toContain("'2.1'");
    expect(MIGRACION_VERSIONES).not.toContain("'1.0'");
    expect(MIGRACION_VERSIONES).not.toContain("'2.0'");
    expect(MIGRACION_VERSIONES).toMatch(
      /REVOKE ALL ON FUNCTION public\.customer_experience_processing_versions\(\)\s+FROM PUBLIC, anon, authenticated;/,
    );
    expect(MIGRACION_VERSIONES).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.customer_experience_processing_versions\(\)\s+TO service_role;/,
    );
    expect(MIGRACION_VERSIONES).toContain("NOTIFY pgrst, 'reload schema';");
    expect((MIGRACION_VERSIONES.match(/\$\$/g) ?? []).length).toBe(2);
  });

  it("no contiene operaciones destructivas, cambios operativos ni activación de IA/cron", () => {
    expect(MIGRACION_VERSIONES).not.toMatch(/\bDELETE\b/i);
    expect(MIGRACION_VERSIONES).not.toMatch(/\bTRUNCATE\b/i);
    expect(MIGRACION_VERSIONES).not.toMatch(/\bDROP\b/i);
    expect(MIGRACION_VERSIONES).not.toMatch(/\bALTER\s+TABLE\b/i);
    expect(MIGRACION_VERSIONES).not.toMatch(/\bCREATE\s+POLICY\b/i);
    expect(MIGRACION_VERSIONES).not.toContain("'ia_experiencia_habilitado'");
    expect(MIGRACION_VERSIONES).not.toMatch(/cron\.(?:schedule|unschedule)/i);
    expect(MIGRACION_VERSIONES).not.toMatch(/reprocesar_customer_experience/i);
    expect(MIGRACION_VERSIONES).not.toMatch(/UPDATE\s+public\.(?:customer_sentiment_analyses|customer_interaction_jobs|customer_experience_alerts|customer_interactions|tickets)\b/i);
  });
});
