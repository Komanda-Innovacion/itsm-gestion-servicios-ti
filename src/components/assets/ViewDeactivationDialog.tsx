import React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface ViewDeactivationDialogProps {
  open: boolean;
  onClose: () => void;
  assetDescription: string;
  deactivationDate: string | null;
  deactivationReason: string | null;
}

const ViewDeactivationDialog: React.FC<ViewDeactivationDialogProps> = ({
  open,
  onClose,
  assetDescription,
  deactivationDate,
  deactivationReason,
}) => {
  const formatDate = (dateString: string | null) => {
    if (!dateString) return "No registrada";
    const [year, month, day] = dateString.split("T")[0].split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("es-MX");
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Información de Baja del Activo</DialogTitle>
          <DialogDescription>
            Detalles de la baja del activo: <strong>{assetDescription}</strong>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="view-deactivation-date">Fecha de baja</Label>
            <Input
              id="view-deactivation-date"
              value={formatDate(deactivationDate)}
              disabled
              className="bg-muted"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="view-deactivation-reason">Motivo de la baja</Label>
            <Textarea
              id="view-deactivation-reason"
              value={deactivationReason || "No se registró motivo"}
              disabled
              rows={3}
              className="resize-none bg-muted"
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ViewDeactivationDialog;
