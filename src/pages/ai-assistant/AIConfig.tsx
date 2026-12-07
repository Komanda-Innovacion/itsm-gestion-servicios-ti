import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Brain, Save, Loader2, Eye, EyeOff } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { aiConfigService } from "@/services/ai/configService";
import type { KnowledgeConfig } from "@/types/ai-assistant";

export default function AIConfig() {
  const queryClient = useQueryClient();
  const [configs, setConfigs] = useState<Record<string, string>>({});
  const [showApiKey, setShowApiKey] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["ai-config"],
    queryFn: () => aiConfigService.getAll(),
  });

  useEffect(() => {
    if (data) {
      const map: Record<string, string> = {};
      data.forEach((c) => {
        map[c.clave] = c.valor;
      });
      setConfigs(map);
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: (updates: { clave: string; valor: string }[]) =>
      aiConfigService.updateBatch(updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ai-config"] });
      toast.success("Configuración guardada");
    },
    onError: () => toast.error("Error al guardar configuración"),
  });

  const updateConfig = (key: string, value: string) => {
    setConfigs((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = () => {
    const entries = Object.entries(configs).map(([clave, valor]) => ({ clave, valor }));
    saveMutation.mutate(entries);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Brain className="h-6 w-6 text-primary" />
            Configuración IA
          </h1>
          <p className="text-sm text-muted-foreground">
            Configura el asistente de IA y la generación de embeddings
          </p>
        </div>
        <Button onClick={handleSave} disabled={saveMutation.isPending}>
          {saveMutation.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          Guardar
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Modelo de IA</CardTitle>
          <CardDescription>Configuración del modelo para respuestas</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="modelo">Modelo OpenRouter</Label>
            <Input
              id="modelo"
              value={configs["modelo_openrouter"] || ""}
              onChange={(e) => updateConfig("modelo_openrouter", e.target.value)}
              placeholder="tencent/hy3:free"
            />
            <p className="text-xs text-muted-foreground">
              Modelo de OpenRouter para generar respuestas
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="embedding">Modelo de Embeddings</Label>
            <Input
              id="embedding"
              value={configs["modelo_embeddings"] || ""}
              onChange={(e) => updateConfig("modelo_embeddings", e.target.value)}
              placeholder="openai/text-embedding-3-small"
            />
            <p className="text-xs text-muted-foreground">
              Modelo para generar embeddings de búsqueda semántica
            </p>
          </div>

          <Separator />

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="temperatura">Temperatura (0-2)</Label>
              <Input
                id="temperatura"
                type="number"
                step="0.1"
                min="0"
                max="2"
                value={configs["temperatura"] || "0.3"}
                onChange={(e) => updateConfig("temperatura", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="top_p">Top P (0-1)</Label>
              <Input
                id="top_p"
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={configs["top_p"] || "0.9"}
                onChange={(e) => updateConfig("top_p", e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="max_tokens">Máximo de Tokens</Label>
              <Input
                id="max_tokens"
                type="number"
                min="100"
                max="8192"
                value={configs["max_tokens"] || "2048"}
                onChange={(e) => updateConfig("max_tokens", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="limite_contexto">Límite de Contexto (fragmentos)</Label>
              <Input
                id="limite_contexto"
                type="number"
                min="1"
                max="20"
                value={configs["limite_contexto"] || "5"}
                onChange={(e) => updateConfig("limite_contexto", e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="confianza">Confianza Mínima (0-1)</Label>
            <Input
              id="confianza"
              type="number"
              step="0.05"
              min="0"
              max="1"
              value={configs["confianza_minima"] || "0.5"}
              onChange={(e) => updateConfig("confianza_minima", e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Umbral mínimo de similitud para incluir fragmentos en el contexto
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Prompt del Sistema</CardTitle>
          <CardDescription>Instrucciones que guían el comportamiento del asistente</CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            value={configs["system_prompt"] || ""}
            onChange={(e) => updateConfig("system_prompt", e.target.value)}
            rows={8}
            className="font-mono text-sm"
          />
        </CardContent>
      </Card>
    </div>
  );
}
