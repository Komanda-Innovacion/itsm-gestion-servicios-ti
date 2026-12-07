import { PlaygroundChat } from "@/components/ai-playground/PlaygroundChat";

/**
 * AI Playground — Página principal (Fase D).
 *
 * Acceso exclusivo para el rol `owner` (protegido por `ProtectedRoute`
 * con `requireOwner` en `App.tsx`).
 * Reutiliza el componente `PlaygroundChat` para la interfaz de chat.
 */
const AiPlayground = () => {
  return (
    <div className="flex h-full flex-col">
      <PlaygroundChat />
    </div>
  );
};

export default AiPlayground;
