-- ============================================================================
-- FK tickets.policy_tier_snapshot -> policy_plans.code
-- ============================================================================
-- El frontend (ticketCrudService.ts) embebe `policy_plans!policy_tier_snapshot(...)`
-- en el listado y el detalle de tickets. PostgREST exige una FK real para
-- resolver ese embed; sin ella la consulta devolvía HTTP 400 y la UI mostraba
-- "error al cargar tickets".
--
-- policy_tier_snapshot es un snapshot del `code` del plan (migración
-- 20261210000000_b2b_accounts_branches_policies.sql), por lo que la FK apunta
-- a policy_plans.code (columna UNIQUE), no a policy_plans.id.
--
-- NOTA: ya aplicada en remoto el 2026-12-21 mediante SQL directo (junto con la
-- restauración de otros objetos de migraciones registradas pero no aplicadas:
-- sistema de auditoría 20260729000000, ticket_stats y secuencia de folios
-- 20261105000000/20261105000001, e índices de rendimiento). Este DO block es
-- idempotente para entornos nuevos o re-ejecuciones de `supabase db push`.
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'tickets_policy_tier_snapshot_fkey'
  ) THEN
    ALTER TABLE public.tickets
      ADD CONSTRAINT tickets_policy_tier_snapshot_fkey
      FOREIGN KEY (policy_tier_snapshot) REFERENCES public.policy_plans (code);
  END IF;
END $$;
