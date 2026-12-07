import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface CorrectionData {
  ticketId: string;
  categoriaSugeridaId?: string;
  categoriaCorregidaId: string;
  comentario?: string;
}

export function useTicketCorrection() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const mutation = useMutation({
    mutationFn: async (data: CorrectionData) => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const { error } = await (supabase as any).from("ticket_category_corrections").insert({
        ticket_id: data.ticketId,
        categoria_sugerida_id: data.categoriaSugeridaId,
        categoria_corregida_id: data.categoriaCorregidaId,
        usuario_id: user?.id,
        comentario: data.comentario || null,
      });

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
      queryClient.invalidateQueries({ queryKey: ["categoryAccuracy"] });
      toast({
        title: "Corrección registrada",
        description: "La corrección ayudará a mejorar la precisión de la IA.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: "No se pudo registrar la corrección.",
        variant: "destructive",
      });
      console.error("Error registering correction:", error);
    },
  });

  return mutation;
}

export function useCategoryAccuracy() {
  const fetchAccuracy = async () => {
    const { data, error } = await (supabase as any).rpc("get_category_accuracy");

    if (error) {
      console.error("Error fetching category accuracy:", error);
      return [];
    }

    return data || [];
  };

  return useQuery({
    queryKey: ["categoryAccuracy"],
    queryFn: fetchAccuracy,
  });
}
