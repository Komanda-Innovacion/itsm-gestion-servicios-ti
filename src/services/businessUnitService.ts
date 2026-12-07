import { supabase } from "@/integrations/supabase/client";

// Función para obtener todas las unidades de negocio
export const fetchBusinessUnits = async () => {
  try {
    const { data, error } = await supabase.from("business_units").select("*").order("name");

    if (error) throw error;
    return data;
  } catch (error) {
    console.error("Error fetching business units:", error);
    return [];
  }
};

// Función para obtener una unidad de negocio por ID
export const fetchBusinessUnitById = async (businessUnitId: string) => {
  try {
    const { data, error } = await supabase
      .from("business_units")
      .select("*")
      .eq("id", businessUnitId)
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error("Error fetching business unit:", error);
    return null;
  }
};
