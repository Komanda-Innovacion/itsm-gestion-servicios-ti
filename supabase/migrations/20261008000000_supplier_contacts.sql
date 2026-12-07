-- Directorio corporativo de proveedores: ampliar suppliers + tabla supplier_contacts
-- Baja lógica con columna activo (no borrado físico para no romper historial de compras)

-- 1. Ampliar suppliers con datos fiscales / empresa
ALTER TABLE public.suppliers
  ADD COLUMN IF NOT EXISTS rfc VARCHAR(13),
  ADD COLUMN IF NOT EXISTS razon_social VARCHAR(255),
  ADD COLUMN IF NOT EXISTS direccion TEXT,
  ADD COLUMN IF NOT EXISTS ciudad VARCHAR(100),
  ADD COLUMN IF NOT EXISTS estado VARCHAR(100),
  ADD COLUMN IF NOT EXISTS codigo_postal VARCHAR(10),
  ADD COLUMN IF NOT EXISTS telefono_empresa VARCHAR(30),
  ADD COLUMN IF NOT EXISTS email_general VARCHAR(255),
  ADD COLUMN IF NOT EXISTS horario_atencion VARCHAR(255),
  ADD COLUMN IF NOT EXISTS condiciones_pago VARCHAR(255),
  ADD COLUMN IF NOT EXISTS notas_soporte TEXT,
  ADD COLUMN IF NOT EXISTS sitio_web VARCHAR(255),
  ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT true;

-- Migrar datos legacy si existían columnas email/phone (Settings usaba email/phone)
-- Las columnas reales son contact_email/contact_phone, no se tocan.

-- 2. Tabla de contactos (N contactos por proveedor)
CREATE TABLE IF NOT EXISTS public.supplier_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  nombre VARCHAR(255) NOT NULL,
  puesto VARCHAR(150),
  email VARCHAR(255),
  telefono VARCHAR(30),
  extension VARCHAR(10),
  es_principal BOOLEAN NOT NULL DEFAULT false,
  notas TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS supplier_contacts_supplier_idx ON public.supplier_contacts(supplier_id);
CREATE INDEX IF NOT EXISTS supplier_contacts_nombre_idx ON public.supplier_contacts(nombre);
CREATE INDEX IF NOT EXISTS suppliers_activo_idx ON public.suppliers(activo);
CREATE INDEX IF NOT EXISTS suppliers_rfc_idx ON public.suppliers(rfc);

-- updated_at automático
CREATE OR REPLACE FUNCTION public.handle_supplier_contacts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_supplier_contacts_updated_at ON public.supplier_contacts;
CREATE TRIGGER trg_supplier_contacts_updated_at
  BEFORE UPDATE ON public.supplier_contacts
  FOR EACH ROW EXECUTE FUNCTION public.handle_supplier_contacts_updated_at();

-- Garantizar un solo contacto principal por proveedor
CREATE OR REPLACE FUNCTION public.ensure_single_principal_contact()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.es_principal = true THEN
    UPDATE public.supplier_contacts
      SET es_principal = false, updated_at = now()
      WHERE supplier_id = NEW.supplier_id AND id <> NEW.id AND es_principal = true;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_single_principal_contact ON public.supplier_contacts;
CREATE TRIGGER trg_single_principal_contact
  AFTER INSERT OR UPDATE OF es_principal ON public.supplier_contacts
  FOR EACH ROW WHEN (NEW.es_principal = true)
  EXECUTE FUNCTION public.ensure_single_principal_contact();

-- 3. RLS para supplier_contacts (mismo patrón que suppliers: lectura autenticados, escritura admins)
ALTER TABLE public.supplier_contacts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_users_can_view_supplier_contacts" ON public.supplier_contacts;
CREATE POLICY "authenticated_users_can_view_supplier_contacts"
ON public.supplier_contacts FOR SELECT
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "admins_can_modify_supplier_contacts" ON public.supplier_contacts;
CREATE POLICY "admins_can_modify_supplier_contacts"
ON public.supplier_contacts FOR ALL
USING (is_admin())
WITH CHECK (is_admin());
