import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createTonerTrackingRecord,
  updateTonerTrackingRecord,
  getLastCounterByBusinessUnit,
} from "@/services/tonerTrackingService";
import { fetchBusinessUnits } from "@/services/assetService";
import {
  prepareOptimistic,
  prependListItem,
  removeListItem,
  restoreQueries,
  updateListItem,
} from "@/lib/optimisticUpdate";
import { formatInputDateToString } from "@/utils/dateUtils";

const TONER_QUERY_KEY = ["tonerTracking"];

type TonerRecord = { id: string } & Record<string, unknown>;

interface TonerTrackingFormProps {
  record?: any;
  onSuccess: () => void;
  onCancel: () => void;
}

const TonerTrackingForm: React.FC<TonerTrackingFormProps> = ({ record, onSuccess, onCancel }) => {
  const [formData, setFormData] = useState({
    toner_description: "",
    business_unit_id: "",
    purchase_id: "",
    toner_cost: "",
    installation_date: "",
    initial_counter: "",
    final_counter: "",
    notes: "",
  });
  const queryClient = useQueryClient();

  const { data: businessUnits = [] } = useQuery({
    queryKey: ["businessUnits"],
    queryFn: fetchBusinessUnits,
    staleTime: 3600000, // 1 hour - datos estáticos de catálogo
  });

  useEffect(() => {
    if (record) {
      console.log("Loading toner record for editing:", record);
      setFormData({
        toner_description: record.toner_description || "",
        business_unit_id: record.business_unit_id || "",
        purchase_id: record.purchase_id || "",
        toner_cost: record.toner_cost?.toString() || "",
        installation_date: record.installation_date || "",
        initial_counter: record.initial_counter?.toString() || "",
        final_counter: record.final_counter?.toString() || "",
        notes: record.notes || "",
      });
    }
  }, [record]);

  const handleBusinessUnitChange = async (businessUnitId: string) => {
    setFormData((prev) => ({ ...prev, business_unit_id: businessUnitId }));

    // Only fetch last counter for new records (not when editing)
    if (!record && businessUnitId) {
      try {
        const lastCounter = await getLastCounterByBusinessUnit(businessUnitId);
        if (lastCounter !== null) {
          setFormData((prev) => ({
            ...prev,
            initial_counter: lastCounter.toString(),
          }));
          toast({
            title: "Contador inicial actualizado",
            description: `Se estableció el contador inicial en ${lastCounter} basado en el último registro de esta unidad de negocio.`,
          });
        }
      } catch (error) {
        console.error("Error fetching last counter:", error);
      }
    }
  };

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputValue = e.target.value;
    console.log("Toner installation date input changed:", inputValue);

    // Formatear la fecha para asegurar consistencia
    const formattedDate = formatInputDateToString(inputValue);
    console.log("Formatted installation date:", formattedDate);

    setFormData((prev) => ({
      ...prev,
      installation_date: formattedDate,
    }));
  };

  const saveMutation = useMutation({
    mutationFn: async (dataToSubmit: Record<string, unknown>) =>
      record
        ? updateTonerTrackingRecord(record.id, dataToSubmit)
        : createTonerTrackingRecord(dataToSubmit as any),
    onMutate: async (dataToSubmit) => {
      const snapshot = await prepareOptimistic(queryClient, TONER_QUERY_KEY);
      const businessUnitName =
        businessUnits.find((unit: any) => unit.id === dataToSubmit.business_unit_id)?.name ?? null;
      const initial = dataToSubmit.initial_counter as number | null;
      const final = dataToSubmit.final_counter as number | null;

      const optimisticFields = {
        ...dataToSubmit,
        business_unit_name: businessUnitName,
        calculated_yield: initial && final ? final - initial : null,
      };

      if (record) {
        updateListItem<TonerRecord>(queryClient, TONER_QUERY_KEY, record.id, optimisticFields);
        return { snapshot, tempId: null as string | null };
      }

      const tempId = `optimistic-${Date.now()}`;
      prependListItem<TonerRecord>(queryClient, TONER_QUERY_KEY, {
        id: tempId,
        ...optimisticFields,
        created_at: new Date().toISOString(),
      });
      return { snapshot, tempId };
    },
    onError: (error: any, _data, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast({
        title: "Error",
        description: `No se pudo ${record ? "actualizar" : "crear"} el registro: ${error.message}`,
        variant: "destructive",
      });
    },
    onSuccess: (result: any, _data, context) => {
      if (context?.tempId) {
        removeListItem<TonerRecord>(queryClient, TONER_QUERY_KEY, context.tempId);
        if (result?.id) prependListItem<TonerRecord>(queryClient, TONER_QUERY_KEY, result);
      }
      toast({
        title: record ? "Registro actualizado" : "Registro creado",
        description: record
          ? "El seguimiento de tóner ha sido actualizado exitosamente."
          : "El seguimiento de tóner ha sido creado exitosamente.",
      });
      onSuccess();
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: TONER_QUERY_KEY });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const dataToSubmit = {
      asset_id: null,
      toner_description: formData.toner_description || null,
      business_unit_id: formData.business_unit_id || null,
      purchase_id: formData.purchase_id || null,
      toner_cost: formData.toner_cost ? parseFloat(formData.toner_cost) : null,
      installation_date: formData.installation_date || null,
      initial_counter: formData.initial_counter ? parseInt(formData.initial_counter) : null,
      final_counter: formData.final_counter ? parseInt(formData.final_counter) : null,
      status: "en_stock" as "en_stock" | "instalado" | "agotado",
      notes: formData.notes || null,
    };

    saveMutation.mutate(dataToSubmit);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="toner_description">Descripción del Tóner *</Label>
          <Input
            id="toner_description"
            type="text"
            value={formData.toner_description}
            onChange={(e) =>
              setFormData((prev) => ({ ...prev, toner_description: e.target.value }))
            }
            placeholder="Ingrese la descripción del tóner"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="business_unit_id">Unidad de Negocio</Label>
          <Select value={formData.business_unit_id} onValueChange={handleBusinessUnitChange}>
            <SelectTrigger>
              <SelectValue placeholder="Seleccionar unidad" />
            </SelectTrigger>
            <SelectContent>
              {businessUnits.map((unit) => (
                <SelectItem key={unit.id} value={unit.id}>
                  {unit.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="toner_cost">Costo del Tóner</Label>
          <Input
            id="toner_cost"
            type="number"
            step="0.01"
            value={formData.toner_cost}
            onChange={(e) => setFormData((prev) => ({ ...prev, toner_cost: e.target.value }))}
            placeholder="0.00"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="installation_date">Fecha de Instalación</Label>
          <Input
            id="installation_date"
            type="date"
            value={formData.installation_date}
            onChange={handleDateChange}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="initial_counter">Contador Inicial</Label>
          <Input
            id="initial_counter"
            type="number"
            value={formData.initial_counter}
            onChange={(e) => setFormData((prev) => ({ ...prev, initial_counter: e.target.value }))}
            placeholder="Lectura inicial del contador"
          />
          {!record && formData.business_unit_id && (
            <p className="text-xs text-muted-foreground">
              Este valor se actualiza automáticamente al seleccionar la unidad de negocio
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="final_counter">Contador Final</Label>
          <Input
            id="final_counter"
            type="number"
            value={formData.final_counter}
            onChange={(e) => setFormData((prev) => ({ ...prev, final_counter: e.target.value }))}
            placeholder="Lectura final del contador"
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Notas</Label>
        <Textarea
          id="notes"
          value={formData.notes}
          onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
          placeholder="Observaciones adicionales..."
          rows={3}
        />
      </div>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saveMutation.isPending}>
          {saveMutation.isPending ? "Guardando..." : record ? "Actualizar" : "Crear Registro"}
        </Button>
      </div>
    </form>
  );
};

export default TonerTrackingForm;
