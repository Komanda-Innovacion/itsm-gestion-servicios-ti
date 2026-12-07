import { useState, useCallback } from "react";
import {
  classifyTicketWithAI,
  type CategorySuggestion,
} from "@/services/ticketClassificationService";

interface UseTicketClassificationReturn {
  suggestion: CategorySuggestion | null;
  isLoading: boolean;
  error: string | null;
  classify: (title: string, description: string) => Promise<void>;
  clearSuggestion: () => void;
}

export function useTicketClassification(): UseTicketClassificationReturn {
  const [suggestion, setSuggestion] = useState<CategorySuggestion | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const classify = useCallback(async (title: string, description: string) => {
    if (!title.trim() || title.length < 2) {
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const result = await classifyTicketWithAI(title, description);
      setSuggestion(result);
    } catch (err) {
      console.error("Classification error:", err);
      setError("Error al clasificar el ticket");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const clearSuggestion = useCallback(() => {
    setSuggestion(null);
    setError(null);
  }, []);

  return {
    suggestion,
    isLoading,
    error,
    classify,
    clearSuggestion,
  };
}

export default useTicketClassification;
