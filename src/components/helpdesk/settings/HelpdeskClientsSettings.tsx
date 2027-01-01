import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { helpdeskClientService } from "@/services/helpdeskClientService";
import { fetchBusinessUnits } from "@/services/businessUnitService";
import { toast } from "sonner";
import { HelpdeskClient } from "@/types/helpdesk";

export function HelpdeskClientsSettings() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<HelpdeskClient | null>(null);
  const [deletingClient, setDeletingClient] = useState<HelpdeskClient | null>(null);
  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    phone: "",
    business_unit_id: "",
  });

  const { data: clients, refetch } = useQuery({
    queryKey: ["helpdesk-clients"],
    queryFn: () => helpdeskClientService.fetchClients(),
  });

  const { data: businessUnits } = useQuery({
    queryKey: ["business-units"],
    queryFn: () => fetchBusinessUnits(),
    staleTime: 3600000, // 1 hour - datos estáticos
  });

  const createMutation = useMutation({
    mutationFn: () =>
      editingClient
        ? helpdeskClientService.updateClient(editingClient.id, formData)
        : helpdeskClientService.createClient(formData),
    onSuccess: () => {
      toast.success(editingClient ? "Cliente actualizado" : "Cliente creado");
      refetch();
      handleCloseDialog();
    },
    onError: () => {
      toast.error("Error al guardar el cliente");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => helpdeskClientService.deleteClient(id),
    onSuccess: () => {
      toast.success("Cliente eliminado");
      refetch();
      setIsDeleteDialogOpen(false);
      setDeletingClient(null);
    },
    onError: () => {
      toast.error("Error al eliminar el cliente");
    },
  });

  const handleOpenDialog = (client?: HelpdeskClient) => {
    if (client) {
      setEditingClient(client);
      setFormData({
        full_name: client.full_name,
        email: client.email,
        phone: client.phone || "",
        business_unit_id: client.business_unit_id || "",
      });
    }
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingClient(null);
    setFormData({ full_name: "", email: "", phone: "", business_unit_id: "" });
  };

  const handleDelete = (client: HelpdeskClient) => {
    setDeletingClient(client);
    setIsDeleteDialogOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <h3 className="type-section-title">Clientes del help desk</h3>
        <Button
          onClick={() => handleOpenDialog()}
          className="w-full bg-indigo-600 text-white hover:bg-indigo-500 sm:w-auto"
        >
          <Plus className="h-4 w-4 mr-2" />
          Nuevo Cliente
        </Button>
      </div>

      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[120px]">Nombre</TableHead>
              <TableHead className="min-w-[150px] hidden sm:table-cell">Email</TableHead>
              <TableHead className="min-w-[100px] hidden md:table-cell">Teléfono</TableHead>
              <TableHead className="min-w-[120px] hidden lg:table-cell">
                Unidad de Negocio
              </TableHead>
              <TableHead className="text-right min-w-[100px]">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {clients?.map((client) => (
              <TableRow key={client.id}>
                <TableCell>{client.full_name}</TableCell>
                <TableCell className="hidden sm:table-cell">{client.email}</TableCell>
                <TableCell className="hidden md:table-cell">{client.phone}</TableCell>
                <TableCell className="hidden lg:table-cell">
                  {client.business_units?.name}
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" onClick={() => handleOpenDialog(client)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => handleDelete(client)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={handleCloseDialog}>
        <DialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <DialogHeader>
            <DialogTitle>{editingClient ? "Editar Cliente" : "Nuevo Cliente"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="client-fullname">Nombre Completo</Label>
              <Input
                id="client-fullname"
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="client-email">Email</Label>
              <Input
                id="client-email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="client-phone">Teléfono</Label>
              <Input
                id="client-phone"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="client-businessunit">Unidad de Negocio</Label>
              <Select
                value={formData.business_unit_id}
                onValueChange={(value) => setFormData({ ...formData, business_unit_id: value })}
              >
                <SelectTrigger id="client-businessunit">
                  <SelectValue placeholder="Seleccionar" />
                </SelectTrigger>
                <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
                  {businessUnits?.map((bu) => (
                    <SelectItem key={bu.id} value={bu.id}>
                      {bu.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleCloseDialog}>
              Cancelar
            </Button>
            <Button
              onClick={() => createMutation.mutate()}
              className="bg-indigo-600 text-white hover:bg-indigo-500"
            >
              {editingClient ? "Actualizar" : "Crear"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar cliente?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. Se eliminará permanentemente el cliente "
              {deletingClient?.full_name}".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deletingClient && deleteMutation.mutate(deletingClient.id)}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
