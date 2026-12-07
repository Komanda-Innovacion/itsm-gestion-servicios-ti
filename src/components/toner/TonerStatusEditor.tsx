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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createLocalDateFromString, formatDateToLocalString } from "@/utils/dateUtils";
import { updateTonerStatus, getLastCounterByBusinessUnit } from "@/services/tonerTrackingService";
import { fetchBusinessUnits } from "@/services/assetService";
import { prepareOptimistic, restoreQueries, updateListItem } from "@/lib/optimisticUpdate";
import { toast } from "sonner";

const TONER_QUERY_KEY = ["tonerTracking"];

type TonerRecord = { id: string } & Record<string, unknown>;

interface TonerStatusEditorProps {
  open: boolean;
  onClose: () => void;
  record: any;
  onUpdate: () => void;
}

const TonerStatusEditor: React.FC<TonerStatusEditorProps> = ({
  open,
  onClose,
  record,
  onUpdate,
}) => {
  const [status, setStatus] = useState<"en_stock" | "instalado" | "agotado">("en_stock");
  const [installationDate, setInstallationDate] = useState<Date | undefined>(undefined);
  const [initialCounter, setInitialCounter] = useState<number | undefined>(undefined);
  const [finalCounter, setFinalCounter] = useState<number | undefined>(undefined);
  const [businessUnitId, setBusinessUnitId] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const queryClient = useQueryClient();

  // Fetch business units for the dropdown
  const { data: businessUnits = [] } = useQuery({
    queryKey: ["businessUnits"],
    queryFn: fetchBusinessUnits,
    enabled: open,
    staleTime: 3600000, // 1 hour - datos estáticos de catálogo
  });

  useEffect(() => {
    if (record && open) {
      setStatus(record.status || "en_stock");
      setInstallationDate(
        record.installation_date ? createLocalDateFromString(record.installation_date) : undefined,
      );
      setInitialCounter(record.initial_counter || undefined);
      setFinalCounter(record.final_counter || undefined);
      setBusinessUnitId(record.business_unit_id || "");
      setNotes(record.notes || "");
    }
  }, [record, open]);

  // Get suggested initial counter when status changes to 'instalado'
  useEffect(() => {
    const getSuggestedCounter = async () => {
      if (status === "instalado" && businessUnitId && initialCounter === undefined) {
        try {
          const lastCounter = await getLastCounterByBusinessUnit(businessUnitId);
          if (lastCounter !== null) {
            setInitialCounter(lastCounter);
            toast.info(
              `Se sugiere usar ${lastCounter} como contador inicial basado en el último tóner agotado de esta unidad.`,
            );
          }
        } catch (error) {
          console.error("Error fetching suggested counter:", error);
        }
      }
    };

    if (open) {
      getSuggestedCounter();
    }
  }, [status, businessUnitId, open, initialCounter]);

  const statusMutation = useMutation({
    mutationFn: async ({
      nextStatus,
      additionalData,
    }: {
      nextStatus: "en_stock" | "instalado" | "agotado";
      additionalData: Record<string, unknown>;
    }) => updateTonerStatus(record.id, nextStatus, additionalData),
    onMutate: async ({ nextStatus, additionalData }) => {
      const snapshot = await prepareOptimistic(queryClient, TONER_QUERY_KEY);
      updateListItem<TonerRecord>(queryClient, TONER_QUERY_KEY, record.id, {
        status: nextStatus,
        ...additionalData,
      });
      return { snapshot };
    },
    onError: (error: any, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error("Error al actualizar el estado: " + error.message);
    },
    onSuccess: () => {
      toast.success("Estado del tóner actualizado correctamente");
      onUpdate();
      onClose();
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: TONER_QUERY_KEY });
    },
  });

  const handleSubmit = () => {
    if (!record?.id) return;

    const additionalData: Record<string, unknown> = { notes };

    // Validations and data preparation based on status
    if (status === "instalado") {
      if (!installationDate) {
        toast.error("La fecha de instalación es requerida");
        return;
      }
      if (!businessUnitId) {
        toast.error("Debe seleccionar una unidad de negocio");
        return;
      }
      if (initialCounter === undefined || initialCounter < 0) {
        toast.error("El contador inicial es requerido y debe ser un número válido");
        return;
      }

      additionalData.installation_date = formatDateToLocalString(installationDate);
      additionalData.initial_counter = initialCounter;
      additionalData.business_unit_id = businessUnitId;
    } else if (status === "agotado") {
      if (finalCounter === undefined || finalCounter < 0) {
        toast.error("El contador final es requerido y debe ser un número válido");
        return;
      }
      if (record.initial_counter !== null && finalCounter <= record.initial_counter) {
        toast.error("El contador final debe ser mayor al contador inicial");
        return;
      }

      additionalData.final_counter = finalCounter;
    }

    statusMutation.mutate({ nextStatus: status, additionalData });
  };

  const resetForm = () => {
    setStatus("en_stock");
    setInstallationDate(undefined);
    setInitialCounter(undefined);
    setFinalCounter(undefined);
    setBusinessUnitId("");
    setNotes("");
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const showInstallationFields = status === "instalado";
  const showDepletionFields = status === "agotado";

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Actualizar Estado del Tóner</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="status">Estado</Label>
            <Select
              value={status}
              onValueChange={(value: "en_stock" | "instalado" | "agotado") => setStatus(value)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Seleccionar estado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en_stock">En Stock</SelectItem>
                <SelectItem value="instalado">Instalado</SelectItem>
                <SelectItem value="agotado">Agotado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {showInstallationFields && (
            <>
              <div className="space-y-2">
                <Label>Fecha de Instalación</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !installationDate && "text-muted-foreground",
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {installationDate ? format(installationDate, "PPP") : "Seleccionar fecha"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={installationDate}
                      onSelect={setInstallationDate}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-2">
                <Label htmlFor="businessUnit">Unidad de Negocio</Label>
                <Select value={businessUnitId} onValueChange={setBusinessUnitId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar unidad de negocio" />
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
                <Label htmlFor="initialCounter">Contador Inicial</Label>
                <Input
                  id="initialCounter"
                  type="number"
                  min="0"
                  value={initialCounter || ""}
                  onChange={(e) =>
                    setInitialCounter(e.target.value ? parseInt(e.target.value) : undefined)
                  }
                  placeholder="Ingrese el contador inicial"
                />
              </div>
            </>
          )}

          {showDepletionFields && (
            <div className="space-y-2">
              <Label htmlFor="finalCounter">Contador Final</Label>
              <Input
                id="finalCounter"
                type="number"
                min="0"
                value={finalCounter || ""}
                onChange={(e) =>
                  setFinalCounter(e.target.value ? parseInt(e.target.value) : undefined)
                }
                placeholder="Ingrese el contador final"
              />
              {record?.initial_counter && (
                <p className="text-sm text-muted-foreground">
                  Contador inicial: {record.initial_counter.toLocaleString()}
                </p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="notes">Notas (opcional)</Label>
            <Textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Agregar notas adicionales..."
              rows={3}
            />
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={handleClose} disabled={statusMutation.isPending}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit} disabled={statusMutation.isPending}>
              {statusMutation.isPending ? "Guardando..." : "Guardar"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default TonerStatusEditor;
