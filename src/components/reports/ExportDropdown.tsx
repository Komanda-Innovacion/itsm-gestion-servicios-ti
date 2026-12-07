import React from "react";
import { Download, FileSpreadsheet, FileText, Globe, Loader2, Check } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { ExportFormat } from "@/types/activityReports";

interface ExportDropdownProps {
  onExport: (format: ExportFormat) => void;
  isExporting: boolean;
  disabled?: boolean;
  weekLabel?: string;
}

export const ExportDropdown: React.FC<ExportDropdownProps> = ({
  onExport,
  isExporting,
  disabled,
  weekLabel,
}) => {
  const formats: {
    format: ExportFormat;
    label: string;
    meta: string;
    icon: React.ReactNode;
    description: string;
  }[] = [
    {
      format: "pdf",
      label: "PDF ejecutivo",
      meta: "A4 · imprimible",
      icon: <FileText className="h-4 w-4 text-red-600" />,
      description: "Portada + KPIs + resúmenes + checklist para compartir con dirección",
    },
    {
      format: "excel",
      label: "Excel analítico",
      meta: "4 hojas · filtros",
      icon: <FileSpreadsheet className="h-4 w-4 text-green-600" />,
      description: "Resumen, diarios, checklist y resúmenes en hojas separadas",
    },
    {
      format: "html",
      label: "HTML archivable",
      meta: "Web · print CSS",
      icon: <Globe className="h-4 w-4 text-blue-600" />,
      description: "Vista web con estilos de la app, lista para imprimir o archivar",
    },
  ];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          className="gap-2 shadow-sm"
          disabled={disabled || isExporting}
          aria-label="Exportar informe semanal"
        >
          {isExporting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Exportando…
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              Exportar
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Download className="h-4 w-4 text-muted-foreground" />
            Exportar informe
          </span>
          {weekLabel && (
            <Badge variant="secondary" className="max-w-[140px] truncate text-[10px] font-normal">
              {weekLabel}
            </Badge>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {formats.map(({ format, label, meta, icon, description }) => (
          <DropdownMenuItem
            key={format}
            onClick={() => onExport(format)}
            disabled={disabled || isExporting}
            className="flex cursor-pointer items-start gap-3 p-3"
          >
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
              {icon}
            </div>
            <div className="min-w-0 flex-1 text-left">
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold">{label}</p>
                <span className="truncate text-[11px] tabular-nums text-muted-foreground">
                  {meta}
                </span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{description}</p>
            </div>
            {isExporting ? (
              <Loader2 className="mt-1 h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
            ) : (
              <Check className="mt-1 h-4 w-4 shrink-0 text-muted-foreground/40" />
            )}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <p className="px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
          El archivo se descarga como{" "}
          <span className="font-mono">informe-semanal-*.pdf / .xlsx / .html</span> con semana,
          técnico y fecha de generación incluidos.
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
