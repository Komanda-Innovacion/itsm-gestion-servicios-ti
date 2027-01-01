import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { IssueDialog } from "@/components/eos/IssueDialog";
import { IssueEditDialog } from "@/components/eos/IssueEditDialog";
import { IssueList } from "@/components/eos/IssueList";
import { EosTabs } from "@/components/eos/EosTabs";
import { eosIssueService } from "@/services/eosIssueService";
import { eosIaService } from "@/services/eosIaService";
import { eosService, type ActualizarIssueInput } from "@/services/eosService";
import { listarPerfilesEos } from "@/services/eosCommon";
import type { EosCausaRaizIa, EosIssue, EosIssueEstado } from "@/types/eos";
import type { ResolucionIssueFormValues } from "@/schemas/eosSchema";
import { cn } from "@/lib/utils";
import {
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_CARD,
  GESTION_DIALOG_BODY,
  GESTION_DIALOG_CONTENT,
  GESTION_DIALOG_DESCRIPTION,
  GESTION_DIALOG_FOOTER,
  GESTION_DIALOG_HEADER,
  GESTION_DIALOG_TITLE,
  GESTION_LABEL,
  GESTION_SURFACE,
  GESTION_TEXTAREA,
} from "@/components/gestion/gestionStyles";

export default function EosIssuesPage() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [crearAbierto, setCrearAbierto] = useState(false);
  const [issueEditando, setIssueEditando] = useState<EosIssue | null>(null);
  const [issueResolviendo, setIssueResolviendo] = useState<EosIssue | null>(null);
  const [causaRaiz, setCausaRaiz] = useState("");
  const [resolucion, setResolucion] = useState("");
  const [errorResolucion, setErrorResolucion] = useState("");
  const [sugerenciaIa, setSugerenciaIa] = useState<EosCausaRaizIa | null>(null);

  const { data: perfiles = [] } = useQuery({
    queryKey: ["eos-perfiles"],
    queryFn: listarPerfilesEos,
  });

  const {
    data: issues = [],
    isLoading,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["eos-issues"],
    queryFn: () => eosIssueService.fetchIssues(),
  });

  const estadoMutation = useMutation({
    mutationFn: (variables: { id: string; estado: EosIssueEstado }) =>
      eosService.actualizarEstadoIssue(variables.id, variables.estado),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["eos-issues"] });
      toast.success("Estado del Issue actualizado");
    },
    onError: (err: Error) => {
      toast.error(`No se pudo actualizar el Issue: ${err.message}`);
    },
  });

  const editarMutation = useMutation({
    mutationFn: (variables: { id: string; input: ActualizarIssueInput }) =>
      eosService.actualizarIssue(variables.id, variables.input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["eos-issues"] });
      toast.success("Issue actualizado");
      setIssueEditando(null);
    },
    onError: (err: Error) => {
      toast.error(`No se pudo actualizar el Issue: ${err.message}`);
    },
  });

  const resolverMutation = useMutation({
    mutationFn: (variables: { id: string; input: ResolucionIssueFormValues }) =>
      eosService.resolverIssue(variables.id, variables.input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["eos-issues"] });
      toast.success("Issue resuelto");
      setIssueResolviendo(null);
    },
    onError: (err: Error) => {
      toast.error(`No se pudo resolver el Issue: ${err.message}`);
    },
  });

  const causaRaizIaMutation = useMutation({
    mutationFn: (issue: EosIssue) => eosIaService.causaRaiz(issue),
    onSuccess: (resultado) => {
      setSugerenciaIa(resultado);
    },
    onError: (err: Error) => {
      toast.error(`No se pudo sugerir la causa raíz: ${err.message}`);
    },
  });

  const convertirMutation = useMutation({
    mutationFn: (issue: EosIssue) => eosService.convertirIssueEnAcuerdo(issue),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["eos-issues"] });
      queryClient.invalidateQueries({ queryKey: ["acuerdos"] });
      toast.success("Acuerdo creado y vinculado al Issue");
    },
    onError: (err: Error) => {
      toast.error(`No se pudo crear el acuerdo: ${err.message}`);
    },
  });

  const abrirResolver = (issue: EosIssue) => {
    setIssueResolviendo(issue);
    setCausaRaiz("");
    setResolucion("");
    setErrorResolucion("");
    setSugerenciaIa(null);
  };

  const confirmarResolver = async () => {
    if (!issueResolviendo) return;
    const causa = causaRaiz.trim();
    const res = resolucion.trim();
    if (!causa || !res) {
      setErrorResolucion("Captura la causa raíz y la resolución para cerrar el Issue.");
      return;
    }
    await resolverMutation.mutateAsync({
      id: issueResolviendo.id,
      input: { causa_raiz: causa, resolucion: res },
    });
  };

  const issueActualizandoId = estadoMutation.isPending
    ? estadoMutation.variables?.id
    : resolverMutation.isPending
      ? resolverMutation.variables?.id
      : null;

  return (
    <div className={GESTION_SURFACE}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">Problemas / IDS</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Lista de problemas priorizados con flujo IDS (Identificar, Discutir, Resolver).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
            Actualizar
          </Button>
          {isAdmin && (
            <Button
              type="button"
              size="sm"
              onClick={() => setCrearAbierto(true)}
              className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
            >
              <Plus className="h-3.5 w-3.5" /> Nuevo Issue
            </Button>
          )}
        </div>
      </div>

      <EosTabs />

      {error && (
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          No se pudieron cargar los Issues: {(error as Error).message}
        </div>
      )}

      {isLoading ? (
        <div className={cn(GESTION_CARD, "flex items-center gap-2 p-6 text-xs text-slate-400")}>
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Cargando Issues...
        </div>
      ) : (
        <IssueList
          issues={issues}
          perfiles={perfiles}
          puedeEditar={isAdmin}
          actualizandoId={issueActualizandoId}
          convirtiendoId={convertirMutation.isPending ? convertirMutation.variables?.id : null}
          onEditar={setIssueEditando}
          onCambiarEstado={(issue, estado) =>
            estadoMutation.mutate({ id: issue.id, estado })
          }
          onResolver={abrirResolver}
          onConvertirAcuerdo={(issue) => convertirMutation.mutate(issue)}
        />
      )}

      <IssueDialog
        open={crearAbierto}
        onOpenChange={setCrearAbierto}
        onCreado={() => setCrearAbierto(false)}
      />

      {issueEditando && (
        <IssueEditDialog
          open={Boolean(issueEditando)}
          onOpenChange={(abierto) => {
            if (!abierto) setIssueEditando(null);
          }}
          issue={issueEditando}
          perfiles={perfiles}
          guardando={editarMutation.isPending}
          onSubmit={async (valores) => {
            await editarMutation.mutateAsync({ id: issueEditando.id, input: valores });
          }}
        />
      )}

      <Dialog
        open={Boolean(issueResolviendo)}
        onOpenChange={(abierto) => {
          if (!abierto) setIssueResolviendo(null);
        }}
      >
        <DialogContent className={cn(GESTION_DIALOG_CONTENT, "sm:max-w-2xl")}>
          <DialogHeader className={GESTION_DIALOG_HEADER}>
            <DialogTitle className={GESTION_DIALOG_TITLE}>Resolver Issue</DialogTitle>
            <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
              {issueResolviendo?.titulo}
            </DialogDescription>
          </DialogHeader>
          <div className={cn(GESTION_DIALOG_BODY, "space-y-4")}>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="issue-causa-raiz" className={GESTION_LABEL}>
                  Causa raíz *
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!issueResolviendo || causaRaizIaMutation.isPending}
                  onClick={() => {
                    if (issueResolviendo) causaRaizIaMutation.mutate(issueResolviendo);
                  }}
                  className={cn(GESTION_BUTTON_OUTLINE, "h-7 gap-1.5 px-2.5 text-[11px]")}
                >
                  {causaRaizIaMutation.isPending ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  Sugerir con IA
                </Button>
              </div>
              <Textarea
                id="issue-causa-raiz"
                value={causaRaiz}
                onChange={(e) => {
                  setCausaRaiz(e.target.value);
                  if (e.target.value.trim()) setErrorResolucion("");
                }}
                rows={3}
                placeholder="¿Cuál es la causa raíz del problema?"
                disabled={resolverMutation.isPending}
                className={GESTION_TEXTAREA}
              />
              {sugerenciaIa && (
                <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-xs">
                  <p className="font-medium text-slate-200">Sugerencias de IA</p>
                  {sugerenciaIa.causas_raiz.length === 0 &&
                  sugerenciaIa.siguientes_pasos.length === 0 ? (
                    <p className="text-slate-500">La IA no devolvió sugerencias.</p>
                  ) : (
                    <>
                      {sugerenciaIa.causas_raiz.length > 0 && (
                        <div className="space-y-1">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            Posibles causas raíz
                          </p>
                          <ul className="space-y-1">
                            {sugerenciaIa.causas_raiz.map((causa, indice) => (
                              <li
                                key={`${causa}-${indice}`}
                                className="flex items-start justify-between gap-2"
                              >
                                <span className="text-slate-300">{causa}</span>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setCausaRaiz(causa);
                                    setErrorResolucion("");
                                  }}
                                  className={cn(
                                    GESTION_BUTTON_OUTLINE,
                                    "h-6 shrink-0 px-2 text-[10px]",
                                  )}
                                >
                                  Usar
                                </Button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {sugerenciaIa.siguientes_pasos.length > 0 && (
                        <div className="space-y-1">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            Siguientes pasos
                          </p>
                          <ul className="list-disc space-y-1 pl-4 text-slate-400">
                            {sugerenciaIa.siguientes_pasos.map((paso, indice) => (
                              <li key={`${paso}-${indice}`}>{paso}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="issue-resolucion" className={GESTION_LABEL}>
                Resolución *
              </label>
              <Textarea
                id="issue-resolucion"
                value={resolucion}
                onChange={(e) => {
                  setResolucion(e.target.value);
                  if (e.target.value.trim()) setErrorResolucion("");
                }}
                rows={3}
                placeholder="Describe la resolución acordada"
                disabled={resolverMutation.isPending}
                className={GESTION_TEXTAREA}
              />
            </div>
            {errorResolucion && <p className="text-[11px] text-rose-400">{errorResolucion}</p>}
          </div>
          <DialogFooter className={cn(GESTION_DIALOG_FOOTER, "flex gap-2")}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIssueResolviendo(null)}
              disabled={resolverMutation.isPending}
              className={GESTION_BUTTON_OUTLINE}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void confirmarResolver()}
              disabled={resolverMutation.isPending}
              className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
            >
              {resolverMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Resolver Issue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
