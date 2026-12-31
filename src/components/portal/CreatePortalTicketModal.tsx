import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, FileText, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { portalService, type CreatedPortalTicket } from "@/services/portalService";
import type { PortalBranch, PortalIdentity } from "@/types/portal";
import { formatBytes } from "@/utils/formatters";
import {
  TICKET_BUTTON_OUTLINE,
  TICKET_BUTTON_PRIMARY,
  TICKET_INPUT,
  TICKET_LABEL,
  TICKET_MODAL_BODY,
  TICKET_MODAL_CONTENT,
  TICKET_MODAL_DESCRIPTION,
  TICKET_MODAL_FOOTER,
  TICKET_MODAL_HEADER,
  TICKET_MODAL_TITLE,
  TICKET_SELECT_CONTENT,
  TICKET_SELECT_ITEM,
  TICKET_SELECT_TRIGGER,
  TICKET_TEXTAREA,
} from "@/components/helpdesk/ticketModalStyles";

const MAX_FILES = 5;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const ALLOWED_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "text/csv",
  "application/zip",
  "application/x-zip-compressed",
];

function validateFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) return `${file.name}: tipo de archivo no permitido`;
  if (file.size > MAX_FILE_BYTES) return `${file.name}: supera el tamaño máximo de 20MB`;
  return null;
}

interface CreatePortalTicketModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  identity: PortalIdentity | null;
  branches?: PortalBranch[];
  isTestRequest?: boolean;
  onCreated: (ticket: CreatedPortalTicket) => void;
}

export function CreatePortalTicketModal({
  open,
  onOpenChange,
  identity,
  branches,
  isTestRequest = false,
  onCreated,
}: CreatePortalTicketModalProps) {
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");
  const [branchId, setBranchId] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<{
    title?: string;
    category?: string;
    description?: string;
    branch?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);

  const targetBranches = useMemo(
    () => (identity ? identity.branches : (branches ?? [])),
    [identity, branches],
  );
  const isCorporate = identity?.role === "corporate";
  const branchRequired = Boolean(identity) && targetBranches.length > 0;
  const branchLocked = Boolean(identity && !isCorporate && targetBranches.length <= 1);

  const { data: categories = [] } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: () => ticketCategoryService.fetchCategories(),
    staleTime: 5 * 60 * 1000,
    enabled: open,
  });

  const selectedCategory = useMemo(
    () => categories.find((category) => category.id === categoryId),
    [categories, categoryId],
  );

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setCategoryId("");
    setDescription("");
    setFiles([]);
    setErrors({});
    setSubmitting(false);
    if (identity && identity.role !== "corporate") {
      setBranchId(identity.businessUnitId ?? identity.branches[0]?.id ?? "");
    } else {
      setBranchId("");
    }
  }, [open, identity]);

  function handleFiles(list: FileList | null) {
    if (!list) return;
    const accepted: File[] = [];
    const issues: string[] = [];
    for (const file of Array.from(list)) {
      const error = validateFile(file);
      if (error) issues.push(error);
      else accepted.push(file);
    }
    const next = [...files, ...accepted].slice(0, MAX_FILES);
    if (files.length + accepted.length > MAX_FILES) {
      issues.push(`Máximo ${MAX_FILES} archivos adjuntos`);
    }
    setFiles(next);
    if (issues.length > 0) toast.error(issues.join(" · "));
  }

  function removeFile(index: number) {
    setFiles((current) => current.filter((_, i) => i !== index));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: typeof errors = {};
    if (title.trim().length < 5) {
      nextErrors.title = "El título debe tener al menos 5 caracteres";
    }
    if (categories.length > 0 && !categoryId) {
      nextErrors.category = "Selecciona una categoría";
    }
    if (description.trim().length < 10) {
      nextErrors.description = "Describe el problema con al menos 10 caracteres";
    }
    if (branchRequired && !branchId) {
      nextErrors.branch = "Selecciona una sucursal";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const ticket = await portalService.createTicket({
        title: title.trim(),
        description: description.trim(),
        categoryId: categoryId || undefined,
        branchId: branchId || undefined,
        files,
        isTestRequest,
      });
      toast.success(
        isTestRequest
          ? `Solicitud de prueba ${ticket.ticket_number} creada correctamente`
          : `Solicitud ${ticket.ticket_number} creada correctamente`,
        {
          description: isTestRequest
            ? "Se creó con fines de vista previa interna."
            : "El equipo de TI la atenderá en breve.",
          duration: 6000,
        },
      );
      onOpenChange(false);
      onCreated(ticket);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo crear la solicitud");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(TICKET_MODAL_CONTENT, "ki-portal max-w-2xl")}>
        <DialogHeader className={TICKET_MODAL_HEADER}>
          <DialogTitle className={TICKET_MODAL_TITLE}>
            {isTestRequest ? "Solicitud de prueba" : "Nuevo ticket"}
          </DialogTitle>
          <DialogDescription className={TICKET_MODAL_DESCRIPTION}>
            {isTestRequest
              ? "Crea una solicitud de prueba para validar el flujo del portal como personal interno."
              : "Cuéntanos qué necesitas y el equipo de TI te dará seguimiento desde este portal."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className={cn(TICKET_MODAL_BODY, "space-y-4")}>
            <div className="space-y-1.5">
              <Label htmlFor="portal-ticket-title" className={TICKET_LABEL}>
                Título *
              </Label>
              <Input
                id="portal-ticket-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Resumen corto del problema"
                className={TICKET_INPUT}
                maxLength={200}
                autoComplete="off"
              />
              {errors.title && <p className="text-xs text-rose-400">{errors.title}</p>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="portal-ticket-category" className={TICKET_LABEL}>
                  Categoría *
                </Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger
                    id="portal-ticket-category"
                    className={TICKET_SELECT_TRIGGER}
                    aria-invalid={Boolean(errors.category)}
                  >
                    <SelectValue placeholder="¿Sobre qué es tu solicitud?" />
                  </SelectTrigger>
                  <SelectContent className={TICKET_SELECT_CONTENT}>
                    {categories.map((category) => (
                      <SelectItem
                        key={category.id}
                        value={category.id}
                        className={TICKET_SELECT_ITEM}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: category.color || "#64748b" }}
                          />
                          {category.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.category ? (
                  <p className="text-xs text-rose-400">{errors.category}</p>
                ) : selectedCategory?.description ? (
                  <p className="text-[11px] text-slate-400">{selectedCategory.description}</p>
                ) : null}
              </div>

              {targetBranches.length > 0 ? (
                <div className="space-y-1.5">
                  <Label htmlFor="portal-ticket-branch" className={TICKET_LABEL}>
                    Sucursal {branchRequired ? "*" : "(opcional)"}
                  </Label>
                  <Select
                    value={!identity ? branchId || "none" : branchId}
                    onValueChange={(value) => setBranchId(value === "none" ? "" : value)}
                    disabled={branchLocked}
                  >
                    <SelectTrigger
                      id="portal-ticket-branch"
                      className={TICKET_SELECT_TRIGGER}
                      aria-invalid={Boolean(errors.branch)}
                    >
                      <SelectValue placeholder="Selecciona una sucursal" />
                    </SelectTrigger>
                    <SelectContent className={TICKET_SELECT_CONTENT}>
                      {!identity && (
                        <SelectItem value="none" className={TICKET_SELECT_ITEM}>
                          Sin sucursal (prueba interna)
                        </SelectItem>
                      )}
                      {targetBranches.map((branch) => (
                        <SelectItem
                          key={branch.id}
                          value={branch.id}
                          className={TICKET_SELECT_ITEM}
                        >
                          <span className="flex items-center gap-2">
                            <Building2 className="h-3.5 w-3.5 text-slate-400" />
                            {branch.name}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.branch ? (
                    <p className="text-xs text-rose-400">{errors.branch}</p>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      {isCorporate
                        ? "Elige la sucursal de tu cuenta para este ticket."
                        : identity
                          ? "Se asigna automáticamente a tu sucursal."
                          : "Opcional para solicitudes de prueba."}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label className={TICKET_LABEL}>Sucursal</Label>
                  <div className="flex h-9 items-center rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 text-sm text-slate-400">
                    Sin sucursal asignada
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="portal-ticket-description" className={TICKET_LABEL}>
                Descripción *
              </Label>
              <Textarea
                id="portal-ticket-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={5}
                placeholder="¿Qué está pasando? ¿Desde cuándo? Detalles que ayuden al técnico."
                className={cn(TICKET_TEXTAREA, "min-h-[120px] resize-y")}
                maxLength={10000}
              />
              {errors.description && (
                <p className="text-xs text-rose-400">{errors.description}</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="portal-ticket-files" className={TICKET_LABEL}>
                  Adjuntos
                </Label>
                <span className="text-[11px] text-slate-500">
                  Hasta {MAX_FILES} archivos · 20 MB c/u
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(TICKET_BUTTON_OUTLINE, "h-8 gap-1.5")}
                  onClick={() => document.getElementById("portal-ticket-files")?.click()}
                  disabled={files.length >= MAX_FILES}
                >
                  <Paperclip className="h-3.5 w-3.5" />
                  Agregar archivos
                </Button>
                <input
                  id="portal-ticket-files"
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(event) => {
                    handleFiles(event.target.files);
                    event.target.value = "";
                  }}
                />
              </div>
              {files.length > 0 && (
                <div className="space-y-1.5">
                  {files.map((file, index) => (
                    <div
                      key={`${file.name}-${index}`}
                      className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      <span className="min-w-0 flex-1 truncate">{file.name}</span>
                      <Badge
                        variant="outline"
                        className="border-white/[0.08] bg-white/[0.04] text-[10px] text-slate-400"
                      >
                        {formatBytes(file.size)}
                      </Badge>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0 text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                        onClick={() => removeFile(index)}
                        aria-label={`Quitar ${file.name}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {isTestRequest && (
              <p className="rounded-xl border border-indigo-500/20 bg-indigo-500/[0.06] px-3 py-2 text-xs leading-relaxed text-indigo-200">
                Esta solicitud se marcará como prueba interna en el historial y no requiere un
                contacto cliente vinculado.
              </p>
            )}
          </div>

          <div className={TICKET_MODAL_FOOTER}>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className={TICKET_BUTTON_OUTLINE}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              className={cn(TICKET_BUTTON_PRIMARY, "gap-2")}
              disabled={submitting}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting
                ? "Enviando…"
                : isTestRequest
                  ? "Crear solicitud de prueba"
                  : "Crear ticket"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
