-- Fase 9: Integración Compras ↔ Facturas
-- Agregar índice para búsqueda por numero_factura en purchases

-- Índice para buscar purchases por número de factura
CREATE INDEX IF NOT EXISTS idx_purchases_invoice ON purchases(invoice);

-- Índice para buscar facturas por purchase_id
CREATE INDEX IF NOT EXISTS idx_facturas_purchase_id ON facturas(purchase_id);
