import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  PlusCircle,
  Building2,
  ArrowLeft,
  Paperclip,
  Sparkles,
  FileText,
  X,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  portalTicketSchema,
  type PortalTicketForm,
  IMPACTO_OPTIONS,
} from "@/schemas/portalSchemas";
import { portalService } from "@/services/portalService";
import { portalChatService } from "@/services/portalChatService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { usePortalIdentity } from "@/hooks/usePortalIdentity";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatBytes } from "@/utils/formatters";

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

interface AssetOption {
  id: string;
  description: string;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
}

function validateFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) return `${file.name}: tipo de archivo no permitido`;
  if (file.size > MAX_FILE_BYTES) return `${file.name}: supera el tamaño máximo de 20MB`;
  return null;
}

export default function NuevaSolicitud() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const sesion = params.get("sesion");
  const { data: identity, isLoading: identityLoading } = usePortalIdentity();
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [linksToSession, setLinksToSession] = useState(false);

  const form = useForm<PortalTicketForm>({
    resolver: zodResolver(portalTicketSchema),
    defaultValues: {
      asunto: "",
      descripcion: "",
      categoria_id: "",
      sistema_equipo: "",
      activo_id: "",
      impact: "",
      error_mensaje: "",
      acciones: "",
    },
  });

  const categoriaValue = form.watch("categoria_id");
  const { data: categories = [] } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: () => ticketCategoryService.fetchCategories(),
    staleTime: 5 * 60 * 1000,
  });

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === categoriaValue),
    [categories, categoriaValue],
  );

  const { data: assets = [], isLoading: assetsLoading } = useQuery({
    queryKey: ["portal-my-assets", identity?.businessUnitId],
    queryFn: async (): Promise<AssetOption[]> => {
      if (!identity?.businessUnitId) return [];
      const { data, error } = await supabase
        .from("assets")
        .select("id, description, brand, model, serial_number")
        .eq("business_unit_id", identity.businessUnitId)
        .order("description");
      if (error) throw error;
      return data as unknown as AssetOption[];
    },
    enabled: Boolean(identity?.businessUnitId),
    staleTime: 5 * 60 * 1000,
  });

  // Precarga del contexto de la conversación del asistente (escalado)
  useEffect(() => {
    if (!sesion || linksToSession) return;
    let cancelled = false;
    (async () => {
      try {
        const session = await portalChatService.fetchSession(sesion);
        if (!session) return;
        const mensajes = await portalChatService.fetchMessages(sesion);
        if (cancelled || mensajes.length === 0) return;
        const draft = portalChatService.buildTicketDraft(sesion, mensajes);
        form.setValue("asunto", draft.asunto);
        form.setValue("descripcion", draft.descripcion);
        setLinksToSession(true);
        toast.info(
          "Hemos precargado el resumen de tu conversación con el asistente. Revísalo y ajústalo.",
        );
      } catch {
        /* sesión ajena o inexistente: ignorar */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sesion, linksToSession, form]);

  if (!identity && !identityLoading) {
    return (
      <Card className="max-w-2xl mx-auto">
        <CardContent className="p-6 text-sm text-muted-foreground text-center">
          Para crear solicitudes debes estar registrado como cliente de soporte. Contacta a TI.
        </CardContent>
      </Card>
    );
  }

  function addFiles(list: FileList | null) {
    if (!list) return;
    const errors: string[] = [];
    const accepted: File[] = [];
    for (const f of Array.from(list)) {
      const err = validateFile(f);
      if (err) {
        errors.push(err);
        continue;
      }
      accepted.push(f);
    }
    const total = [...files, ...accepted].slice(0, MAX_FILES);
    setFiles(total);
    if (files.length + accepted.length > MAX_FILES) errors.push(`Máximo ${MAX_FILES} archivos`);
    if (errors.length > 0) toast.error(errors.join(" · "));
  }

  function removeFile(index: number) {
    setFiles(files.filter((_, i) => i !== index));
  }

  const envia = form.handleSubmit(async (data) => {
    setSubmitting(true);
    try {
      const body = new FormData();
      body.append("title", data.asunto);
      body.append("description", data.descripcion);
      if (data.categoria_id) body.append("category_id", data.categoria_id);
      if (data.activo_id) body.append("asset_id", data.activo_id);
      if (data.impact) body.append("impacto", data.impact);
      if (data.sistema_equipo) body.append("sistema_equipo", data.sistema_equipo);
      if (data.error_mensaje) body.append("error_mensaje", data.error_mensaje);
      if (data.acciones) body.append("acciones_realizadas", data.acciones);
      if (sesion) body.append("session_id", sesion);
      for (const f of files) body.append("evidencia", f);

      // POST directo con el JWT (multipart): supabase.functions.invoke no soporta
      // FormData. El backend valida identidad, categoría, activo y adjuntos.
      const { data: tokenData } = await supabase.auth.getSession();
      const token = tokenData?.session?.access_token ?? null;
      const functionUrl = `${(supabase.functions as unknown as { url: string }).url}/create-portal-ticket`;
      const res = await fetch(functionUrl, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error ?? "No se pudo crear la solicitud");
      }

      toast.success(`Solicitud ${json.ticket.ticket_number} creada correctamente`, {
        description: "El equipo de TI la atenderá en breve.",
        duration: 6000,
      });
      navigate(`/portal/solicitud/${json.ticket.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo crear la solicitud");
    } finally {
      setSubmitting(false);
    }
  });

  if (identityLoading) {
    return (
      <div className="max-w-3xl mx-auto space-y-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <Button variant="ghost" size="sm" className="-ml-2" onClick={() => navigate("/portal")}>
        <ArrowLeft className="h-4 w-4 mr-1" /> Portal de Soporte
      </Button>

      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <PlusCircle className="h-6 w-6 text-primary" />
          Nueva solicitud de soporte
        </h1>
        <p className="text-sm text-muted-foreground">
          Tus datos se completan automáticamente desde tu perfil validado
        </p>
      </div>

      {/* Contexto de la conversación con el asistente */}
      {linksToSession && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="p-3 flex items-center gap-2 text-sm">
            <Sparkles className="h-4 w-4 text-primary" />
            Solicitud creada desde el asistente: el resumen de tu diagnóstico está precargado y es
            editable.
          </CardContent>
        </Card>
      )}

      <form onSubmit={envia} className="space-y-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Tus datos (solo lectura)</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Solicitante</Label>
              <Input value={identity?.fullName ?? ""} readOnly disabled />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground flex items-center gap-1">
                <Building2 className="h-3 w-3" /> Sucursal
              </Label>
              <Input value={identity?.businessUnitName ?? "Sin sucursal"} readOnly disabled />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Problema</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="asunto">Asunto *</Label>
              <Input
                id="asunto"
                placeholder="Resumen corto del problema"
                {...form.register("asunto")}
              />
              {form.formState.errors.asunto && (
                <p className="text-xs text-destructive">{form.formState.errors.asunto.message}</p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="categoria">Categoría *</Label>
              <Select
                value={categoriaValue}
                onValueChange={(v) => form.setValue("categoria_id", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="¿Sobre qué es tu solicitud?" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.formState.errors.categoria_id && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.categoria_id.message}
                </p>
              )}
              {selectedCategory?.description && (
                <p className="text-xs text-muted-foreground">{selectedCategory.description}</p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="descripcion">Describe el problema *</Label>
              <Textarea
                id="descripcion"
                rows={4}
                placeholder="¿Qué está pasando? ¿Desde cuándo? Detalles que ayuden al técnico."
                {...form.register("descripcion")}
              />
              {form.formState.errors.descripcion && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.descripcion.message}
                </p>
              )}
            </div>

            {/* Activo del inventario (requerido o recomendado) */}
            <div className="space-y-1">
              <Label htmlFor="activo">
                Equipo afectado {selectedCategory?.requires_asset ? "*" : "(opcional)"}
              </Label>
              <Select
                value={form.watch("activo_id")}
                onValueChange={(v) => form.setValue("activo_id", v === "none" ? "" : v)}
              >
                <SelectTrigger data-error={Boolean(form.formState.errors.activo_id)}>
                  <SelectValue
                    placeholder={
                      assetsLoading
                        ? "Cargando equipos de tu sucursal…"
                        : "Equipo de tu sucursal (inventario)"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No aplica / no lo sé</SelectItem>
                  {assets.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {`${a.description} · ${a.brand ?? ""} ${a.model ?? ""} (${a.serial_number ?? "s/n"})`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedCategory?.requires_asset && !form.watch("activo_id") && (
                <p className="text-xs text-amber-600 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" />
                  Esta categoría requiere indicar el equipo afectado
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Detalles adicionales</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="impacto">Impacto operativo</Label>
              <Select
                value={form.watch("impact")}
                onValueChange={(v) => form.setValue("impact", v as PortalTicketForm["impact"])}
              >
                <SelectTrigger>
                  <SelectValue placeholder="¿Cómo te afecta?" />
                </SelectTrigger>
                <SelectContent>
                  {IMPACTO_OPTIONS.filter((o) => o.value !== "").map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="sistema">Sistema o aplicación afectada</Label>
              <Input
                id="sistema"
                placeholder="Ej.: SAD, correo, ERP…"
                {...form.register("sistema_equipo")}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="error">Mensaje de error (si lo hay)</Label>
              <Input
                id="error"
                placeholder="Texto del error en pantalla"
                {...form.register("error_mensaje")}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="acciones">Acciones que ya intentaste</Label>
              <Textarea
                rows={2}
                id="acciones"
                placeholder="Ej.: reinicié el equipo, revisé el cable de red…"
                {...form.register("acciones")}
              />
            </div>

            {/* Evidencias */}
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5" htmlFor="evidencia">
                <Paperclip className="h-3.5 w-3.5" /> Evidencias
              </Label>
              <Input
                id="evidencia"
                type="file"
                multiple
                className="h-auto py-1.5"
                onChange={(e) => addFiles(e.target.files)}
              />
              <p className="text-[11px] text-muted-foreground">
                Imágenes, PDF, Office, texto o ZIP · hasta {MAX_FILES} archivos · 20MB por archivo
              </p>
              {files.length > 0 && (
                <div className="space-y-1">
                  {files.map((f, i) => (
                    <div
                      key={`${f.name}-${i}`}
                      className="flex items-center gap-2 rounded border px-2 py-1 text-xs"
                    >
                      <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="truncate flex-1">{f.name}</span>
                      <Badge variant="secondary" className="text-[10px]">
                        {formatBytes(f.size)}
                      </Badge>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0"
                        onClick={() => removeFile(i)}
                        aria-label={`Quitar ${f.name}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => navigate("/portal")}>
            Cancelar
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Enviando…
              </>
            ) : (
              "Crear solicitud"
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
