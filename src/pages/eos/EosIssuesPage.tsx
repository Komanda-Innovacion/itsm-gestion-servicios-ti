import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { eosIssueService } from "@/services/eosIssueService";
import { eosIaService } from "@/services/eosIaService";
import { eosService, type ActualizarIssueInput } from "@/services/eosService";
import { listarPerfilesEos } from "@/services/eosCommon";
import type { EosCausaRaizIa, EosIssue, EosIssueEstado } from "@/types/eos";
import type { ResolucionIssueFormValues } from "@/schemas/eosSchema";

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
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="type-page-title">Issues</h1>
          <p className="text-muted-foreground">
            Lista de problemas priorizados con flujo IDS (Identificar, Discutir, Resolver).
          </p>
        </div>
        {isAdmin && (
          <Button type="button" onClick={() => setCrearAbierto(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Nuevo Issue
          </Button>
        )}
      </div>

      {error && (
        <Card className="border-destructive">
          <CardContent className="p-4 text-sm text-destructive">
            No se pudieron cargar los Issues: {(error as Error).message}
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <Card>
          <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando Issues...
          </CardContent>
        </Card>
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
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Resolver Issue</DialogTitle>
            <DialogDescription>{issueResolviendo?.titulo}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="issue-causa-raiz" className="text-sm font-medium">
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
                >
                  {causaRaizIaMutation.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="mr-2 h-4 w-4" />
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
              />
              {sugerenciaIa && (
                <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm">
                  <p className="font-medium">Sugerencias de IA</p>
                  {sugerenciaIa.causas_raiz.length === 0 &&
                  sugerenciaIa.siguientes_pasos.length === 0 ? (
                    <p className="text-muted-foreground">La IA no devolvió sugerencias.</p>
                  ) : (
                    <>
                      {sugerenciaIa.causas_raiz.length > 0 && (
                        <div className="space-y-1">
                          <p className="text-xs font-semibold uppercase text-muted-foreground">
                            Posibles causas raíz
                          </p>
                          <ul className="space-y-1">
                            {sugerenciaIa.causas_raiz.map((causa, indice) => (
                              <li
                                key={`${causa}-${indice}`}
                                className="flex items-start justify-between gap-2"
                              >
                                <span>{causa}</span>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setCausaRaiz(causa);
                                    setErrorResolucion("");
                                  }}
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
                          <p className="text-xs font-semibold uppercase text-muted-foreground">
                            Siguientes pasos
                          </p>
                          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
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
            <div className="space-y-2">
              <label htmlFor="issue-resolucion" className="text-sm font-medium">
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
              />
            </div>
            {errorResolucion && <p className="text-sm text-destructive">{errorResolucion}</p>}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIssueResolviendo(null)}
              disabled={resolverMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => void confirmarResolver()}
              disabled={resolverMutation.isPending}
            >
              {resolverMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Resolver Issue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
