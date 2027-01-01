import "@/components/intelligence-dashboard/intelligence.css";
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
    <div className="ki-surface relative -m-4 flex h-[calc(100vh-7rem)] min-h-[560px] flex-col bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6">
      <PlaygroundChat className="min-h-0 flex-1" />
    </div>
  );
};

export default AiPlayground;
