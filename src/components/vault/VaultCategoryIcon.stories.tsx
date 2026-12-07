import type { Meta, StoryObj } from "@storybook/react";
import VaultCategoryIcon from "./VaultCategoryIcon";
import { VAULT_CATEGORIES, VaultCategory } from "@/types/vault";
import { categoryLabel } from "./vault-tokens";

const meta: Meta<typeof VaultCategoryIcon> = {
  title: "Bóveda/VaultCategoryIcon",
  component: VaultCategoryIcon,
  parameters: { layout: "centered" },
  argTypes: {
    category: {
      control: "select",
      options: VAULT_CATEGORIES.map((c) => c.value),
    },
  },
  args: { category: "login" },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const TodasLasCategorias: Story = {
  render: () => (
    <div className="flex max-w-xl flex-wrap items-center gap-4 p-6">
      {(VAULT_CATEGORIES.map((c) => c.value) as VaultCategory[]).map((category) => (
        <div key={category} className="flex flex-col items-center gap-1.5">
          <VaultCategoryIcon category={category} />
          <span className="text-xs text-muted-foreground">{categoryLabel(category)}</span>
        </div>
      ))}
    </div>
  ),
};
