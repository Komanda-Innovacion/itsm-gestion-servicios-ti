-- Técnicos pueden crear tickets, agregar comentarios, cambiar categoría y cerrar.
-- Vista restringida: solo ven tickets asignados o creados por ellos.
-- Solo admin elimina tickets.

DROP POLICY IF EXISTS "Admins can manage all tickets" ON public.tickets;
CREATE POLICY "Admins can manage all tickets"
ON public.tickets FOR ALL
TO authenticated
USING (is_admin())
WITH CHECK (is_admin());

-- Técnicos pueden CREAR tickets
CREATE POLICY "Technicians can create tickets"
ON public.tickets FOR INSERT
TO authenticated
WITH CHECK (is_technician_or_admin());

-- Técnicos pueden ACTUALIZAR/cerrar/cambiar categoría solo en tickets asignados o creados por ellos
CREATE POLICY "Technicians can update tickets"
ON public.tickets FOR UPDATE
TO authenticated
USING (is_technician_or_admin() AND (assigned_to = auth.uid() OR created_by = auth.uid()))
WITH CHECK (is_technician_or_admin() AND (assigned_to = auth.uid() OR created_by = auth.uid()));

-- Vista: admin ve todo; técnico solo sus tickets; read_only/auditor conservan el acceso actual
DROP POLICY IF EXISTS "Authenticated users can view tickets" ON public.tickets;
CREATE POLICY "Authenticated users can view tickets"
ON public.tickets FOR SELECT
TO authenticated
USING (
  is_admin()
  OR NOT is_technician_or_admin()
  OR (assigned_to = auth.uid() OR created_by = auth.uid())
);