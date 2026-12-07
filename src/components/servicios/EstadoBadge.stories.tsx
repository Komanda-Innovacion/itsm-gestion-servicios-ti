import type { Meta, StoryObj } from "@storybook/react";
import {
  ActivoBadge,
  CanalNotificacionPill,
  EstadoEjecucionBadge,
  EstadoNotificacionBadge,
  EstadoPagoBadge,
  EstadoSuscripcionBadge,
} from "./EstadoBadge";

const meta: Meta = {
  title: "Servicios/Indicadores de estado",
  parameters: { layout: "centered" },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const EstadosSuscripcion: Story = {
  render: () => (
    <div className="flex max-w-2xl flex-wrap gap-2 p-6">
      <EstadoSuscripcionBadge estado="activa" />
      <EstadoSuscripcionBadge estado="proxima_vencer" />
      <EstadoSuscripcionBadge estado="pendiente_renovacion" />
      <EstadoSuscripcionBadge estado="vencida" />
      <EstadoSuscripcionBadge estado="suspendida" />
      <EstadoSuscripcionBadge estado="cancelada" />
    </div>
  ),
};

export const EstadosDePago: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2 p-6">
      <EstadoPagoBadge estado="pendiente" />
      <EstadoPagoBadge estado="realizado" />
      <EstadoPagoBadge estado="vencido" />
      <EstadoPagoBadge estado="cancelado" />
    </div>
  ),
};

export const NotificacionesYCiclo: Story = {
  render: () => (
    <div className="flex max-w-xl flex-wrap items-center gap-3 p-6">
      <EstadoNotificacionBadge estado="pendiente" />
      <EstadoNotificacionBadge estado="enviado" />
      <EstadoNotificacionBadge estado="fallido" />
      <EstadoNotificacionBadge estado="reintentando" />
      <EstadoNotificacionBadge estado="cancelado" />
      <EstadoEjecucionBadge estado="exitoso" />
      <EstadoEjecucionBadge estado="parcial" />
      <EstadoEjecucionBadge estado="error" />
      <EstadoEjecucionBadge estado="en_proceso" />
    </div>
  ),
};

export const CanalesYActividad: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-4 p-6">
      <CanalNotificacionPill canal="email" />
      <CanalNotificacionPill canal="slack" />
      <ActivoBadge activo />
      <ActivoBadge activo={false} />
    </div>
  ),
};
