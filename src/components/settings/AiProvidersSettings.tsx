import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Brain,
  CheckCircle2,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  Loader2,
  Save,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import "@/components/intelligence-dashboard/intelligence.css";
import {
  MODELOS_EMBEDDING_SUGERIDOS,
  PROVEEDORES_EMBEDDING,
  PROVEEDORES_IA,
  PROVEEDOR_POR_ID,
  esProveedorIA,
  type ProveedorEmbedding,
  type ProveedorIA,
} from "@/config/aiProveedores";
import {
  aiConfigService,
  type ResultadoPruebaProveedor,
} from "@/services/ai/configService";

type ModelosPorProveedor = Record<ProveedorIA, string>;

const DARK_CARD = "rounded-2xl border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none";
const DARK_INPUT =
  "border-white/[0.08] bg-[#0B0E14] text-sm text-slate-200 placeholder:text-slate-500 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";
const DARK_SELECT_TRIGGER =
  "rounded-lg border-white/[0.08] bg-[#0B0E14] text-sm text-slate-100 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:ring-offset-0 data-[state=open]:border-indigo-500";
const DARK_SELECT_CONTENT =
  "ki-portal rounded-xl border border-white/10 bg-[#131722] text-slate-200 shadow-2xl shadow-black/60";
const DARK_SELECT_ITEM =
  "rounded-lg text-slate-200 focus:bg-white/[0.08] focus:text-slate-100 data-[highlighted]:bg-white/[0.08] data-[highlighted]:text-slate-100";
const DARK_TAB_TRIGGER =
  "gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium text-slate-400 transition-colors focus-visible:ring-indigo-500/30 focus-visible:ring-offset-0 data-[state=active]:bg-white/[0.08] data-[state=active]:text-slate-50 data-[state=active]:shadow-none";

interface FormularioIA {
  proveedorAsistente: ProveedorIA;
  proveedorPlayground: ProveedorIA;
  modelosAsistente: ModelosPorProveedor;
  modelosPlayground: ModelosPorProveedor;
  baseUrls: Record<ProveedorIA, string>;
  proveedorEmbedding: ProveedorEmbedding;
  modeloEmbedding: string;
  temperatura: string;
  topP: string;
  maxTokens: string;
  limiteContexto: string;
  confianzaMinima: string;
  playgroundTemperatura: string;
  playgroundMaxTokens: string;
  systemPrompt: string;
  // Experiencia del cliente: proveedor/modelo independientes opcionales.
  experienciaHabilitado: boolean;
  proveedorExperiencia: ProveedorIA | "";
  modelosExperiencia: ModelosPorProveedor;
  experienciaTemperatura: string;
  experienciaMaxTokens: string;
  proveedorFallback: ProveedorIA | "";
  modelosFallback: ModelosPorProveedor;
}

const URL_OFICIAL: Record<ProveedorIA, string> = {
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com/v1",
  openrouter: "https://openrouter.ai/api/v1",
};

const VARIABLE_ENTORNO: Record<ProveedorIA, string> = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
};

function valor(config: Record<string, string>, clave: string, respaldo: string): string {
  const v = config[clave]?.trim();
  return v ? v : respaldo;
}

/** Estado inicial del formulario desde la configuración guardada (sin claves). */
function formularioDesdeConfig(config: Record<string, string>): FormularioIA {
  const proveedorAsistente = esProveedorIA(config["ia_proveedor_activo"])
    ? config["ia_proveedor_activo"]
    : "openrouter";
  const proveedorPlayground = esProveedorIA(config["ia_playground_proveedor"])
    ? config["ia_playground_proveedor"]
    : "openrouter";
  const proveedorEmbedding: ProveedorEmbedding =
    config["ia_embedding_proveedor"] === "openai" ? "openai" : "openrouter";

  const modelosAsistente: ModelosPorProveedor = {
    openai: valor(config, "ia_modelo_openai", PROVEEDOR_POR_ID.openai.modeloDefault),
    anthropic: valor(config, "ia_modelo_anthropic", PROVEEDOR_POR_ID.anthropic.modeloDefault),
    openrouter: valor(
      config,
      "ia_modelo_openrouter",
      valor(config, "modelo_openrouter", PROVEEDOR_POR_ID.openrouter.modeloDefault),
    ),
  };
  const modelosPlayground: ModelosPorProveedor = {
    openai: valor(config, "ia_playground_modelo_openai", PROVEEDOR_POR_ID.openai.modeloDefault),
    anthropic: valor(
      config,
      "ia_playground_modelo_anthropic",
      PROVEEDOR_POR_ID.anthropic.modeloDefault,
    ),
    openrouter: valor(
      config,
      "ia_playground_modelo_openrouter",
      valor(config, "playground_modelo_openrouter", "nvidia/nemotron-3.5-super-vl:free"),
    ),
  };

  const proveedorExperiencia = esProveedorIA(config["ia_experiencia_proveedor"])
    ? config["ia_experiencia_proveedor"]
    : "";
  const proveedorFallback = esProveedorIA(config["ia_experiencia_fallback_proveedor"])
    ? config["ia_experiencia_fallback_proveedor"]
    : "";
  const modelosExperiencia: ModelosPorProveedor = {
    openai: valor(config, "ia_experiencia_modelo_openai", modelosAsistente.openai),
    anthropic: valor(config, "ia_experiencia_modelo_anthropic", modelosAsistente.anthropic),
    openrouter: valor(config, "ia_experiencia_modelo_openrouter", modelosAsistente.openrouter),
  };
  const modelosFallback: ModelosPorProveedor = {
    openai: valor(
      config,
      "ia_experiencia_fallback_modelo_openai",
      PROVEEDOR_POR_ID.openai.modeloDefault,
    ),
    anthropic: valor(
      config,
      "ia_experiencia_fallback_modelo_anthropic",
      PROVEEDOR_POR_ID.anthropic.modeloDefault,
    ),
    openrouter: valor(
      config,
      "ia_experiencia_fallback_modelo_openrouter",
      PROVEEDOR_POR_ID.openrouter.modeloDefault,
    ),
  };

  return {
    proveedorAsistente,
    proveedorPlayground,
    modelosAsistente,
    modelosPlayground,
    baseUrls: {
      openai: config["ia_base_url_openai"]?.trim() ?? "",
      anthropic: config["ia_base_url_anthropic"]?.trim() ?? "",
      openrouter: config["ia_base_url_openrouter"]?.trim() ?? "",
    },
    proveedorEmbedding,
    modeloEmbedding: valor(config, "modelo_embeddings", "openai/text-embedding-3-small"),
    temperatura: valor(config, "temperatura", "0.3"),
    topP: valor(config, "top_p", "0.9"),
    maxTokens: valor(config, "max_tokens", "2048"),
    limiteContexto: valor(config, "limite_contexto", "5"),
    confianzaMinima: valor(config, "confianza_minima", "0.5"),
    playgroundTemperatura: valor(config, "ia_playground_temperatura", "0.2"),
    playgroundMaxTokens: valor(config, "ia_playground_max_tokens", "2048"),
    systemPrompt: config["system_prompt"] ?? "",
    experienciaHabilitado: config["ia_experiencia_habilitado"] === "true",
    proveedorExperiencia,
    modelosExperiencia,
    experienciaTemperatura: valor(config, "ia_experiencia_temperatura", "0.1"),
    experienciaMaxTokens: valor(config, "ia_experiencia_max_tokens", "2048"),
    proveedorFallback,
    modelosFallback,
  };
}

function numeroEnRango(texto: string, min: number, max: number, entero = false): boolean {
  const n = Number(texto);
  if (!Number.isFinite(n) || n < min || n > max) return false;
  return entero ? Number.isInteger(n) : true;
}

interface CampoModeloProps {
  id: string;
  etiqueta: string;
  proveedor: ProveedorIA;
  value: string;
  onChange: (valor: string) => void;
}

function CampoModelo({ id, etiqueta, proveedor, value, onChange }: CampoModeloProps) {
  const catalogo = PROVEEDOR_POR_ID[proveedor];
  const datalistId = `modelos-${id}-${proveedor}`;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{etiqueta}</Label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={catalogo.modeloDefault}
        list={datalistId}
        autoComplete="off"
        spellCheck={false}
        className={DARK_INPUT}
      />
      <datalist id={datalistId}>
        {catalogo.modelos.map((m) => (
          <option key={m.id} value={m.id}>
            {m.etiqueta}
          </option>
        ))}
      </datalist>
      <p className="type-meta">
        Elige una sugerencia o escribe cualquier modelo de {catalogo.nombre}.
      </p>
    </div>
  );
}

type EstadoPrueba =
  | { estado: "probando"; mensaje: string }
  | { estado: "ok" | "error"; mensaje: string }
  | null;

export function AiProvidersSettings() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormularioIA | null>(null);
  const [clavesDigitadas, setClavesDigitadas] = useState<Record<ProveedorIA, string>>({
    openai: "",
    anthropic: "",
    openrouter: "",
  });
  const [mostrarClave, setMostrarClave] = useState<Record<ProveedorIA, boolean>>({
    openai: false,
    anthropic: false,
    openrouter: false,
  });
  const [pruebas, setPruebas] = useState<Record<ProveedorIA, EstadoPrueba>>({
    openai: null,
    anthropic: null,
    openrouter: null,
  });
  const [confirmandoQuitar, setConfirmandoQuitar] = useState<ProveedorIA | null>(null);

  const { data: estado, isLoading, error } = useQuery({
    queryKey: ["ai-proveedores-ia"],
    queryFn: () => aiConfigService.obtenerEstadoProveedoresIA(),
  });

  // Inicializa el formulario una sola vez con lo guardado (ajuste de
  // estado durante el render, patrón recomendado por React para
  // derivar estado de props/datos sin efecto).
  if (estado && form === null) {
    setForm(formularioDesdeConfig(estado.config));
  }

  const invalidar = () => {
    queryClient.invalidateQueries({ queryKey: ["ai-proveedores-ia"] });
    queryClient.invalidateQueries({ queryKey: ["ai-config"] });
  };

  const guardarMutation = useMutation({
    mutationFn: async (payload: {
      actualizaciones: Array<{ clave: string; valor: string }>;
      cambiarProcesamiento: boolean;
      experienciaHabilitado: boolean;
    }) => {
      // Primero se decide el procesamiento (transición explícita); si falla,
      // no se guarda el resto para no dejar un estado ambiguo.
      let resultadoProcesamiento:
        | { habilitado: boolean; cron_programado: boolean; motivo?: string | null }
        | undefined;
      if (payload.cambiarProcesamiento) {
        resultadoProcesamiento = await aiConfigService.configurarProcesamientoExperiencia(
          payload.experienciaHabilitado,
        );
      }
      await aiConfigService.updateBatch(payload.actualizaciones);
      return resultadoProcesamiento;
    },
    onSuccess: (resultadoProcesamiento) => {
      setClavesDigitadas({ openai: "", anthropic: "", openrouter: "" });
      invalidar();
      if (resultadoProcesamiento?.habilitado && !resultadoProcesamiento.cron_programado) {
        toast.warning(
          `Configuración guardada, pero el cron no se programó${
            resultadoProcesamiento.motivo ? `: ${resultadoProcesamiento.motivo}` : ""
          }. El procesador puede invocarse manualmente por backend.`,
        );
      } else if (resultadoProcesamiento && !resultadoProcesamiento.habilitado) {
        toast.success("Análisis de experiencia desactivado y cron desprogramado");
      } else {
        toast.success("Configuración de IA guardada");
      }
    },
    onError: () => toast.error("Error al guardar la configuración de IA"),
  });

  const quitarClaveMutation = useMutation({
    mutationFn: (proveedor: ProveedorIA) => aiConfigService.quitarClaveProveedor(proveedor),
    onSuccess: (_data, proveedor) => {
      setConfirmandoQuitar(null);
      invalidar();
      toast.success(`Clave de ${PROVEEDOR_POR_ID[proveedor].nombre} eliminada`);
    },
    onError: () => toast.error("No se pudo quitar la clave guardada"),
  });

  if (isLoading || !form) {
    return (
      <div
        className="ki-surface space-y-4 rounded-2xl border border-white/[0.06] bg-[#0B0E14] p-4 md:p-6"
        aria-label="Cargando configuración de IA"
      >
        <Skeleton className="h-10 w-64 rounded-lg bg-white/[0.04]" />
        <Skeleton className="h-48 w-full rounded-2xl bg-white/[0.04]" />
        <Skeleton className="h-48 w-full rounded-2xl bg-white/[0.04]" />
      </div>
    );
  }

  if (error || !estado) {
    return (
      <Card className={cn("ki-surface", DARK_CARD)}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <XCircle className="h-5 w-5 text-destructive" />
            No se pudo cargar la configuración de IA
          </CardTitle>
          <CardDescription>
            Verifica que tu usuario tenga rol admin u owner e inténtalo de nuevo.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const actualizar = (parcial: Partial<FormularioIA>) =>
    setForm((prev) => (prev ? { ...prev, ...parcial } : prev));

  const actualizarModelo = (
    ambito: "modelosAsistente" | "modelosPlayground" | "modelosExperiencia" | "modelosFallback",
    proveedor: ProveedorIA,
    valorModelo: string,
  ) =>
    setForm((prev) =>
      prev ? { ...prev, [ambito]: { ...prev[ambito], [proveedor]: valorModelo } } : prev,
    );

  const probarProveedor = async (proveedor: ProveedorIA) => {
    setPruebas((prev) => ({ ...prev, [proveedor]: { estado: "probando", mensaje: "Probando…" } }));
    const resultado: ResultadoPruebaProveedor = await aiConfigService.probarProveedorIA({
      proveedor,
      modelo: form.modelosAsistente[proveedor],
      apiKey: clavesDigitadas[proveedor] || undefined,
      baseUrl: form.baseUrls[proveedor] || undefined,
    });
    setPruebas((prev) => ({
      ...prev,
      [proveedor]: {
        estado: resultado.ok ? "ok" : "error",
        mensaje: resultado.latenciaMs
          ? `${resultado.mensaje} (${resultado.latenciaMs} ms)`
          : resultado.mensaje,
      },
    }));
  };

  const handleGuardar = () => {
    const validaciones: Array<[string, boolean]> = [
      ["La temperatura debe estar entre 0 y 2", numeroEnRango(form.temperatura, 0, 2)],
      ["El top P debe estar entre 0 y 1", numeroEnRango(form.topP, 0, 1)],
      ["El máximo de tokens debe ser un entero entre 100 y 32000", numeroEnRango(form.maxTokens, 100, 32000, true)],
      ["El límite de contexto debe ser un entero entre 1 y 20", numeroEnRango(form.limiteContexto, 1, 20, true)],
      ["La confianza mínima debe estar entre 0 y 1", numeroEnRango(form.confianzaMinima, 0, 1)],
      ["La temperatura del Playground debe estar entre 0 y 2", numeroEnRango(form.playgroundTemperatura, 0, 2)],
      ["El máximo de tokens del Playground debe ser un entero entre 100 y 32000", numeroEnRango(form.playgroundMaxTokens, 100, 32000, true)],
      ["La temperatura de experiencia debe estar entre 0 y 2", numeroEnRango(form.experienciaTemperatura, 0, 2)],
      ["El máximo de tokens de experiencia debe ser un entero entre 100 y 32000", numeroEnRango(form.experienciaMaxTokens, 100, 32000, true)],
    ];
    const invalida = validaciones.find(([, ok]) => !ok);
    if (invalida) {
      toast.error(invalida[0]);
      return;
    }

    const actualizaciones: Array<{ clave: string; valor: string }> = [
      { clave: "ia_proveedor_activo", valor: form.proveedorAsistente },
      { clave: "ia_modelo_openai", valor: form.modelosAsistente.openai.trim() },
      { clave: "ia_modelo_anthropic", valor: form.modelosAsistente.anthropic.trim() },
      { clave: "ia_modelo_openrouter", valor: form.modelosAsistente.openrouter.trim() },
      { clave: "ia_base_url_openai", valor: form.baseUrls.openai.trim() },
      { clave: "ia_base_url_anthropic", valor: form.baseUrls.anthropic.trim() },
      { clave: "ia_base_url_openrouter", valor: form.baseUrls.openrouter.trim() },
      { clave: "ia_playground_proveedor", valor: form.proveedorPlayground },
      { clave: "ia_playground_modelo_openai", valor: form.modelosPlayground.openai.trim() },
      { clave: "ia_playground_modelo_anthropic", valor: form.modelosPlayground.anthropic.trim() },
      { clave: "ia_playground_modelo_openrouter", valor: form.modelosPlayground.openrouter.trim() },
      { clave: "ia_playground_temperatura", valor: form.playgroundTemperatura.trim() },
      { clave: "ia_playground_max_tokens", valor: form.playgroundMaxTokens.trim() },
      { clave: "ia_experiencia_habilitado", valor: form.experienciaHabilitado ? "true" : "false" },
      { clave: "ia_experiencia_proveedor", valor: form.proveedorExperiencia },
      { clave: "ia_experiencia_modelo_openai", valor: form.modelosExperiencia.openai.trim() },
      { clave: "ia_experiencia_modelo_anthropic", valor: form.modelosExperiencia.anthropic.trim() },
      { clave: "ia_experiencia_modelo_openrouter", valor: form.modelosExperiencia.openrouter.trim() },
      { clave: "ia_experiencia_temperatura", valor: form.experienciaTemperatura.trim() },
      { clave: "ia_experiencia_max_tokens", valor: form.experienciaMaxTokens.trim() },
      { clave: "ia_experiencia_fallback_proveedor", valor: form.proveedorFallback },
      { clave: "ia_experiencia_fallback_modelo_openai", valor: form.modelosFallback.openai.trim() },
      { clave: "ia_experiencia_fallback_modelo_anthropic", valor: form.modelosFallback.anthropic.trim() },
      { clave: "ia_experiencia_fallback_modelo_openrouter", valor: form.modelosFallback.openrouter.trim() },
      { clave: "ia_embedding_proveedor", valor: form.proveedorEmbedding },
      { clave: "modelo_embeddings", valor: form.modeloEmbedding.trim() },
      { clave: "temperatura", valor: form.temperatura.trim() },
      { clave: "top_p", valor: form.topP.trim() },
      { clave: "max_tokens", valor: form.maxTokens.trim() },
      { clave: "limite_contexto", valor: form.limiteContexto.trim() },
      { clave: "confianza_minima", valor: form.confianzaMinima.trim() },
      { clave: "system_prompt", valor: form.systemPrompt },
    ];
    // Las claves solo viajan cuando el admin teclea una nueva; vacío = conservar.
    for (const proveedor of Object.keys(clavesDigitadas) as ProveedorIA[]) {
      const digitada = clavesDigitadas[proveedor].trim();
      if (digitada) actualizaciones.push({ clave: `ia_api_key_${proveedor}`, valor: digitada });
    }
    const experienciaHabilitadaAntes = estado.config["ia_experiencia_habilitado"] === "true";
    guardarMutation.mutate({
      actualizaciones,
      cambiarProcesamiento: form.experienciaHabilitado !== experienciaHabilitadaAntes,
      experienciaHabilitado: form.experienciaHabilitado,
    });
  };

  return (
    <div className="ki-surface relative space-y-6 rounded-2xl border border-white/[0.06] bg-[#0B0E14] p-4 text-slate-50 antialiased md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="type-page-title flex items-center gap-2">
            <Brain className="h-6 w-6 text-indigo-400" />
            Proveedores de IA
          </h2>
          <p className="type-meta mt-1">
            OpenAI, Anthropic y OpenRouter para el asistente IA, el AI Playground y la inteligencia de experiencia
          </p>
        </div>
        <Button
          onClick={handleGuardar}
          disabled={guardarMutation.isPending}
          className="bg-indigo-600 text-white hover:bg-indigo-500"
        >
          {guardarMutation.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          Guardar
        </Button>
      </div>

      <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-3 text-xs text-slate-400">
        Las claves guardadas <strong className="text-slate-200">no se vuelven a mostrar</strong>{" "}
        (solo verás si están configuradas y sus últimos 4 caracteres). Si dejas una clave vacía, el
        servidor usa la variable de entorno correspondiente (<code>OPENAI_API_KEY</code>,{" "}
        <code>ANTHROPIC_API_KEY</code> o <code>OPENROUTER_API_KEY</code>) cuando exista. Los
        cambios aplican sin redesplegar las Edge Functions.
      </div>

      <Tabs defaultValue="proveedores" className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-1 gap-1 rounded-xl border border-white/[0.06] bg-white/[0.03] p-1 text-slate-400 sm:grid-cols-2 lg:grid-cols-4">
          <TabsTrigger value="proveedores" className={DARK_TAB_TRIGGER}>
            Proveedores y API Keys
          </TabsTrigger>
          <TabsTrigger value="asistente" className={DARK_TAB_TRIGGER}>
            Asistente y Prompts
          </TabsTrigger>
          <TabsTrigger value="experiencia" className={DARK_TAB_TRIGGER}>
            Experiencia del Cliente
          </TabsTrigger>
          <TabsTrigger value="playground" className={DARK_TAB_TRIGGER}>
            Playground y Embeddings
          </TabsTrigger>
        </TabsList>

        <TabsContent value="proveedores" className="mt-0 space-y-4">
          {/* ── Claves API ── */}
          <Card className={DARK_CARD}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <KeyRound className="h-5 w-5 text-slate-400" />
                API keys
              </CardTitle>
          <CardDescription>
            Una por proveedor. Escribe solo cuando quieras crearla o reemplazarla.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {PROVEEDORES_IA.map((proveedor) => {
            const infoClave = estado.claves[proveedor.id];
            const prueba = pruebas[proveedor.id];
            return (
              <div
                key={proveedor.id}
                className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor={`api-key-${proveedor.id}`} className="font-medium text-slate-200">
                    {proveedor.nombre}
                  </Label>
                  {infoClave.configurada ? (
                    <Badge
                      variant="secondary"
                      className="gap-1 border border-white/[0.08] bg-white/[0.04] text-slate-300"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      Guardada{infoClave.ultimos4 ? ` ····${infoClave.ultimos4}` : ""}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="border-white/10 text-slate-400">
                      Sin clave guardada
                    </Badge>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <div className="relative min-w-52 flex-1">
                    <Input
                      id={`api-key-${proveedor.id}`}
                      type={mostrarClave[proveedor.id] ? "text" : "password"}
                      value={clavesDigitadas[proveedor.id]}
                      onChange={(e) =>
                        setClavesDigitadas((prev) => ({ ...prev, [proveedor.id]: e.target.value }))
                      }
                      placeholder={
                        infoClave.configurada
                          ? "•••••••• (escribe para reemplazar)"
                          : proveedor.prefijoApiKey
                      }
                      autoComplete="off"
                      spellCheck={false}
                      className={cn(DARK_INPUT, "pr-10")}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                      onClick={() =>
                        setMostrarClave((prev) => ({ ...prev, [proveedor.id]: !prev[proveedor.id] }))
                      }
                      aria-label={mostrarClave[proveedor.id] ? "Ocultar clave" : "Mostrar clave"}
                    >
                      {mostrarClave[proveedor.id] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => probarProveedor(proveedor.id)}
                    disabled={prueba?.estado === "probando"}
                    className="border-white/[0.08] bg-white/[0.03] text-slate-300 hover:bg-white/[0.06] hover:text-slate-100"
                  >
                    {prueba?.estado === "probando" ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <FlaskConical className="mr-2 h-4 w-4" />
                    )}
                    Probar conexión
                  </Button>
                  {infoClave.configurada &&
                    (confirmandoQuitar === proveedor.id ? (
                      <Button
                        type="button"
                        variant="destructive"
                        onClick={() => quitarClaveMutation.mutate(proveedor.id)}
                        disabled={quitarClaveMutation.isPending}
                      >
                        <Trash2 className="mr-2 h-4 w-4" />
                        Confirmar quitarla
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        className="border border-red-500/20 text-red-400 hover:bg-red-500/10 hover:text-red-300"
                        onClick={() => setConfirmandoQuitar(proveedor.id)}
                      >
                        <Trash2 className="mr-2 h-4 w-4" />
                        Quitar guardada
                      </Button>
                    ))}
                </div>
                <p className="type-meta">
                  {proveedor.ayudaApiKey}{" "}
                  <a
                    href={proveedor.urlApiKeys}
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-400 underline underline-offset-2 hover:text-indigo-300"
                  >
                    Obtener clave
                  </a>
                  {" · "}Si la dejas vacía se usa <code>{VARIABLE_ENTORNO[proveedor.id]}</code>{" "}
                  del servidor.
                </p>
                {prueba && (
                  <p
                    className={`flex items-center gap-1.5 text-xs ${
                      prueba.estado === "ok"
                        ? "text-emerald-400"
                        : prueba.estado === "error"
                          ? "text-rose-400"
                          : "text-slate-400"
                    }`}
                    role="status"
                  >
                    {prueba.estado === "ok" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : prueba.estado === "error" ? (
                      <XCircle className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                    )}
                    <span className="break-all">{prueba.mensaje}</span>
                  </p>
                )}
              </div>
            );
          })}
            </CardContent>
          </Card>

          {/* ── URLs base (avanzado) ── */}
          <Card className={DARK_CARD}>
            <CardHeader>
              <CardTitle className="text-lg">URL base por proveedor (avanzado)</CardTitle>
              <CardDescription>
                Déjala vacía para usar la URL oficial. Solo se acepta HTTPS.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {PROVEEDORES_IA.map((proveedor) => (
                <div key={proveedor.id} className="space-y-2">
                  <Label htmlFor={`base-url-${proveedor.id}`} className="text-slate-300">
                    {proveedor.nombre}
                  </Label>
                  <Input
                    id={`base-url-${proveedor.id}`}
                    className={DARK_INPUT}
                    value={form.baseUrls[proveedor.id]}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev
                          ? { ...prev, baseUrls: { ...prev.baseUrls, [proveedor.id]: e.target.value } }
                          : prev,
                      )
                    }
                    placeholder={URL_OFICIAL[proveedor.id]}
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="asistente" className="mt-0 space-y-4">
          {/* ── Asistente IA ── */}
          <Card className={DARK_CARD}>
            <CardHeader>
              <CardTitle className="text-lg">Asistente IA y portal de colaboradores</CardTitle>
              <CardDescription>Proveedor y modelo que responden las consultas del asistente.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="proveedor-asistente">Proveedor activo</Label>
                  <Select
                    value={form.proveedorAsistente}
                    onValueChange={(v) => actualizar({ proveedorAsistente: v as ProveedorIA })}
                  >
                    <SelectTrigger id="proveedor-asistente" className={DARK_SELECT_TRIGGER}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className={DARK_SELECT_CONTENT}>
                      {PROVEEDORES_IA.map((p) => (
                        <SelectItem key={p.id} value={p.id} className={DARK_SELECT_ITEM}>
                          {p.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <CampoModelo
                  id="modelo-asistente"
                  etiqueta={`Modelo de ${PROVEEDOR_POR_ID[form.proveedorAsistente].nombre}`}
                  proveedor={form.proveedorAsistente}
                  value={form.modelosAsistente[form.proveedorAsistente]}
                  onChange={(v) => actualizarModelo("modelosAsistente", form.proveedorAsistente, v)}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="temperatura">Temperatura (0-2)</Label>
                  <Input
                    id="temperatura"
                    type="number"
                    step="0.1"
                    min="0"
                    max="2"
                    value={form.temperatura}
                    onChange={(e) => actualizar({ temperatura: e.target.value })}
                    className={DARK_INPUT}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="top-p">Top P (0-1)</Label>
                  <Input
                    id="top-p"
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    value={form.topP}
                    onChange={(e) => actualizar({ topP: e.target.value })}
                    className={DARK_INPUT}
                  />
                  <p className="type-meta">Aplica a OpenAI/OpenRouter.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="max-tokens">Máximo de tokens</Label>
                  <Input
                    id="max-tokens"
                    type="number"
                    min="100"
                    max="32000"
                    value={form.maxTokens}
                    onChange={(e) => actualizar({ maxTokens: e.target.value })}
                    className={DARK_INPUT}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="limite-contexto">Límite de contexto (fragmentos)</Label>
                  <Input
                    id="limite-contexto"
                    type="number"
                    min="1"
                    max="20"
                    value={form.limiteContexto}
                    onChange={(e) => actualizar({ limiteContexto: e.target.value })}
                    className={DARK_INPUT}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confianza">Confianza mínima (0-1)</Label>
                  <Input
                    id="confianza"
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    value={form.confianzaMinima}
                    onChange={(e) => actualizar({ confianzaMinima: e.target.value })}
                    className={DARK_INPUT}
                  />
                  <p className="type-meta">
                    Umbral mínimo de similitud para incluir fragmentos en el contexto.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="system-prompt">Prompt del sistema</Label>
                <Textarea
                  id="system-prompt"
                  value={form.systemPrompt}
                  onChange={(e) => actualizar({ systemPrompt: e.target.value })}
                  rows={6}
                  className={cn(DARK_INPUT, "font-mono text-sm")}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="experiencia" className="mt-0 space-y-4">
          {/* ── Experiencia del cliente ── */}
          <Card className={DARK_CARD}>
            <CardHeader>
              <CardTitle className="text-lg">Experiencia del cliente (Comunicación)</CardTitle>
              <CardDescription>
                Proveedor y modelo para el análisis asíncrono de correos, comentarios y respuestas.
                Si dejas el proveedor en «Heredar del asistente», reutiliza esa configuración. El
                respaldo solo se usa si está configurado explícitamente. El análisis inicia
                desactivado; al activarlo se programa el cron de forma explícita (requiere pg_cron y
                pg_net) y al desactivarlo se desprograma.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-3">
                <Switch
                  id="experiencia-habilitado"
                  checked={form.experienciaHabilitado}
                  onCheckedChange={(checked) => actualizar({ experienciaHabilitado: checked })}
                  className="data-[state=checked]:bg-indigo-600 focus-visible:ring-indigo-500/30"
                />
                <Label htmlFor="experiencia-habilitado" className="cursor-pointer">
                  Análisis de experiencia habilitado
                </Label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="proveedor-experiencia">Proveedor de experiencia</Label>
                  <Select
                    value={form.proveedorExperiencia || "heredar"}
                    onValueChange={(v) =>
                      actualizar({
                        proveedorExperiencia: v === "heredar" ? "" : (v as ProveedorIA),
                      })
                    }
                  >
                    <SelectTrigger id="proveedor-experiencia" className={DARK_SELECT_TRIGGER}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className={DARK_SELECT_CONTENT}>
                      <SelectItem value="heredar" className={DARK_SELECT_ITEM}>
                        Heredar del asistente
                      </SelectItem>
                      {PROVEEDORES_IA.map((p) => (
                        <SelectItem key={p.id} value={p.id} className={DARK_SELECT_ITEM}>
                          {p.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              {form.proveedorExperiencia ? (
                <CampoModelo
                  id="modelo-experiencia"
                  etiqueta={`Modelo de experiencia (${PROVEEDOR_POR_ID[form.proveedorExperiencia].nombre})`}
                  proveedor={form.proveedorExperiencia}
                  value={form.modelosExperiencia[form.proveedorExperiencia]}
                  onChange={(v) =>
                    actualizarModelo(
                      "modelosExperiencia",
                      form.proveedorExperiencia as ProveedorIA,
                      v,
                    )
                  }
                />
              ) : (
                <div className="flex items-end pb-2">
                  <p className="type-meta">
                    Hereda proveedor y modelo del asistente. Selecciona uno para usar un modelo
                    independiente.
                  </p>
                </div>
              )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="experiencia-temperatura">
                    Temperatura de experiencia (0-2)
                  </Label>
                  <Input
                    id="experiencia-temperatura"
                    type="number"
                    step="0.1"
                    min="0"
                    max="2"
                    value={form.experienciaTemperatura}
                    onChange={(e) => actualizar({ experienciaTemperatura: e.target.value })}
                    className={DARK_INPUT}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="experiencia-max-tokens">Máximo de tokens por análisis</Label>
                  <Input
                    id="experiencia-max-tokens"
                    type="number"
                    min="100"
                    max="32000"
                    value={form.experienciaMaxTokens}
                    onChange={(e) => actualizar({ experienciaMaxTokens: e.target.value })}
                    className={DARK_INPUT}
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="proveedor-fallback">Proveedor de respaldo (opcional)</Label>
                  <Select
                    value={form.proveedorFallback || "ninguno"}
                    onValueChange={(v) =>
                      actualizar({
                        proveedorFallback: v === "ninguno" ? "" : (v as ProveedorIA),
                      })
                    }
                  >
                    <SelectTrigger id="proveedor-fallback" className={DARK_SELECT_TRIGGER}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className={DARK_SELECT_CONTENT}>
                      <SelectItem value="ninguno" className={DARK_SELECT_ITEM}>
                        Sin respaldo
                      </SelectItem>
                      {PROVEEDORES_IA.map((p) => (
                        <SelectItem key={p.id} value={p.id} className={DARK_SELECT_ITEM}>
                          {p.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {form.proveedorFallback && (
                  <CampoModelo
                    id="modelo-fallback"
                    etiqueta={`Modelo de respaldo (${PROVEEDOR_POR_ID[form.proveedorFallback].nombre})`}
                    proveedor={form.proveedorFallback}
                    value={form.modelosFallback[form.proveedorFallback]}
                    onChange={(v) =>
                      actualizarModelo("modelosFallback", form.proveedorFallback as ProveedorIA, v)
                    }
                  />
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="playground" className="mt-0 space-y-4">
          {/* ── AI Playground ── */}
          <Card className={DARK_CARD}>
            <CardHeader>
              <CardTitle className="text-lg">AI Playground</CardTitle>
              <CardDescription>
                Proveedor y modelo independientes, exclusivos del rol owner. El prompt de seguridad y
                las herramientas de solo lectura no son configurables.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="proveedor-playground">Proveedor del Playground</Label>
                  <Select
                    value={form.proveedorPlayground}
                    onValueChange={(v) => actualizar({ proveedorPlayground: v as ProveedorIA })}
                  >
                    <SelectTrigger id="proveedor-playground" className={DARK_SELECT_TRIGGER}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className={DARK_SELECT_CONTENT}>
                      {PROVEEDORES_IA.map((p) => (
                        <SelectItem key={p.id} value={p.id} className={DARK_SELECT_ITEM}>
                          {p.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <CampoModelo
                  id="modelo-playground"
                  etiqueta={`Modelo del Playground (${PROVEEDOR_POR_ID[form.proveedorPlayground].nombre})`}
                  proveedor={form.proveedorPlayground}
                  value={form.modelosPlayground[form.proveedorPlayground]}
                  onChange={(v) => actualizarModelo("modelosPlayground", form.proveedorPlayground, v)}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="playground-temperatura">Temperatura (0-2)</Label>
                  <Input
                    id="playground-temperatura"
                    type="number"
                    step="0.1"
                    min="0"
                    max="2"
                    value={form.playgroundTemperatura}
                    onChange={(e) => actualizar({ playgroundTemperatura: e.target.value })}
                    className={DARK_INPUT}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="playground-max-tokens">Máximo de tokens por respuesta</Label>
                  <Input
                    id="playground-max-tokens"
                    type="number"
                    min="100"
                    max="32000"
                    value={form.playgroundMaxTokens}
                    onChange={(e) => actualizar({ playgroundMaxTokens: e.target.value })}
                    className={DARK_INPUT}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ── Embeddings ── */}
          <Card className={DARK_CARD}>
            <CardHeader>
              <CardTitle className="text-lg">Embeddings (búsqueda semántica)</CardTitle>
              <CardDescription>
                Anthropic no ofrece embeddings: elige OpenAI directo u OpenRouter.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="proveedor-embedding">Proveedor de embeddings</Label>
                <Select
                  value={form.proveedorEmbedding}
                  onValueChange={(v) => actualizar({ proveedorEmbedding: v as ProveedorEmbedding })}
                >
                  <SelectTrigger id="proveedor-embedding" className={DARK_SELECT_TRIGGER}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className={DARK_SELECT_CONTENT}>
                    {PROVEEDORES_EMBEDDING.map((p) => (
                      <SelectItem key={p.id} value={p.id} className={DARK_SELECT_ITEM}>
                        {p.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="modelo-embedding">Modelo de embeddings</Label>
                <Input
                  id="modelo-embedding"
                  value={form.modeloEmbedding}
                  onChange={(e) => actualizar({ modeloEmbedding: e.target.value })}
                  placeholder="openai/text-embedding-3-small"
                  list="modelos-embedding"
                  autoComplete="off"
                  spellCheck={false}
                  className={DARK_INPUT}
                />
                <datalist id="modelos-embedding">
                  {MODELOS_EMBEDDING_SUGERIDOS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.etiqueta}
                    </option>
                  ))}
                </datalist>
                <p className="type-meta">
                  Debe coincidir con la dimensión de los vectores ya indexados (1536) si no reindexas
                  la base de conocimiento.
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
