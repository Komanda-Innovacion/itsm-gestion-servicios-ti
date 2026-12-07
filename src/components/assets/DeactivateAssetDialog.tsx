import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface DeactivateAssetDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  assetDescription: string;
  isLoading?: boolean;
}

const DeactivateAssetDialog: React.FC<DeactivateAssetDialogProps> = ({
  open,
  onClose,
  onConfirm,
  assetDescription,
  isLoading = false,
}) => {
  const [reason, setReason] = useState("");

  const handleConfirm = () => {
    if (reason.trim()) {
      onConfirm(reason.trim());
      setReason("");
    }
  };

  const handleClose = () => {
    setReason("");
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Desactivar Activo</DialogTitle>
          <DialogDescription>
            Está a punto de desactivar el activo: <strong>{assetDescription}</strong>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="deactivation-date">Fecha de baja</Label>
            <Input
              id="deactivation-date"
              value={new Date().toLocaleDateString("es-MX")}
              disabled
              className="bg-muted"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="deactivation-reason">
              Motivo de la baja <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="deactivation-reason"
              placeholder="Ingrese el motivo por el cual se desactiva este activo..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              className="resize-none"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={isLoading}>
            Cancelar
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!reason.trim() || isLoading}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {isLoading ? "Desactivando..." : "Desactivar Activo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default DeactivateAssetDialog;
