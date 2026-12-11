-- ============================================================================
-- Alta de contacto al vuelo (Create on the fly) desde los formularios de
-- "Nuevo ticket" y "Atención telefónica" (Autocomplete with Lookup).
--
-- Problema: contacts.account_id es obligatorio y la RLS de las tablas B2B
-- (accounts, branches, contacts, contact_branches) solo permite escribir a
-- admin/owner (public.is_admin()), pero los técnicos también registran
-- tickets y atenciones telefónicas. Un INSERT directo desde el cliente
-- fallaría para ellos.
--
-- Solución: RPC SECURITY DEFINER transaccional que, en una sola llamada,
-- opcionalmente crea la cuenta, opcionalmente crea la sucursal, crea el
-- contacto y lo asigna a la sucursal. Solo puede ejecutarla el personal de
-- soporte (public.is_technician_or_admin()).
--
-- Nota de sucursal: la creada al vuelo nace con operational_status =
-- 'production' porque public.get_contact_accessible_branches solo devuelve
-- sucursales en producción; sin esto, el contacto quedaría sin sucursales
-- accesibles y el formulario no podría continuar. Su póliza/SLA se
-- configura después en Ajustes del Help Desk (sin póliza aplica el cálculo
-- por defecto de calculate_ticket_priority).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_contact_on_the_fly(
    p_full_name TEXT,
    p_email TEXT DEFAULT NULL,
    p_phone TEXT DEFAULT NULL,
    p_role TEXT DEFAULT 'operator',
    p_notes TEXT DEFAULT NULL,
    p_account_id UUID DEFAULT NULL,
    p_new_account_name TEXT DEFAULT NULL,
    p_branch_id UUID DEFAULT NULL,
    p_new_branch_name TEXT DEFAULT NULL,
    p_all_branches_access BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (
    contact_id UUID,
    account_id UUID,
    branch_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_account_id UUID := p_account_id;
    v_branch_id UUID := p_branch_id;
    v_contact_id UUID;
    v_role TEXT := COALESCE(NULLIF(trim(p_role), ''), 'operator');
    v_all_branches BOOLEAN := COALESCE(p_all_branches_access, FALSE);
BEGIN
    -- 1. Solo personal de soporte autenticado (admin/owner/tecnico)
    IF auth.uid() IS NULL OR NOT public.is_technician_or_admin() THEN
        RAISE EXCEPTION 'No tienes permiso para crear contactos desde un formulario. Se requiere personal de soporte técnico o administración.'
            USING ERRCODE = '42501';
    END IF;

    -- 2. Validaciones básicas
    IF p_full_name IS NULL OR trim(p_full_name) = '' THEN
        RAISE EXCEPTION 'El nombre completo del contacto es obligatorio.'
            USING ERRCODE = '22023';
    END IF;

    IF v_role NOT IN ('operator', 'manager', 'corporate', 'billing_approver') THEN
        RAISE EXCEPTION 'El rol "%" no es válido. Usa: operator, manager, corporate o billing_approver.', v_role
            USING ERRCODE = '22023';
    END IF;

    -- 3. Cuenta: existente o nueva
    IF v_account_id IS NULL THEN
        IF p_new_account_name IS NULL OR trim(p_new_account_name) = '' THEN
            RAISE EXCEPTION 'Indica una cuenta existente o el nombre de una cuenta nueva.'
                USING ERRCODE = '22023';
        END IF;

        INSERT INTO public.accounts (commercial_name)
        VALUES (trim(p_new_account_name))
        RETURNING id INTO v_account_id;
    ELSE
        IF NOT EXISTS (SELECT 1 FROM public.accounts WHERE id = v_account_id) THEN
            RAISE EXCEPTION 'La cuenta indicada no existe.'
                USING ERRCODE = '23503';
        END IF;
    END IF;

    -- 4. Sucursal: existente, nueva, o ninguna solo si hay acceso total
    IF v_branch_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.branches
            WHERE id = v_branch_id AND account_id = v_account_id
        ) THEN
            RAISE EXCEPTION 'La sucursal indicada no pertenece a la cuenta seleccionada.'
                USING ERRCODE = '23503';
        END IF;
    ELSIF p_new_branch_name IS NOT NULL AND trim(p_new_branch_name) <> '' THEN
        INSERT INTO public.branches (account_id, name, operational_status)
        VALUES (v_account_id, trim(p_new_branch_name), 'production')
        RETURNING id INTO v_branch_id;
    ELSIF NOT v_all_branches THEN
        RAISE EXCEPTION 'Indica una sucursal existente o el nombre de una sucursal nueva.'
            USING ERRCODE = '22023';
    END IF;

    -- 5. Duplicado por correo dentro de la cuenta (índice único parcial)
    IF p_email IS NOT NULL AND trim(p_email) <> '' AND EXISTS (
        SELECT 1 FROM public.contacts
        WHERE account_id = v_account_id
          AND lower(email) = lower(trim(p_email))
    ) THEN
        RAISE EXCEPTION 'Ya existe un contacto con el correo % en esta cuenta. Búscalo en el autocompletado antes de crearlo.', trim(p_email)
            USING ERRCODE = '23505';
    END IF;

    -- 6. Contacto
    INSERT INTO public.contacts (
        account_id,
        full_name,
        email,
        phone,
        role,
        all_branches_access,
        notes
    ) VALUES (
        v_account_id,
        trim(p_full_name),
        NULLIF(trim(p_email), ''),
        NULLIF(trim(p_phone), ''),
        v_role::public.contact_role,
        v_all_branches,
        NULLIF(trim(p_notes), '')
    )
    RETURNING id INTO v_contact_id;

    -- 7. Asignación a la sucursal (si aplica)
    IF v_branch_id IS NOT NULL AND NOT v_all_branches THEN
        INSERT INTO public.contact_branches (contact_id, branch_id)
        VALUES (v_contact_id, v_branch_id)
        ON CONFLICT DO NOTHING;
    END IF;

    RETURN QUERY SELECT v_contact_id, v_account_id, v_branch_id;
END;
$$;

-- Solo usuarios autenticados; el control de rol vive dentro de la función
REVOKE ALL ON FUNCTION public.create_contact_on_the_fly(TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT, UUID, TEXT, BOOLEAN) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_contact_on_the_fly(TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT, UUID, TEXT, BOOLEAN) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_contact_on_the_fly(TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT, UUID, TEXT, BOOLEAN) TO authenticated;

NOTIFY pgrst, 'reload schema';
