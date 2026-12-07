
-- Agregar trigger para crear automáticamente registros de tóner cuando se crea un activo de tipo tóner
CREATE OR REPLACE FUNCTION create_toner_tracking_for_toner_asset()
RETURNS TRIGGER AS $$
DECLARE
    equipment_type_name TEXT;
    purchase_record RECORD;
BEGIN
    -- Obtener el nombre del tipo de equipamiento
    SELECT et.name INTO equipment_type_name
    FROM equipment_types et
    WHERE et.id = NEW.equipment_type_id;
    
    -- Si es un tóner, crear el registro de seguimiento automáticamente
    IF equipment_type_name = 'Tóner' THEN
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
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Crear el trigger
CREATE TRIGGER trigger_create_toner_tracking
    AFTER INSERT ON assets
    FOR EACH ROW
    EXECUTE FUNCTION create_toner_tracking_for_toner_asset();

-- Función para manejar cambios de estado en toner_tracking
CREATE OR REPLACE FUNCTION handle_toner_status_change()
RETURNS TRIGGER AS $$
DECLARE
    last_counter INTEGER;
BEGIN
    -- Si el estado cambia a 'instalado'
    IF NEW.status = 'instalado' AND OLD.status != 'instalado' THEN
        -- Obtener el último contador de la misma unidad de negocio
        SELECT final_counter INTO last_counter
        FROM toner_tracking
        WHERE business_unit_id = NEW.business_unit_id
            AND id != NEW.id
            AND final_counter IS NOT NULL
            AND status = 'agotado'
        ORDER BY depletion_date DESC
        LIMIT 1;
        
        -- Si no hay contador previo, usar 0
        IF last_counter IS NULL THEN
            last_counter := 0;
        END IF;
        
        -- Actualizar el contador inicial si no está establecido
        IF NEW.initial_counter IS NULL THEN
            NEW.initial_counter := last_counter;
        END IF;
        
        -- Establecer fecha de instalación si no está establecida
        IF NEW.installation_date IS NULL THEN
            NEW.installation_date := CURRENT_DATE;
        END IF;
    END IF;
    
    -- Si el estado cambia a 'agotado'
    IF NEW.status = 'agotado' AND OLD.status != 'agotado' THEN
        -- Establecer fecha de agotamiento si no está establecida
        IF NEW.depletion_date IS NULL THEN
            NEW.depletion_date := CURRENT_DATE;
        END IF;
        
        -- Desactivar el activo asociado si existe
        IF NEW.asset_id IS NOT NULL THEN
            UPDATE assets 
            SET status = 'Inactivo', 
                deactivation_date = NOW(),
                deactivation_reason = 'Tóner agotado - desactivación automática'
            WHERE id = NEW.asset_id;
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Crear el trigger para cambios de estado
CREATE TRIGGER trigger_handle_toner_status_change
    BEFORE UPDATE ON toner_tracking
    FOR EACH ROW
    EXECUTE FUNCTION handle_toner_status_change();
