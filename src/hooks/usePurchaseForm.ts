import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { fetchPurchaseById, createPurchase, updatePurchase } from "@/services/purchaseService";
import { PurchaseFormData, AssetFormData, FileInfo } from "@/types/purchase";
import { createLocalDateFromString, formatDateToLocalString } from "@/utils/dateUtils";

export const usePurchaseForm = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const hasLoadedData = useRef(false);

  // Estados básicos
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState<PurchaseFormData>({
    date: "",
    invoice: "",
    supplier_id: "",
    total_sin_iva: 0,
  });
  const [assetData, setAssetData] = useState<AssetFormData>({
    description: "",
    brand: "",
    model: "",
    serial_number: "",
    equipment_type_id: "",
    business_unit_id: "",
    location: "",
    tiempo_garantia: "",
    is_transferable: true,
  });
  const [date, setDate] = useState<Date | undefined>(undefined);
  const [uploadedFiles, setUploadedFiles] = useState<FileInfo[]>([]);

  // Detectar si estamos editando
  const searchParams = new URLSearchParams(location.search);
  const editingPurchaseId = searchParams.get("id");
  const isEditing = !!editingPurchaseId;

  // Cargar datos de la compra si estamos editando
  const { data: editingPurchase, isLoading: isLoadingPurchase } = useQuery({
    queryKey: ["purchase", editingPurchaseId],
    queryFn: () => fetchPurchaseById(editingPurchaseId!),
    enabled: !!editingPurchaseId,
  });

  // Sincronizar fecha con formData
  useEffect(() => {
    if (date) {
      const formattedDate = formatDateToLocalString(date);
      setFormData((prev) => ({
        ...prev,
        date: formattedDate,
      }));
    }
  }, [date]);

  // Cargar datos una sola vez cuando tenemos la compra
  useEffect(() => {
    if (editingPurchase && !isLoadingPurchase && !hasLoadedData.current) {
      hasLoadedData.current = true;

      // Cargar datos del formulario
      setFormData({
        date: editingPurchase.date || "",
        invoice: editingPurchase.invoice || "",
        supplier_id: editingPurchase.supplier_id || "",
        total_sin_iva: editingPurchase.total_sin_iva || 0,
      });

      // Cargar fecha
      if (editingPurchase.date) {
        const localDate = createLocalDateFromString(editingPurchase.date);
        setDate(localDate);
      }

      // Cargar datos del activo
      if (editingPurchase.assets && editingPurchase.assets.length > 0) {
        const asset = editingPurchase.assets[0];
        setAssetData({
          description: asset.description || "",
          brand: asset.brand || "",
          model: asset.model || "",
          serial_number: asset.serial_number || "",
          equipment_type_id: asset.equipment_type_id || "",
          business_unit_id: asset.business_unit_id || "",
          location: asset.locations?.name || "",
          tiempo_garantia: asset.tiempo_garantia || "",
          is_transferable: asset.is_transferable ?? true,
        });
      }

      // Cargar archivos
      if (editingPurchase.invoice_files && editingPurchase.invoice_files.length > 0) {
        setUploadedFiles(editingPurchase.invoice_files);
      }
    }
  }, [editingPurchase?.id, isLoadingPurchase]);

  // Reset cuando cambia la compra editada
  useEffect(() => {
    hasLoadedData.current = false;
    if (!editingPurchaseId) {
      setUploadedFiles([]);
    }
  }, [editingPurchaseId]);

  // Mutaciones
  const createMutation = useMutation({
    mutationFn: createPurchase,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ predicate: () => true });
      toast({
        title: "Éxito",
        description: "La compra se ha registrado correctamente.",
      });
      if (data?.id) {
        navigate(`/compras?id=${data.id}`);
      } else {
        navigate("/consulta-compras");
      }
    },
    onError: () => {
      toast({
        title: "Error",
        description: "No se pudo registrar la compra.",
        variant: "destructive",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => updatePurchase(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ predicate: () => true });
      toast({
        title: "Éxito",
        description: "La compra se ha actualizado correctamente.",
      });
      navigate("/consulta-compras");
    },
    onError: () => {
      toast({
        title: "Error",
        description: "No se pudo actualizar la compra.",
        variant: "destructive",
      });
    },
  });

  // Handlers de archivos
  const handleFileUploadComplete = (file: any) => {
    setUploadedFiles((prev) => [...prev, file]);
    toast({
      title: "Éxito",
      description: "Archivo adjuntado correctamente.",
    });
  };

  const handleFileDeleted = (filePath: string) => {
    setUploadedFiles((prev) => prev.filter((file) => file.file_path !== filePath));
    toast({
      title: "Archivo eliminado",
      description: "El archivo ha sido eliminado correctamente.",
    });
  };

  // Submit handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      // Verificar autenticación
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        toast({
          title: "Sesión expirada",
          description: "Por favor, inicia sesión de nuevo.",
          variant: "destructive",
        });
        window.location.href = "/auth";
        return;
      }

      // Validar campos
      if (!formData.date || !formData.invoice || !formData.supplier_id) {
        toast({
          title: "Error",
          description: "Complete todos los campos requeridos.",
          variant: "destructive",
        });
        return;
      }

      const purchaseData = {
        ...formData,
        assets: [assetData],
      };

      if (isEditing && editingPurchaseId) {
        await updateMutation.mutateAsync({ id: editingPurchaseId, data: purchaseData });
      } else {
        await createMutation.mutateAsync(purchaseData);
      }
    } catch (error) {
      console.error("Error saving purchase:", error);
      toast({
        title: "Error",
        description: "No se pudo guardar la compra.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    formData,
    setFormData,
    assetData,
    setAssetData,
    date,
    setDate,
    isSubmitting,
    uploadedFiles,
    isEditing,
    editingPurchaseId,
    isLoadingPurchase,
    editingPurchase,
    handleSubmit,
    handleFileUploadComplete,
    handleFileDeleted,
  };
};
