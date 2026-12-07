import type { Meta, StoryObj } from "@storybook/react";
import TransferStatusBadge from "./TransferStatusBadge";
import { TRANSFER_STATUS_LABELS, TransferStatus } from "@/types/transfers";

const meta: Meta<typeof TransferStatusBadge> = {
  title: "Transferencias/TransferStatusBadge",
  component: TransferStatusBadge,
  parameters: { layout: "centered" },
  args: {
    status: "PENDIENTE_APROBACION",
  },
  argTypes: {
    status: {
      control: "select",
      options: Object.keys(TRANSFER_STATUS_LABELS) as TransferStatus[],
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const TodosLosEstados: Story = {
  render: () => (
    <div className="flex max-w-xl flex-wrap items-center gap-3 p-6">
      {(Object.keys(TRANSFER_STATUS_LABELS) as TransferStatus[]).map((status) => (
        <TransferStatusBadge key={status} status={status} />
      ))}
    </div>
  ),
};
