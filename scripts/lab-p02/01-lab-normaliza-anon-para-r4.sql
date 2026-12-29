-- ============================================================================
-- LABORATORIO P0.2 — Normalización de privilegios de anon para aplicar R4.
--
-- ESTE ARCHIVO ES UNA PIEZA DE LABORATORIO, NO UNA MIGRACIÓN DEL PROYECTO.
--
-- Motivo (hallazgo reproducible de FASE 1): la migración real aplicada
-- 20261209153052 ejecuta
--     GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
-- que otorga a `anon` privilegios sobre ticket_comments, ticket_history,
-- ticket_attachments, contacts y helpdesk_clients. La migración R4
-- (20261224000000, preparada y SIN aplicar) valida en su interior que `anon`
-- NO tenga privilegios sobre esas cinco tablas, por lo que R4 ABORTA si se
-- aplica sobre una base con 20261209153052 aplicada (error reproducido y
-- documentado en el informe P0.2).
--
-- Este paso reproduce el estado final previsto (anon sin acceso a las cinco
-- tablas del helpdesk) para que R4 pueda aplicarse con SU validación intacta.
-- La corrección real de producción (REVOKE previo o ajuste de
-- 20261209153052) es una decisión humana fuera del alcance de P0.2.
-- ============================================================================

REVOKE ALL ON public.ticket_comments    FROM anon;
REVOKE ALL ON public.ticket_history     FROM anon;
REVOKE ALL ON public.ticket_attachments FROM anon;
REVOKE ALL ON public.contacts           FROM anon;
REVOKE ALL ON public.helpdesk_clients   FROM anon;
