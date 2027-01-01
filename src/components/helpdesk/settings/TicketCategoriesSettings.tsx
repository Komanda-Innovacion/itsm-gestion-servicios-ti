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
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { toast } from "sonner";
import { TicketCategory } from "@/types/helpdesk";

export function TicketCategoriesSettings() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<TicketCategory | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<TicketCategory | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    color: "#3B82F6",
    keywords: "",
  });

  const { data: categories, refetch } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: () => ticketCategoryService.fetchCategories(),
  });

  const createMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: formData.name,
        description: formData.description,
        color: formData.color,
        keywords: formData.keywords
          .split(",")
          .map((k) => k.trim())
          .filter(Boolean),
      };
      return editingCategory
        ? ticketCategoryService.updateCategory(editingCategory.id, payload)
        : ticketCategoryService.createCategory(payload);
    },
    onSuccess: () => {
      toast.success(editingCategory ? "Categoría actualizada" : "Categoría creada");
      refetch();
      handleCloseDialog();
    },
    onError: () => {
      toast.error("Error al guardar la categoría");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => ticketCategoryService.deleteCategory(id),
    onSuccess: () => {
      toast.success("Categoría eliminada");
      refetch();
      setIsDeleteDialogOpen(false);
      setDeletingCategory(null);
    },
    onError: () => {
      toast.error("Error al eliminar la categoría");
    },
  });

  const handleOpenDialog = (category?: TicketCategory) => {
    if (category) {
      setEditingCategory(category);
      setFormData({
        name: category.name,
        description: category.description || "",
        color: category.color || "#3B82F6",
        keywords: (category.keywords || []).join(", "),
      });
    }
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingCategory(null);
    setFormData({ name: "", description: "", color: "#3B82F6", keywords: "" });
  };

  const handleDelete = (category: TicketCategory) => {
    setDeletingCategory(category);
    setIsDeleteDialogOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <h3 className="type-section-title">Categorías de tickets</h3>
        <Button
          onClick={() => handleOpenDialog()}
          className="w-full bg-indigo-600 text-white hover:bg-indigo-500 sm:w-auto"
        >
          <Plus className="h-4 w-4 mr-2" />
          Nueva Categoría
        </Button>
      </div>

      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[120px]">Nombre</TableHead>
              <TableHead className="min-w-[150px] hidden sm:table-cell">Descripción</TableHead>
              <TableHead className="min-w-[150px] hidden md:table-cell">Palabras Clave</TableHead>
              <TableHead className="min-w-[80px]">Color</TableHead>
              <TableHead className="text-right min-w-[100px]">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {categories?.map((cat) => {
              const keywords = cat.keywords || [];
              const visibleKeywords = keywords.slice(0, 4);
              const remainingKeywords = keywords.slice(4);
              return (
                <TableRow key={cat.id}>
                  <TableCell className="py-2">{cat.name}</TableCell>
                  <TableCell className="hidden py-2 sm:table-cell">{cat.description}</TableCell>
                  <TableCell className="hidden py-2 md:table-cell">
                    <div className="flex flex-nowrap items-center gap-1 overflow-hidden">
                      {visibleKeywords.map((kw, i) => (
                        <Badge
                          key={i}
                          variant="outline"
                          className="max-w-[120px] shrink-0 truncate text-xs"
                        >
                          {kw}
                        </Badge>
                      ))}
                      {remainingKeywords.length > 0 && (
                        <TooltipProvider delayDuration={150}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="inline-flex shrink-0 cursor-help items-center rounded-full border border-transparent bg-white/[0.06] px-2 py-0.5 text-xs font-semibold text-slate-400">
                                +{remainingKeywords.length}
                              </span>
                            </TooltipTrigger>
                            <TooltipContent className="ki-portal rounded-lg border-white/10 bg-[#171C2A] text-slate-100 shadow-xl">
                              <div className="flex max-w-xs flex-wrap gap-1">
                                {remainingKeywords.map((kw, i) => (
                                  <span
                                    key={i}
                                    className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[11px]"
                                  >
                                    {kw}
                                  </span>
                                ))}
                              </div>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="py-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full border border-white/10"
                        style={{ backgroundColor: cat.color }}
                        aria-hidden="true"
                      />
                      <span className="font-mono text-xs text-slate-300">{cat.color}</span>
                    </div>
                  </TableCell>
                  <TableCell className="py-2 text-right">
                    <Button variant="ghost" size="sm" onClick={() => handleOpenDialog(cat)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(cat)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={handleCloseDialog}>
        <DialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <DialogHeader>
            <DialogTitle>{editingCategory ? "Editar Categoría" : "Nueva Categoría"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="category-name">Nombre</Label>
              <Input
                id="category-name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="category-description">Descripción</Label>
              <Input
                id="category-description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="category-keywords">Palabras Clave</Label>
              <Input
                id="category-keywords"
                value={formData.keywords}
                onChange={(e) => setFormData({ ...formData, keywords: e.target.value })}
                placeholder="red, impresora, wifi (separadas por coma)"
              />
              <p className="type-meta mt-1">
                Separar con comas. Se usan para auto-categorización de tickets.
              </p>
            </div>
            <div>
              <Label htmlFor="category-color">Color</Label>
              <Input
                type="color"
                id="category-color"
                value={formData.color}
                onChange={(e) => setFormData({ ...formData, color: e.target.value })}
              />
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
              {editingCategory ? "Actualizar" : "Crear"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar categoría?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. Se eliminará permanentemente la categoría "
              {deletingCategory?.name}".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deletingCategory && deleteMutation.mutate(deletingCategory.id)}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
