import { supabase } from "@/integrations/supabase/client";

// Función para obtener todos los tipos de equipo
export const fetchEquipmentTypes = async () => {
  try {
    const { data, error } = await supabase.from("equipment_types").select("*").order("name");

    if (error) throw error;
    return data;
  } catch (error) {
    console.error("Error fetching equipment types:", error);
    return [];
  }
};

// Función para obtener un tipo de equipo por ID
export const fetchEquipmentTypeById = async (equipmentTypeId: string) => {
  try {
    const { data, error } = await supabase
      .from("equipment_types")
      .select("*")
      .eq("id", equipmentTypeId)
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error("Error fetching equipment type:", error);
    return null;
  }
};
