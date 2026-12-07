-- Mejorar el trigger para prevenir duplicación de toner tracking
DROP TRIGGER IF EXISTS trigger_create_toner_tracking ON assets;

-- Recrear el trigger con protección contra duplicación
CREATE OR REPLACE FUNCTION public.create_toner_tracking_for_toner_asset()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    equipment_type_name TEXT;
    purchase_record RECORD;
    existing_tracking_count INTEGER;
BEGIN
    -- Obtener el nombre del tipo de equipamiento
    SELECT et.name INTO equipment_type_name
    FROM equipment_types et
    WHERE et.id = NEW.equipment_type_id;
    
    -- Si es un tóner, verificar si ya existe un registro de seguimiento
    IF equipment_type_name = 'Tóner' THEN
        -- Verificar si ya existe un registro de toner_tracking para este activo
        SELECT COUNT(*) INTO existing_tracking_count
        FROM toner_tracking 
        WHERE asset_id = NEW.id;
        
        -- Solo crear si no existe un registro previo
        IF existing_tracking_count = 0 THEN
            -- Obtener datos de la compra asociada
            SELECT p.date, p.total_sin_iva, p.id
            INTO purchase_record
            FROM purchases p
            WHERE p.id = NEW.purchase_id;
            
            -- Crear el registro en toner_tracking
            INSERT INTO toner_tracking (
                asset_id,
                toner_description,
                business_unit_id,
                purchase_id,
                toner_cost,
                installation_date,
                status,
                created_at,
                updated_at
            ) VALUES (
                NEW.id,
                NEW.description,
                NEW.business_unit_id,
                NEW.purchase_id,
                purchase_record.total_sin_iva,
                NULL, -- Se establecerá cuando cambie a 'instalado'
                'en_stock',
                NOW(),
                NOW()
            );
        END IF;
    END IF;
    
    RETURN NEW;
END;
$function$;

-- Recrear el trigger
CREATE TRIGGER trigger_create_toner_tracking
    BEFORE INSERT ON assets
    FOR EACH ROW
    EXECUTE FUNCTION public.create_toner_tracking_for_toner_asset();