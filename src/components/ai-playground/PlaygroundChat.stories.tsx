import type { Meta, StoryObj } from "@storybook/react";
import { PlaygroundChat } from "./PlaygroundChat";

const meta: Meta<typeof PlaygroundChat> = {
  title: "AI Playground/PlaygroundChat",
  component: PlaygroundChat,
  parameters: {
    layout: "centered",
    docs: {
      description: {
        story:
          "Interfaz de chat para consultar datos del ITSM usando lenguaje natural. Acceso exclusivo para el rol owner.",
      },
    },
  },
  tags: ["autodocs"],
  args: {
    className: "w-full max-w-4xl h-[600px]",
  },
};

export default meta;
type Story = StoryObj<typeof PlaygroundChat>;

export const Default: Story = {
  args: {
    className: "w-full max-w-4xl h-[600px]",
  },
  parameters: {
    docs: {
      description: {
        story:
          "Estado vacío: muestra el avatar del asistente, descripción y las preguntas sugeridas basadas en `PLAYGROUND_SUGGESTED_QUESTIONS`.",
      },
    },
  },
};

export const Loading: Story = {
  args: {
    className: "w-full max-w-4xl h-[600px]",
  },
  parameters: {
    docs: {
      description: {
        story:
          "Estado de carga: muestra el avatar del asistente con animación de puntos que indican que se está analizando información.",
      },
    },
  },
};

export const WithError: Story = {
  args: {
    className: "w-full max-w-4xl h-[600px]",
  },
  parameters: {
    docs: {
      description: {
        story:
          "Estado de error: muestra el mensaje de error con botón de reintento y animación de error.",
      },
    },
  },
};
