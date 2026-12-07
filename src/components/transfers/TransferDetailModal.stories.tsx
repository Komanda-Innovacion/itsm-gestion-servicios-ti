import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Meta, StoryObj } from "@storybook/react";
import TransferDetailModal from "./TransferDetailModal";
import { AuthProvider } from "@/contexts/AuthContext";
import { TransferWithRelations } from "@/types/transfers";

const meta: Meta<typeof TransferDetailModal> = {
  title: "Transferencias/TransferDetailModal",
  component: TransferDetailModal,
  parameters: { layout: "centered" },
};

export default meta;
type Story = StoryObj<typeof meta>;

function makeTransfer(partial: Partial<TransferWithRelations>): TransferWithRelations {
  return {
    id: "mock-1",
    transfer_number: "TRF-2026-0001",
    asset_id: "a1",
    asset_description: "Laptop HP ProBook 450 G9",
    from_business_unit_id: "bu1",
    from_business_unit_name: "Finanzas",
    from_location: "Oficina Central, Piso 2",
    from_custodian_id: "u1",
    from_custodian_name: "Ana Torres",
    to_business_unit_id: "bu2",
    to_business_unit_name: "Comercial",
    to_location: "Plaza Sur",
    to_custodian_id: "u3",
    to_custodian_name: "María Díaz",
    transfer_type: "REUBICACION_PLANEADA",
    reason:
      "Se reubica el equipo por la reestructuración del área comercial. El activo será utilizado por el nuevo líder de zona.",
    urgency_level: "ALTA",
    request_date: "2026-08-01T10:00:00.000Z",
    effective_date: "2026-08-02T09:00:00.000Z",
    expected_return_date: "2026-10-01T00:00:00.000Z",
    status: "APROBADA",
    required_approvals: 2,
    approvals_count: 2,
    requested_by: "u1",
    requested_by_name: "Ana Torres",
    approved_by: "u2",
    approved_by_name: "Carlos Ruiz",
    approval_date: "2026-08-01T11:30:00.000Z",
    approval_comments: "Aprobada por el administrador.",
    executed_by: null,
    completed_by: null,
    completed_date: null,
    canceled_by: null,
    cancel_reason: null,
    related_ticket_id: null,
    related_purchase_id: null,
    evidence_files: [
      {
        id: "ev1",
        file_path: "transfers/mock-1/foto-equipo.jpg",
        file_name: "foto-equipo.jpg",
        file_type: "image/jpeg",
        file_size: 245760,
        uploaded_at: "2026-08-01T10:05:00.000Z",
      },
    ],
    additional_notes: "Coordinar con logística para el traslado.",
    created_at: "2026-08-01T10:00:00.000Z",
    updated_at: "2026-08-01T11:30:00.000Z",
    approvals: [
      {
        id: "ap1",
        transfer_id: "mock-1",
        approver_id: "u2",
        approver_name: "Carlos Ruiz",
        approval_role: "SUPER_ADMIN",
        decision: "APROBADA",
        comments: "De acuerdo con el movimiento.",
        decided_at: "2026-08-01T11:00:00.000Z",
      },
      {
        id: "ap2",
        transfer_id: "mock-1",
        approver_id: "u5",
        approver_name: "Sofía López",
        approval_role: "SUPER_ADMIN",
        decision: "APROBADA",
        comments: null,
        decided_at: "2026-08-01T11:30:00.000Z",
      },
    ],
    events: [
      {
        id: "e1",
        transfer_id: "mock-1",
        event_type: "SOLICITADA",
        user_id: "u1",
        user_name: "Ana Torres",
        comments: "Se solicita el movimiento del equipo.",
        metadata: null,
        created_at: "2026-08-01T10:00:00.000Z",
      },
      {
        id: "e2",
        transfer_id: "mock-1",
        event_type: "APROBADA",
        user_id: "u2",
        user_name: "Carlos Ruiz",
        comments: "Aprobada por el administrador.",
        metadata: null,
        created_at: "2026-08-01T11:30:00.000Z",
      },
    ],
    ...partial,
  };
}

function withTransfer(transfer: TransferWithRelations) {
  return (Story: () => ReactNode) => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    queryClient.setQueryData(["transfer", transfer.id], transfer);
    return (
      <MemoryRouter initialEntries={["/inventory/transfers/mock-1"]}>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <Story />
          </AuthProvider>
        </QueryClientProvider>
      </MemoryRouter>
    );
  };
}

const args = {
  transferId: "mock-1",
  onClose: () => console.log("Cerrar modal"),
};

export const Aprobada: Story = {
  decorators: [withTransfer(makeTransfer({}))],
  args,
};

export const EnTransito: Story = {
  decorators: [
    withTransfer(
      makeTransfer({
        status: "EN_TRANSITO",
        executed_by: "u2",
        events: [
          ...makeTransfer({}).events!,
          {
            id: "e3",
            transfer_id: "mock-1",
            event_type: "EN_TRANSITO",
            user_id: "u2",
            user_name: "Carlos Ruiz",
            comments: "Movimiento físico iniciado.",
            metadata: null,
            created_at: "2026-08-02T09:00:00.000Z",
          },
        ],
      }),
    ),
  ],
  args,
};

export const Escalada: Story = {
  decorators: [
    withTransfer(
      makeTransfer({
        transfer_number: "TRF-2026-0002",
        status: "ESCALADA",
        urgency_level: "CRITICA",
        required_approvals: 3,
        approvals_count: 0,
        approval_comments: null,
        events: [
          {
            id: "e1",
            transfer_id: "mock-1",
            event_type: "SOLICITADA",
            user_id: "u1",
            user_name: "Ana Torres",
            comments: null,
            metadata: null,
            created_at: "2026-07-30T08:00:00.000Z",
          },
          {
            id: "e2",
            transfer_id: "mock-1",
            event_type: "ESCALADA",
            user_id: null,
            user_name: "Sistema",
            comments: "Escalada automáticamente: más de 24h sin aprobación.",
            metadata: null,
            created_at: "2026-07-31T08:30:00.000Z",
          },
        ],
      }),
    ),
  ],
  args,
};
