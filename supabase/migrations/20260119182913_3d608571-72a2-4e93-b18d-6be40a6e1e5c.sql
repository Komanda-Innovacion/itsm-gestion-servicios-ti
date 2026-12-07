-- Add asset_id column to maintenance_schedules table
ALTER TABLE public.maintenance_schedules 
ADD COLUMN asset_id UUID REFERENCES public.assets(id) ON DELETE SET NULL;

-- Add comment for documentation
COMMENT ON COLUMN public.maintenance_schedules.asset_id IS 'Reference to the specific asset that will receive maintenance';