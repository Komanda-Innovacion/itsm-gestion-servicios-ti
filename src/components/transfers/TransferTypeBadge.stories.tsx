import type { Meta, StoryObj } from "@storybook/react";
import TransferTypeBadge, { UrgencyBadge } from "./TransferTypeBadge";
import { TRANSFER_TYPE_LABELS, TransferType } from "@/types/transfers";

const meta: Meta<typeof TransferTypeBadge> = {
  title: "Transferencias/TransferTypeBadge",
  component: TransferTypeBadge,
  parameters: { layout: "centered" },
  args: {
    type: "REUBICACION_PLANEADA",
  },
  argTypes: {
    type: {
      control: "select",
      options: Object.keys(TRANSFER_TYPE_LABELS) as TransferType[],
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const TodosLosTipos: Story = {
  render: () => (
    <div className="flex max-w-xl flex-wrap items-center gap-3 p-6">
      {(Object.keys(TRANSFER_TYPE_LABELS) as TransferType[]).map((type) => (
        <TransferTypeBadge key={type} type={type} />
      ))}
    </div>
  ),
};

export const Urgencias: Story = {
  render: () => (
    <div className="flex items-center gap-3 p-6">
      <UrgencyBadge urgency="NORMAL" />
      <UrgencyBadge urgency="ALTA" />
      <UrgencyBadge urgency="CRITICA" />
    </div>
  ),
};
