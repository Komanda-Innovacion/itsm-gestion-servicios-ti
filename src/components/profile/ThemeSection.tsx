import React from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useTheme } from "next-themes";
import { Moon, Sun, Monitor } from "lucide-react";

const ThemeSection: React.FC = () => {
  const { theme, setTheme } = useTheme();

  const themes = [
    {
      name: "light",
      label: "Claro",
      icon: Sun,
      description: "Mejor visibilidad durante el día",
    },
    {
      name: "dark",
      label: "Oscuro",
      icon: Moon,
      description: "Reduce la fatiga visual",
    },
    {
      name: "system",
      label: "Sistema",
      icon: Monitor,
      description: "Configuración del sistema operativo",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <Label className="text-base">Apariencia</Label>
        <p className="type-meta mt-1">
          Selecciona el tema de la aplicación según tu preferencia
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {themes.map((themeOption) => {
          const Icon = themeOption.icon;
          const isSelected = theme === themeOption.name;

          return (
            <Button
              key={themeOption.name}
              variant="outline"
              className={`h-24 p-4 flex flex-col items-center justify-center text-center space-y-2 transition-colors focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0 ${
                isSelected
                  ? "bg-indigo-500/10 border-indigo-500 text-slate-100 ring-1 ring-indigo-500/30 hover:bg-indigo-500/15 hover:text-slate-100"
                  : "border-white/10 bg-white/[0.02] text-slate-300 hover:border-white/20 hover:bg-white/[0.05] hover:text-slate-100"
              }`}
              onClick={() => setTheme(themeOption.name)}
            >
              <Icon className="h-6 w-6 flex-shrink-0" />
              <div className="flex flex-col items-center space-y-1">
                <div className="font-medium text-sm">{themeOption.label}</div>
                <div className="text-xs opacity-80 leading-tight">{themeOption.description}</div>
              </div>
            </Button>
          );
        })}
      </div>

      <div className="text-sm text-muted-foreground">
        <p>
          <strong>Tema actual:</strong>{" "}
          {theme === "light" ? "Claro" : theme === "dark" ? "Oscuro" : "Sistema"}
        </p>
        <p className="mt-1">Los cambios se aplicarán inmediatamente en toda la aplicación.</p>
      </div>
    </div>
  );
};

export default ThemeSection;
