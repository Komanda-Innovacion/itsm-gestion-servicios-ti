import type { Meta, StoryObj } from "@storybook/react";
import TransferTimeline from "./TransferTimeline";
import { AssetTransferEvent } from "@/types/transfers";

const meta: Meta<typeof TransferTimeline> = {
  title: "Transferencias/TransferTimeline",
  component: TransferTimeline,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof meta>;

const baseEvent = {
  transfer_id: "t1",
  user_id: "u1",
  user_name: "Ana Torres",
  metadata: null,
};

const happyPath: AssetTransferEvent[] = [
  {
    ...baseEvent,
    id: "e1",
    event_type: "SOLICITADA",
    comments: "Se solicita el movimiento del equipo por reestructuración del área comercial.",
    created_at: "2026-08-01T09:00:00.000Z",
  },
  {
    ...baseEvent,
    id: "e2",
    event_type: "APROBADA",
    user_name: "Carlos Ruiz",
    comments: "Aprobada por el administrador.",
    created_at: "2026-08-01T10:30:00.000Z",
  },
  {
    ...baseEvent,
    id: "e3",
    event_type: "EN_TRANSITO",
    user_name: "Luis Gómez",
    created_at: "2026-08-02T08:15:00.000Z",
  },
  {
    ...baseEvent,
    id: "e4",
    event_type: "COMPLETADA",
    user_name: "Ana Torres",
    comments: "Recepción confirmada con firma del custodio.",
    created_at: "2026-08-02T11:45:00.000Z",
  },
];

const withEscalation: AssetTransferEvent[] = [
  { ...baseEvent, id: "e1", event_type: "SOLICITADA", created_at: "2026-07-30T08:00:00.000Z" },
  {
    ...baseEvent,
    id: "e2",
    event_type: "ESCALADA",
    user_name: "Sistema",
    comments: "Escalada automáticamente: más de 24h sin aprobación.",
    created_at: "2026-07-31T08:30:00.000Z",
  },
  {
    ...baseEvent,
    id: "e3",
    event_type: "RECHAZADA",
    user_name: "Carlos Ruiz",
    comments: "Se rechaza porque el activo está en garantía activa.",
    created_at: "2026-07-31T14:00:00.000Z",
  },
];

export const FlujoCompleto: Story = {
  args: { events: happyPath },
};

export const ConEscalacionYRechazo: Story = {
  args: { events: withEscalation },
};

export const SinEventos: Story = {
  args: { events: [] },
};
