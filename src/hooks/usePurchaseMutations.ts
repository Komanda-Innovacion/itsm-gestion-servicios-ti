import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "@/hooks/use-toast";
import { createPurchase, updatePurchase } from "@/services/purchaseService";

export const usePurchaseMutations = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Función mejorada para invalidar todas las consultas del dashboard
  const invalidateDashboardQueries = () => {
    // Invalidar todas las consultas con patrones específicos
    queryClient.invalidateQueries({
      predicate: (query) => {
        const queryKey = query.queryKey[0] as string;
        return [
          "assetStats",
          "assetStatsWithTrends",
          "recentAssets",
          "equipmentByType",
          "equipmentByBusiness",
          "monthlyStats",
          "monthlyStatsWithTrends",
          "monthlyPurchasesByBU",
          "monthlySpendingByAssetType",
          "purchaseFrequencyByBU",
          "purchasesBySupplier",
          "monthlyPurchaseTrend",
          "monthlyInvestmentTrend",
          "investmentPercentageByBU",
          "avgCostPerPurchaseByBU",
          "assetTypesByBU",
          "tonerKPIs",
          "purchases",
          "assets",
          "filteredAssets",
          "toner",
        ].some((key) => queryKey?.includes(key));
      },
    });

    // Forzar refetch inmediato de consultas críticas
    queryClient.refetchQueries({ queryKey: ["monthlyStatsWithTrends"] });
    queryClient.refetchQueries({ queryKey: ["assetStatsWithTrends"] });
    queryClient.refetchQueries({ queryKey: ["tonerKPIs"] });
  };

  const createMutation = useMutation({
    mutationFn: createPurchase,
    onSuccess: (data) => {
      console.log("Purchase created successfully:", data);

      invalidateDashboardQueries();

      toast({
        title: "Éxito",
        description:
          "La compra se ha registrado correctamente. Ahora puede adjuntar archivos editando la compra.",
      });

      if (data?.id) {
        navigate(`/compras?id=${data.id}`);
      } else {
        navigate("/consulta-compras");
      }
    },
    onError: (error) => {
      console.error("Error creating purchase:", error);
      toast({
        title: "Error",
        description: "No se pudo registrar la compra. Por favor, inténtelo de nuevo.",
        variant: "destructive",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => updatePurchase(id, data),
    onSuccess: () => {
      console.log("Purchase updated successfully");

      invalidateDashboardQueries();

      toast({
        title: "Éxito",
        description: "La compra se ha actualizado correctamente.",
      });

      navigate("/consulta-compras");
    },
    onError: (error) => {
      console.error("Error updating purchase:", error);
      toast({
        title: "Error",
        description: "No se pudo actualizar la compra. Por favor, inténtelo de nuevo.",
        variant: "destructive",
      });
    },
  });

  return {
    createMutation,
    updateMutation,
  };
};
