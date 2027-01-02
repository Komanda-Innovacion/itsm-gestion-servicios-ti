import React from "react";
import { Label } from "@/components/ui/label";
import { Moon } from "lucide-react";

const ThemeSection: React.FC = () => {
  return (
    <div className="space-y-6">
      <div>
        <Label className="text-base">Apariencia</Label>
        <p className="type-meta mt-1">
          Komanda utiliza un tema oscuro oficial para toda la aplicación
        </p>
      </div>

      <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/[0.06] p-4">
        <div className="flex items-start gap-3">
          <div className="rounded-lg border border-indigo-500/20 bg-indigo-500/10 p-2.5 text-indigo-400">
            <Moon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium text-slate-100">
                Modo Oscuro{" "}
                <span className="font-normal text-slate-400">(Tema Oficial Komanda)</span>
              </p>
              <span className="inline-flex items-center rounded-full border border-indigo-500/20 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-400">
                Activo
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-400">
              Activo de forma permanente para optimizar la lectura prolongada y el contraste de
              datos.
            </p>
          </div>
        </div>
      </div>

      <div className="text-sm text-muted-foreground">
        <p>
          <strong>Tema actual:</strong> Oscuro (Tema Oficial Komanda)
        </p>
        <p className="mt-1">
          El modo oscuro permanece activo en toda la aplicación para evitar problemas de contraste.
        </p>
      </div>
    </div>
  );
};

export default ThemeSection;
