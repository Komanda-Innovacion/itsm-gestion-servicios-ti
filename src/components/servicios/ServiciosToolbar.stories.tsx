import type { Meta, StoryObj } from "@storybook/react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ServiciosToolbar } from "./ServiciosToolbar";

const meta: Meta<typeof ServiciosToolbar> = {
  title: "Servicios/Barra de filtros",
  component: ServiciosToolbar,
  parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const CatalogoConFiltrosActivos: Story = {
  args: {
    busqueda: {
      valor: "Microsoft",
      placeholder: "Buscar servicio…",
      etiqueta: "Buscar servicios",
      onCambiar: () => undefined,
    },
    resultado: "3 servicios",
    hayFiltros: true,
    onLimpiar: () => undefined,
    chips: [
      { etiqueta: "Estado: Próxima a vencer", onQuitar: () => undefined },
      { etiqueta: "Proveedor: Microsoft", onQuitar: () => undefined },
    ],
    children: (
      <>
        <Select defaultValue="proxima">
          <SelectTrigger className="h-10 w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="proxima">Próximas a vencer</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="ghost" size="sm">Limpiar</Button>
      </>
    ),
  },
};

export const CatalogoSinFiltros: Story = {
  args: {
    busqueda: {
      valor: "",
      placeholder: "Buscar servicio…",
      etiqueta: "Buscar servicios",
      onCambiar: () => undefined,
    },
    resultado: "28 servicios",
    children: (
      <Select defaultValue="todos">
        <SelectTrigger className="h-10 w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="todos">Todos los estados</SelectItem>
        </SelectContent>
      </Select>
    ),
  },
};
