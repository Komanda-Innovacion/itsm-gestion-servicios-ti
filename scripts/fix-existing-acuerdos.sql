-- Fix existing acuerdos created from action items that are missing:
-- 1. Estado (status from action item)
-- 2. Responsable (when guest_assigned_to matches a profile name)

-- Fix estado: map action item status to acuerdo estado
UPDATE acuerdos a
SET estado = CASE mai.status
    WHEN 'pendiente' THEN 'pendiente'
    WHEN 'en_progreso' THEN 'en_proceso'
    WHEN 'completada' THEN 'completado'
    WHEN 'cancelada' THEN 'cancelado'
    ELSE 'pendiente'
  END,
  fecha_completado = CASE WHEN mai.status = 'completada' THEN mai.completed_at ELSE a.fecha_completado END,
  porcentaje_avance = CASE WHEN mai.status = 'completada' THEN 100 ELSE a.porcentaje_avance END
FROM meeting_action_items mai
WHERE mai.acuerdo_id = a.id
  AND a.origen = 'minuta';

-- Fix responsable: match guest_assigned_to (text name) to profiles by full_name
UPDATE acuerdos a
SET responsable_principal = p.id
FROM meeting_action_items mai
  JOIN profiles p ON LOWER(TRIM(p.full_name)) = LOWER(TRIM(mai.guest_assigned_to))
WHERE mai.acuerdo_id = a.id
  AND a.responsable_principal IS NULL
  AND mai.guest_assigned_to IS NOT NULL;

-- For unmatched guest names, store them in descripcion
UPDATE acuerdos a
SET descripcion = CONCAT('Responsable: ', mai.guest_assigned_to)
FROM meeting_action_items mai
WHERE mai.acuerdo_id = a.id
  AND a.responsable_principal IS NULL
  AND a.origen = 'minuta'
  AND mai.guest_assigned_to IS NOT NULL
  AND (a.descripcion IS NULL OR a.descripcion = '');
