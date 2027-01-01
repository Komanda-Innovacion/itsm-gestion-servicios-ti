import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Lock, Plus, RefreshCw, Save, X } from "lucide-react";
import { AuditService } from "@/services/auditService";
import { useAuth } from "@/contexts/AuthContext";
import { AuditConfig } from "@/types/audit";
import { toast } from "sonner";

type AuditConfigForm = Pick<
  AuditConfig,
  | "retention_days"
  | "is_immutable"
  | "track_reads"
  | "alert_email"
  | "enable_real_time"
  | "sensitive_fields"
>;

function buildForm(config: AuditConfig): AuditConfigForm {
  return {
    retention_days: config.retention_days,
    is_immutable: config.is_immutable,
    track_reads: config.track_reads,
    alert_email: config.alert_email,
    enable_real_time: config.enable_real_time,
    sensitive_fields: config.sensitive_fields ?? [],
  };
}

function mensajeDeError(error: unknown, respaldo: string): string {
  if (error instanceof Error && error.message.trim() !== "") return error.message;
  return respaldo;
}

export default function AuditSettings() {
  const queryClient = useQueryClient();
  const { canManageAudit } = useAuth();
  const soloLectura = !canManageAudit;

  const {
    data: config,
    isLoading,
    isError,
    error: queryError,
    refetch,
  } = useQuery({
    queryKey: ["audit-config"],
    queryFn: () => AuditService.getConfig(),
  });

  const [form, setForm] = useState<AuditConfigForm | null>(null);
  const [newField, setNewField] = useState("");
  const [webhookNuevo, setWebhookNuevo] = useState("");

  useEffect(() => {
    if (config) setForm(buildForm(config));
  }, [config]);

  const updateMutation = useMutation({
    mutationFn: (updates: Partial<AuditConfig>) => AuditService.updateConfig(updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["audit-config"] });
      setWebhookNuevo("");
      toast.success("Configuración de auditoría actualizada");
    },
    onError: (error) =>
      toast.error(mensajeDeError(error, "No se pudo guardar la configuración de auditoría")),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="text-sm text-muted-foreground">Cargando configuración de auditoría...</div>
      </div>
    );
  }

  if (isError || !config || !form) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <AlertTriangle className="h-8 w-8 text-destructive" />
          <div>
            <p className="font-medium text-destructive">
              No se pudo cargar la configuración de auditoría
            </p>
            <p className="type-meta mt-1">
              {mensajeDeError(queryError, "Ocurrió un error inesperado al consultar la configuración.")}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="mr-2 h-4 w-4" /> Reintentar
          </Button>
        </CardContent>
      </Card>
    );
  }

  const camposBase = buildForm(config);
  const cambios: Partial<AuditConfig> = {};

  if (form.retention_days !== camposBase.retention_days) {
    cambios.retention_days = Number(form.retention_days);
  }
  if (form.is_immutable !== camposBase.is_immutable) {
    cambios.is_immutable = form.is_immutable;
  }
  if (form.track_reads !== camposBase.track_reads) {
    cambios.track_reads = form.track_reads;
  }
  if ((form.alert_email ?? "") !== (camposBase.alert_email ?? "")) {
    cambios.alert_email = form.alert_email?.trim() ? form.alert_email.trim() : null;
  }
  if (form.enable_real_time !== camposBase.enable_real_time) {
    cambios.enable_real_time = form.enable_real_time;
  }
  if (
    JSON.stringify(form.sensitive_fields ?? []) !==
    JSON.stringify(camposBase.sensitive_fields ?? [])
  ) {
    cambios.sensitive_fields = form.sensitive_fields ?? [];
  }
  if (webhookNuevo.trim() !== "") {
    cambios.slack_webhook_url = webhookNuevo.trim();
  }

  const hayCambios = Object.keys(cambios).length > 0;

  const handleSave = () => {
    if (soloLectura || !hayCambios) return;
    updateMutation.mutate(cambios);
  };

  const handleCancelar = () => {
    setForm(buildForm(config));
    setWebhookNuevo("");
  };

  const handleQuitarWebhook = () => {
    if (soloLectura) return;
    updateMutation.mutate({ slack_webhook_url: null });
  };

  const addSensitiveField = () => {
    if (soloLectura) return;
    const campo = newField.trim();
    if (!campo) return;
    const actuales = form.sensitive_fields ?? [];
    if (actuales.includes(campo)) {
      toast.warning("El campo ya está en la lista de campos sensibles");
      return;
    }
    setForm({ ...form, sensitive_fields: [...actuales, campo] });
    setNewField("");
  };

  const removeSensitiveField = (campo: string) => {
    if (soloLectura) return;
    setForm({
      ...form,
      sensitive_fields: (form.sensitive_fields ?? []).filter((item) => item !== campo),
    });
  };

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="type-page-title">Configuración de auditoría</h2>
          <p className="type-meta mt-1">
            Retención, alertas de eventos críticos, campos sensibles y opciones de registro.
          </p>
        </div>
        {soloLectura && (
          <Badge variant="secondary" className="gap-1">
            <Lock className="h-3 w-3" /> Solo lectura
          </Badge>
        )}
      </div>

      {soloLectura && (
        <div className="flex items-start gap-2 rounded-lg border border-indigo-500/20 bg-indigo-500/10 p-3 text-sm text-indigo-200">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Tu rol permite consultar la configuración de auditoría, pero solo administradores y
            propietarios pueden modificarla.
          </span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Retención de datos</CardTitle>
          <CardDescription>
            Días que se conservan los registros de auditoría antes de purgarlos automáticamente.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor="audit-retention-days">Días de retención</Label>
            <Input
              id="audit-retention-days"
              type="number"
              value={form.retention_days ?? 365}
              onChange={(e) =>
                setForm({ ...form, retention_days: Number(e.target.value) })
              }
              min={30}
              max={3650}
              disabled={soloLectura}
            />
            <p className="type-meta mt-1">Valor permitido: entre 30 y 3650 días.</p>
          </div>
          <div className="flex items-center justify-between rounded border p-3">
            <div>
              <Label htmlFor="audit-immutable">Registro inmutable</Label>
              <p className="type-meta">
                Impide modificar o borrar eventos una vez registrados.
              </p>
            </div>
            <Switch
              id="audit-immutable"
              checked={form.is_immutable ?? true}
              className="data-[state=checked]:bg-indigo-600"
              onCheckedChange={(valor) => setForm({ ...form, is_immutable: valor })}
              disabled={soloLectura}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Registro de eventos</CardTitle>
          <CardDescription>Opciones de captura y visualización del registro.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between rounded border p-3">
            <div>
              <Label htmlFor="audit-track-reads">Registrar consultas</Label>
              <p className="type-meta">
                Registra eventos de lectura. Genera un volumen alto de registros; está desactivado
                por defecto.
              </p>
            </div>
            <Switch
              id="audit-track-reads"
              checked={form.track_reads ?? false}
              className="data-[state=checked]:bg-indigo-600"
              onCheckedChange={(valor) => setForm({ ...form, track_reads: valor })}
              disabled={soloLectura}
            />
          </div>
          <div className="flex items-center justify-between rounded border p-3">
            <div>
              <Label htmlFor="audit-realtime">Actualización en tiempo real</Label>
              <p className="type-meta">
                Permite que el registro se actualice automáticamente al recibir nuevos eventos.
              </p>
            </div>
            <Switch
              id="audit-realtime"
              checked={form.enable_real_time ?? true}
              className="data-[state=checked]:bg-indigo-600"
              onCheckedChange={(valor) => setForm({ ...form, enable_real_time: valor })}
              disabled={soloLectura}
            />
          </div>
          <p className="type-meta">
            La exportación automática no está disponible. La exportación a CSV se realiza desde el
            botón correspondiente en el registro de auditoría.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Alertas de eventos críticos</CardTitle>
          <CardDescription>
            Notificaciones que se envían cuando se registra un evento con severidad crítica.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="audit-alert-email">Correo de alertas</Label>
            <Input
              id="audit-alert-email"
              type="email"
              placeholder="admin@ejemplo.com"
              value={form.alert_email ?? ""}
              onChange={(e) => setForm({ ...form, alert_email: e.target.value || null })}
              disabled={soloLectura}
            />
          </div>
          <div>
            <Label htmlFor="audit-slack-webhook">Webhook de Slack</Label>
            <Input
              id="audit-slack-webhook"
              type="password"
              autoComplete="off"
              placeholder="Escribe una dirección nueva para configurarla o reemplazarla"
              value={webhookNuevo}
              onChange={(e) => setWebhookNuevo(e.target.value)}
              disabled={soloLectura}
            />
            <p className="type-meta mt-1">
              Por seguridad el webhook guardado nunca se muestra. Escribe uno nuevo solo si deseas
              configurarlo o reemplazarlo.
            </p>
            {!soloLectura && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={handleQuitarWebhook}
                disabled={updateMutation.isPending}
              >
                Quitar webhook de Slack
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Campos sensibles</CardTitle>
          <CardDescription>
            Los valores de estos campos se ocultan automáticamente en los registros de auditoría.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input
              placeholder="Ejemplo: password, token, api_key"
              value={newField}
              onChange={(e) => setNewField(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addSensitiveField();
                }
              }}
              disabled={soloLectura}
              aria-label="Nuevo campo sensible"
            />
            <Button
              type="button"
              onClick={addSensitiveField}
              disabled={soloLectura}
              className="bg-indigo-600 text-white hover:bg-indigo-500"
              aria-label="Agregar campo sensible"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {(form.sensitive_fields ?? []).map((campo) => (
              <Badge key={campo} variant="secondary" className="text-sm">
                {campo}
                {!soloLectura && (
                  <button
                    type="button"
                    onClick={() => removeSensitiveField(campo)}
                    className="ml-2"
                    aria-label={`Quitar campo sensible ${campo}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </Badge>
            ))}
            {(form.sensitive_fields ?? []).length === 0 && (
              <span className="type-meta">No hay campos sensibles configurados.</span>
            )}
          </div>
        </CardContent>
      </Card>

      {!soloLectura && (
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={handleCancelar}
            disabled={!hayCambios || updateMutation.isPending}
          >
            Cancelar
          </Button>
          <Button
            onClick={handleSave}
            disabled={!hayCambios || updateMutation.isPending}
            className="bg-indigo-600 text-white hover:bg-indigo-500"
          >
            <Save className="mr-2 h-4 w-4" />
            {updateMutation.isPending ? "Guardando..." : "Guardar configuración"}
          </Button>
        </div>
      )}
    </div>
  );
}
