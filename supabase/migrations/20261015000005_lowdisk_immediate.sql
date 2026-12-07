-- LOW_DISK: ticket inmediato al detectarse (<10% libre es riesgo operativo).
-- persistence_minutes=0 => el evaluador crea/actualiza el ticket en la siguiente
-- corrida horaria sin periodo de espera. La deduplicación por correlation_key
-- evita tickets repetidos.
UPDATE public.endpoint_rules
SET persistence_minutes = 0, updated_at = NOW()
WHERE rule_code = 'LOW_DISK';
