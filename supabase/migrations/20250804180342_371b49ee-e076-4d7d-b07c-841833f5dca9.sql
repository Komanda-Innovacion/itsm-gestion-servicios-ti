-- Limpiar políticas conflictivas y crear políticas consistentes

-- PURCHASES: Limpiar políticas duplicadas
DROP POLICY IF EXISTS "Allow full access to purchases" ON public.purchases;
DROP POLICY IF EXISTS "Only admins can modify purchases" ON public.purchases;
DROP POLICY IF EXISTS "Allow admins to modify purchases" ON public.purchases;

-- Crear políticas limpias para purchases
DROP POLICY IF EXISTS "authenticated_users_can_view_purchases" ON public.purchases;
CREATE POLICY "authenticated_users_can_view_purchases" 
ON public.purchases FOR SELECT 
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "admins_can_modify_purchases" ON public.purchases;
CREATE POLICY "admins_can_modify_purchases" 
ON public.purchases FOR ALL 
USING (is_admin()) 
WITH CHECK (is_admin());

-- ASSETS: Limpiar políticas duplicadas
DROP POLICY IF EXISTS "Allow full access to assets" ON public.assets;
DROP POLICY IF EXISTS "Only admins can modify assets" ON public.assets;
DROP POLICY IF EXISTS "Allow admins to modify assets" ON public.assets;

DROP POLICY IF EXISTS "authenticated_users_can_view_assets" ON public.assets;
CREATE POLICY "authenticated_users_can_view_assets" 
ON public.assets FOR SELECT 
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "admins_can_modify_assets" ON public.assets;
CREATE POLICY "admins_can_modify_assets" 
ON public.assets FOR ALL 
USING (is_admin()) 
WITH CHECK (is_admin());

-- INVOICE_FILES: Limpiar políticas duplicadas
DROP POLICY IF EXISTS "Allow admins to modify invoice files" ON public.invoice_files;
DROP POLICY IF EXISTS "Only admins can modify invoice files" ON public.invoice_files;

-- SUPPLIERS: Limpiar políticas duplicadas
DROP POLICY IF EXISTS "Allow full access to suppliers" ON public.suppliers;
DROP POLICY IF EXISTS "Only admins can modify suppliers" ON public.suppliers;
DROP POLICY IF EXISTS "Allow admins to modify suppliers" ON public.suppliers;

DROP POLICY IF EXISTS "authenticated_users_can_view_suppliers" ON public.suppliers;
CREATE POLICY "authenticated_users_can_view_suppliers" 
ON public.suppliers FOR SELECT 
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "admins_can_modify_suppliers" ON public.suppliers;
CREATE POLICY "admins_can_modify_suppliers" 
ON public.suppliers FOR ALL 
USING (is_admin()) 
WITH CHECK (is_admin());

-- BUSINESS_UNITS: Limpiar políticas duplicadas
DROP POLICY IF EXISTS "Allow full access to business_units" ON public.business_units;
DROP POLICY IF EXISTS "Only admins can modify business units" ON public.business_units;
DROP POLICY IF EXISTS "Allow admins to modify business units" ON public.business_units;

DROP POLICY IF EXISTS "authenticated_users_can_view_business_units" ON public.business_units;
CREATE POLICY "authenticated_users_can_view_business_units" 
ON public.business_units FOR SELECT 
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "admins_can_modify_business_units" ON public.business_units;
CREATE POLICY "admins_can_modify_business_units" 
ON public.business_units FOR ALL 
USING (is_admin()) 
WITH CHECK (is_admin());

-- EQUIPMENT_TYPES: Limpiar políticas duplicadas
DROP POLICY IF EXISTS "Allow full access to equipment_types" ON public.equipment_types;
DROP POLICY IF EXISTS "Only admins can modify equipment types" ON public.equipment_types;
DROP POLICY IF EXISTS "Allow admins to modify equipment types" ON public.equipment_types;

DROP POLICY IF EXISTS "authenticated_users_can_view_equipment_types" ON public.equipment_types;
CREATE POLICY "authenticated_users_can_view_equipment_types" 
ON public.equipment_types FOR SELECT 
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "admins_can_modify_equipment_types" ON public.equipment_types;
CREATE POLICY "admins_can_modify_equipment_types" 
ON public.equipment_types FOR ALL 
USING (is_admin()) 
WITH CHECK (is_admin());

-- LOCATIONS: Limpiar políticas duplicadas
DROP POLICY IF EXISTS "Allow full access to locations" ON public.locations;
DROP POLICY IF EXISTS "Only admins can modify locations" ON public.locations;
DROP POLICY IF EXISTS "Allow admins to modify locations" ON public.locations;

DROP POLICY IF EXISTS "authenticated_users_can_view_locations" ON public.locations;
CREATE POLICY "authenticated_users_can_view_locations" 
ON public.locations FOR SELECT 
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "admins_can_modify_locations" ON public.locations;
CREATE POLICY "admins_can_modify_locations" 
ON public.locations FOR ALL 
USING (is_admin()) 
WITH CHECK (is_admin());
