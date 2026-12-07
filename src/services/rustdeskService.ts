import { supabase } from "@/integrations/supabase/client";

const COMPUTER_TYPE_KEYWORDS = ["pc", "laptop", "computadora", "desktop", "workstation", "equipo"];

export interface ComputerAsset {
  id: string;
  description: string;
  brand: string;
  model: string;
  serial_number: string;
  equipment_type_id: string;
  business_unit_id: string;
  location_id: string | null;
  status: string;
  rustdesk_installed: boolean | null;
  rustdesk_id: string | null;
  rustdesk_password: string | null;
  hostname: string | null;
  ip_address: string | null;
  operating_system: string | null;
  equipment_types: { name: string } | null;
  business_units: { name: string } | null;
  locations: { name: string } | null;
}

export interface RustDeskStats {
  total: number;
  withRustDesk: number;
  withoutRustDesk: number;
}

export const fetchComputers = async (): Promise<ComputerAsset[]> => {
  const { data: computerTypes, error: typesError } = await supabase
    .from("equipment_types")
    .select("id, name");

  if (typesError) throw typesError;

  const computerTypeIds = (computerTypes || [])
    .filter((t) => COMPUTER_TYPE_KEYWORDS.some((kw) => t.name.toLowerCase().includes(kw)))
    .map((t) => t.id);

  if (computerTypeIds.length === 0) return [];

  const { data, error } = await supabase
    .from("assets")
    .select("*, equipment_types(name), business_units(name), locations(name)")
    .in("equipment_type_id", computerTypeIds)
    .eq("status", "Activo")
    .order("description");

  if (error) throw error;
  return data as unknown as ComputerAsset[];
};

export const fetchRustDeskStats = async (): Promise<RustDeskStats> => {
  const computers = await fetchComputers();
  return {
    total: computers.length,
    withRustDesk: computers.filter((c) => c.rustdesk_installed).length,
    withoutRustDesk: computers.filter((c) => !c.rustdesk_installed).length,
  };
};

export const updateRustDeskInfo = async (
  assetId: string,
  data: {
    rustdesk_installed: boolean;
    rustdesk_id?: string | null;
    rustdesk_password?: string | null;
    hostname?: string | null;
    ip_address?: string | null;
    operating_system?: string | null;
  },
): Promise<void> => {
  const { error } = await supabase.from("assets").update(data).eq("id", assetId);

  if (error) throw error;
};
