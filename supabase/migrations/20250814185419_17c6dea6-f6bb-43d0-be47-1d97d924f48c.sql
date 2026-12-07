-- Fix the timing issue with the toner tracking trigger
-- The trigger should run AFTER INSERT, not during
DROP TRIGGER IF EXISTS create_toner_tracking_trigger ON assets;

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
            
            -- Crear el registro en toner_tracking SOLO si el asset ya está confirmado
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
                COALESCE(purchase_record.total_sin_iva, 0),
                NULL, -- Se establecerá cuando cambie a 'instalado'
                'en_stock',
                NOW(),
                NOW()
            );
        END IF;
    END IF;
    
    RETURN NEW;
EXCEPTION
    WHEN OTHERS THEN
        -- Log the error but don't fail the asset creation
        RAISE WARNING 'Failed to create toner tracking for asset %: %', NEW.id, SQLERRM;
        RETURN NEW;
END;
$function$;

-- Create the trigger to run AFTER INSERT with proper timing
CREATE TRIGGER create_toner_tracking_trigger
    AFTER INSERT ON assets
    FOR EACH ROW
    EXECUTE FUNCTION create_toner_tracking_for_toner_asset();