import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import EvidenceUploader from "./EvidenceUploader";

const meta: Meta<typeof EvidenceUploader> = {
  title: "Transferencias/EvidenceUploader",
  component: EvidenceUploader,
  parameters: { layout: "centered" },
};

export default meta;
type Story = StoryObj<typeof meta>;

function Controlled({ initial, disabled }: { initial: File[]; disabled?: boolean }) {
  const [files, setFiles] = useState(initial);
  return <EvidenceUploader files={files} onFilesChange={setFiles} disabled={disabled} />;
}

export const Vacio: Story = {
  render: () => <Controlled initial={[]} />,
};

export const ConArchivos: Story = {
  render: () => (
    <Controlled
      initial={[
        new File(["contenido-de-imagen"], "foto-equipo.jpg", { type: "image/jpeg" }),
        new File(["%PDF-1.4..."], "factura-proveedor.pdf", { type: "application/pdf" }),
      ]}
    />
  ),
};

export const Deshabilitado: Story = {
  render: () => (
    <Controlled
      disabled
      initial={[
        new File(["x"], "evidencia-comprobante.xlsx", {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      ]}
    />
  ),
};
