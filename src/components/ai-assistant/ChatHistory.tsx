import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Bot, Clock, Trash2, Plus } from "lucide-react";
import type { ChatConversation } from "@/types/ai-assistant";

interface ChatHistoryProps {
  conversations: ChatConversation[];
  activeId?: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}

export function ChatHistory({
  conversations,
  activeId,
  onSelect,
  onNew,
  onDelete,
}: ChatHistoryProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-white/[0.06] p-4">
        <Button
          onClick={onNew}
          className="w-full border-white/[0.08] bg-white/[0.03] text-slate-200 hover:bg-white/[0.06] hover:text-slate-100"
          variant="outline"
        >
          <Plus className="mr-2 h-4 w-4" />
          Nueva Conversación
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="space-y-1 p-2">
          {conversations.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              <Bot className="mx-auto mb-2 h-8 w-8 opacity-50" />
              <p>Sin conversaciones</p>
            </div>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className={`group flex cursor-pointer items-center gap-2 rounded-lg p-2 transition-colors ${
                  activeId === conv.id
                    ? "bg-indigo-500/10 text-indigo-300"
                    : "text-slate-300 hover:bg-white/[0.06]"
                }`}
                onClick={() => onSelect(conv.id)}
              >
                <Clock className="h-4 w-4 shrink-0 opacity-50" />
                <span className="flex-1 truncate text-sm">{conv.titulo || "Nueva conversación"}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 shrink-0 text-slate-400 opacity-0 hover:bg-white/[0.06] hover:text-red-300 group-hover:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(conv.id);
                  }}
                  aria-label="Eliminar conversación"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
