import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PlatformIdentitySettings from "./PlatformIdentitySettings";

const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const meta = {
  title: "Configuración/Identidad de la plataforma",
  component: PlatformIdentitySettings,
  decorators: [(Historia) => <QueryClientProvider client={cliente}><Historia /></QueryClientProvider>],
} satisfies Meta<typeof PlatformIdentitySettings>;
export default meta;
type Historia = StoryObj<typeof meta>;
export const ConfiguracionAdministrativa: Historia = {};
