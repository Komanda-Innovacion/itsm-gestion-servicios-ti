import { useState } from "react";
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
import { AlertTriangle } from "lucide-react";

interface MergeTicketDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMerge: (targetTicketNumber: string) => void;
  isLoading: boolean;
  currentTicketNumber: string;
}

export function MergeTicketDialog({
  open,
  onOpenChange,
  onMerge,
  isLoading,
  currentTicketNumber,
}: MergeTicketDialogProps) {
  const [targetNumber, setTargetNumber] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (targetNumber.trim()) {
      onMerge(targetNumber.trim().toUpperCase());
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      setTargetNumber("");
    }
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-yellow-500" />
            Fusionar Ticket
          </DialogTitle>
          <DialogDescription>
            El ticket actual ({currentTicketNumber}) será cerrado y su información se agregará como
            historial en el ticket destino.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="targetTicket">Número de ticket destino</Label>
            <Input
              id="targetTicket"
              placeholder="Ej: TCK-000001"
              value={targetNumber}
              onChange={(e) => setTargetNumber(e.target.value)}
              disabled={isLoading}
            />
            <p className="text-xs text-muted-foreground">
              Ingresa el número del ticket donde quieres fusionar este ticket.
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isLoading}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={!targetNumber.trim() || isLoading}>
              {isLoading ? "Fusionando..." : "Fusionar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
