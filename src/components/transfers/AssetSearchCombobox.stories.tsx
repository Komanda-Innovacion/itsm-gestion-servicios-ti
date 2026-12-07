import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Meta, StoryObj } from "@storybook/react";
import AssetSearchCombobox, { TransferableAsset } from "./AssetSearchCombobox";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

const sampleAssets: TransferableAsset[] = [
  {
    id: "a1",
    serial_number: "SN-HP-0001",
    brand: "HP",
    model: "ProBook 450",
    description: "Laptop HP ProBook 450 G9",
    business_unit_id: "bu1",
    status: "Activo",
    is_transferable: true,
    business_units: { name: "Finanzas" },
    locations: { name: "Oficina Central, Piso 2" },
  },
  {
    id: "a2",
    serial_number: "SN-DEL-0023",
    brand: "Dell",
    model: "Latitude 5440",
    description: "Laptop Dell Latitude 5440",
    business_unit_id: "bu2",
    status: "Activo",
    is_transferable: true,
    business_units: { name: "Comercial" },
    locations: { name: "Plaza Sur" },
  },
];

function Wrapper({ initial }: { initial: TransferableAsset[] }) {
  const [selected, setSelected] = useState<TransferableAsset[]>(initial);
  return (
    <div className="w-[560px] max-w-full">
      <AssetSearchCombobox selected={selected} onSelectedChange={setSelected} />
    </div>
  );
}

const meta: Meta<typeof AssetSearchCombobox> = {
  title: "Transferencias/AssetSearchCombobox",
  component: AssetSearchCombobox,
  decorators: [
    (Story) => (
      <QueryClientProvider client={queryClient}>
        <div className="p-6">
          <Story />
        </div>
      </QueryClientProvider>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const SinSeleccion: Story = {
  render: () => <Wrapper initial={[]} />,
};

export const ConSeleccion: Story = {
  render: () => <Wrapper initial={[sampleAssets[0], sampleAssets[1]]} />,
};

export const Deshabilitado: Story = {
  render: () => (
    <div className="w-[560px] max-w-full">
      <AssetSearchCombobox
        selected={sampleAssets.slice(0, 1)}
        onSelectedChange={() => {}}
        disabled
      />
    </div>
  ),
};
