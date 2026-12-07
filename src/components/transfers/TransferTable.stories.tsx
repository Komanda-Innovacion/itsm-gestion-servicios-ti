import type { Meta, StoryObj } from "@storybook/react";
import TransferTable from "./TransferTable";
import { AssetTransfer, TransferWithRelations } from "@/types/transfers";

const meta: Meta<typeof TransferTable> = {
  title: "Transferencias/TransferTable",
  component: TransferTable,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof meta>;

function makeTransfer(partial: Partial<AssetTransfer>): TransferWithRelations {
  return {
    id: "t1",
    transfer_number: "TRF-2026-0001",
    asset_id: "a1",
    asset_description: "Laptop HP ProBook 450 G9",
    from_business_unit_id: "bu1",
    from_business_unit_name: "Finanzas",
    from_location: "Oficina Central, Piso 2",
    from_custodian_id: null,
    from_custodian_name: null,
    to_business_unit_id: "bu2",
    to_business_unit_name: "Comercial",
    to_location: "Plaza Sur",
    to_custodian_id: null,
    to_custodian_name: null,
    transfer_type: "REUBICACION_PLANEADA",
    reason: "Reestructuración del área comercial.",
    urgency_level: "NORMAL",
    request_date: "2026-08-01T10:00:00.000Z",
    effective_date: null,
    expected_return_date: null,
    status: "PENDIENTE_APROBACION",
    required_approvals: 1,
    approvals_count: 0,
    requested_by: "u1",
    requested_by_name: "Ana Torres",
    approved_by: null,
    approved_by_name: null,
    approval_date: null,
    approval_comments: null,
    executed_by: null,
    completed_by: null,
    completed_date: null,
    canceled_by: null,
    cancel_reason: null,
    related_ticket_id: null,
    related_purchase_id: null,
    evidence_files: [],
    additional_notes: null,
    created_at: "2026-08-01T10:00:00.000Z",
    updated_at: "2026-08-01T10:00:00.000Z",
    ...partial,
  };
}

const sampleRows: TransferWithRelations[] = [
  makeTransfer({
    id: "t1",
    transfer_number: "TRF-2026-0001",
    asset_description: "Laptop HP ProBook 450 G9",
    asset: {
      id: "a1",
      serial_number: "SN-HP-0001",
      brand: "HP",
      model: "ProBook 450",
      description: "Laptop HP ProBook 450 G9",
      business_unit_id: "bu1",
      status: "Activo",
      is_transferable: true,
    },
    urgency_level: "CRITICA",
    status: "ESCALADA",
    requested_by_name: "Ana Torres",
    request_date: "2026-07-30T09:00:00.000Z",
  }),
  makeTransfer({
    id: "t2",
    transfer_number: "TRF-2026-0002",
    asset_description: "Laptop Dell Latitude 5440",
    asset: {
      id: "a2",
      serial_number: "SN-DEL-0023",
      brand: "Dell",
      model: "Latitude 5440",
      description: "Laptop Dell Latitude 5440",
      business_unit_id: "bu2",
      status: "Activo",
      is_transferable: true,
    },
    transfer_type: "URGENCIA_OPERATIVA",
    urgency_level: "ALTA",
    status: "APROBADA",
    requested_by_name: "Luis Gómez",
    request_date: "2026-07-31T14:00:00.000Z",
  }),
  makeTransfer({
    id: "t3",
    transfer_number: "TRF-2026-0003",
    asset_description: 'Monitor LG 27"',
    asset: {
      id: "a3",
      serial_number: "SN-LG-0099",
      brand: "LG",
      model: "27UK650",
      description: 'Monitor LG 27"',
      business_unit_id: "bu3",
      status: "Activo",
      is_transferable: true,
    },
    transfer_type: "PRESTAMO_TEMPORAL",
    status: "COMPLETADA",
    requested_by_name: "María Díaz",
    request_date: "2026-08-01T10:00:00.000Z",
  }),
];

export const Default: Story = {
  args: {
    transfers: sampleRows,
    onView: (t) => console.log("Ver transferencia", t.transfer_number),
  },
};

export const Cargando: Story = {
  args: {
    transfers: [],
    onView: () => {},
    isLoading: true,
  },
};

export const Vacio: Story = {
  args: {
    transfers: [],
    onView: () => {},
  },
};
