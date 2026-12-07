import React from "react";
import { Package, Search } from "lucide-react";
import { cn } from "@/lib/utils";

interface TonerEmptyStateProps {
  type: "no-data" | "no-results";
  className?: string;
}

const TonerEmptyState: React.FC<TonerEmptyStateProps> = ({ type, className }) => {
  const config = {
    "no-data": {
      icon: Package,
      title: "No hay registros de tóners",
      description: "Comienza agregando un nuevo registro de seguimiento de tóner.",
    },
    "no-results": {
      icon: Search,
      title: "Sin resultados",
      description: "No se encontraron tóners que coincidan con tu búsqueda o filtros.",
    },
  };

  const { icon: Icon, title, description } = config[type];

  return (
    <div
      className={cn("flex flex-col items-center justify-center py-12 px-4 text-center", className)}
    >
      <div className="h-16 w-16 rounded-full bg-muted/50 flex items-center justify-center mb-4">
        <Icon className="h-8 w-8 text-muted-foreground/50" />
      </div>
      <h3 className="text-lg font-semibold text-foreground mb-1">{title}</h3>
      <p className="text-sm text-muted-foreground max-w-[300px]">{description}</p>
    </div>
  );
};

export default TonerEmptyState;
