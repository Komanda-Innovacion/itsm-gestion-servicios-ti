import type { Meta, StoryObj } from "@storybook/react";
import { CalendarCheck2, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ServiciosVacio } from "./ServiciosVacio";

const meta: Meta<typeof ServiciosVacio> = {
  title: "Servicios/Estado vacío",
  component: ServiciosVacio,
  parameters: { layout: "centered" },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const CatalogoVacio: Story = {
  args: {
    icon: CreditCard,
    titulo: "Todavía no hay suscripciones registradas",
    descripcion:
      "Registra dominios, licencias, hosting y SaaS para controlar sus vencimientos y su gasto.",
    accion: <Button size="sm">Registrar suscripción</Button>,
  },
};

export const SinVencimientos: Story = {
  args: {
    icon: CalendarCheck2,
    titulo: "Nada vence en los próximos 30 días",
    descripcion:
      "No hay servicios vencidos ni próximos a vencer. Revisa la agenda completa para ver los próximos 90 días.",
    accion: <Button variant="outline" size="sm">Abrir agenda</Button>,
  },
};
