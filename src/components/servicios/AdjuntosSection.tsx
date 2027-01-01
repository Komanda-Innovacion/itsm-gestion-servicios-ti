/**
 * Adjuntos de la suscripción (contratos, facturas, comprobantes, documentos).
 * Reutiliza `uploadFile` (bucket privado subscription-attachments) y la lista
 * con URL firmada de 1 hora, patrón de ticket-attachments/invoices.
 */
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, FileText, Loader2, Paperclip, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { formatBytes } from "@/utils/formatters";
import {
  deleteAdjunto,
  fetchAdjuntos,
  getAdjuntoUrl,
  uploadAdjunto,
} from "@/services/subscriptionService";
import type { AdjuntoSuscripcion } from "@/types/subscription";
import type { TipoAdjunto } from "@/types/subscription";
import { ServiciosCard } from "./ServiciosPage";
import { ServiciosVacio } from "./ServiciosVacio";
import {
  SERVICIOS_BUTTON_GHOST,
  SERVICIOS_BUTTON_OUTLINE,
  SERVICIOS_SELECT_CONTENT,
  SERVICIOS_SELECT_ITEM,
  SERVICIOS_SELECT_TRIGGER,
} from "./serviciosStyles";
import { cn } from "@/lib/utils";

const TIPOS: TipoAdjunto[] = ["contrato", "factura", "comprobante", "documento"];
const ETIQUETAS_TIPO: Record<TipoAdjunto, string> = {
  contrato: "Contrato",
  factura: "Factura",
  comprobante: "Comprobante de pago",
  documento: "Documento",
};

export const AdjuntosSection = ({ suscripcionId }: { suscripcionId: string }) => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user, canEdit } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [tipo, setTipo] = useState<TipoAdjunto>("documento");
  const [subiendo, setSubiendo] = useState(false);

  const { data: adjuntos, isLoading } = useQuery({
    queryKey: ["subscriptionAttachments", suscripcionId],
    queryFn: () => fetchAdjuntos(suscripcionId),
    staleTime: 3 * 60 * 1000,
  });

  const subir = async (archivo: File) => {
    if (!archivo || !user) return;
    setSubiendo(true);
    try {
      await uploadAdjunto(suscripcionId, archivo, tipo, user.id);
      queryClient.invalidateQueries({ queryKey: ["subscriptionAttachments", suscripcionId] });
      toast({ title: "Archivo agregado", description: archivo.name });
    } catch (e) {
      toast({ title: "Error al subir archivo", description: mensaje(e), variant: "destructive" });
    } finally {
      setSubiendo(false);
    }
  };

  return (
    <ServiciosCard
      titulo={
        <span className="flex items-center gap-2">
          <Paperclip className="h-4 w-4" aria-hidden /> Documentos adjuntos
        </span>
      }
      descripcion="Contratos, facturas y comprobantes asociados a este servicio."
      cuerpoClassName="space-y-3 px-4 py-4"
    >
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <Select value={tipo} onValueChange={(v) => setTipo(v as TipoAdjunto)}>
            <SelectTrigger className={cn(SERVICIOS_SELECT_TRIGGER, "w-52")} aria-label="Tipo de documento">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className={SERVICIOS_SELECT_CONTENT}>
              {TIPOS.map((t) => (
                <SelectItem key={t} value={t} className={SERVICIOS_SELECT_ITEM}>
                  {ETIQUETAS_TIPO[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            ref={inputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const archivo = e.target.files?.[0];
              if (archivo) void subir(archivo);
              e.target.value = "";
            }}
          />
          <Button
            variant="outline"
            size="sm"
            className={SERVICIOS_BUTTON_OUTLINE}
            onClick={() => inputRef.current?.click()}
            disabled={subiendo}
          >
            {subiendo && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
            Subir archivo
          </Button>
          <span className="text-xs text-muted-foreground">
            PDF, imágenes u hojas de cálculo (máx. 10 MB)
          </span>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : !adjuntos?.length ? (
        <ServiciosVacio
          icon={FileText}
          titulo="Sin documentos adjuntos"
          descripcion="Adjunta el contrato o la factura para tener el respaldo a mano."
          className="py-8"
        />
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {adjuntos.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{a.file_name}</p>
                <p className="type-meta">
                  {ETIQUETAS_TIPO[a.tipo]} · {formatBytes(Number(a.size_bytes) || 0)}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(SERVICIOS_BUTTON_GHOST, "h-8 w-8")}
                  onClick={async () => {
                    const url = await getAdjuntoUrl(a as AdjuntoSuscripcion);
                    if (url) window.open(url, "_blank", "noopener");
                  }}
                  aria-label={`Ver ${a.file_name}`}
                >
                  <Eye className="h-4 w-4" />
                </Button>
                {canEdit && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      SERVICIOS_BUTTON_GHOST,
                      "h-8 w-8 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300",
                    )}
                    onClick={async () => {
                      try {
                        await deleteAdjunto(a as AdjuntoSuscripcion);
                        queryClient.invalidateQueries({
                          queryKey: ["subscriptionAttachments", suscripcionId],
                        });
                        toast({ title: "Archivo eliminado" });
                      } catch (e) {
                        toast({
                          title: "Error al eliminar",
                          description: mensaje(e),
                          variant: "destructive",
                        });
                      }
                    }}
                    aria-label={`Eliminar ${a.file_name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </ServiciosCard>
  );
};

function mensaje(e: unknown) {
  return e instanceof Error ? e.message : "Error inesperado";
}
