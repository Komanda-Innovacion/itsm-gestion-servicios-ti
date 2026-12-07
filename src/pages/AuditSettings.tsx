import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { X, Save, Plus } from "lucide-react";
import { AuditService } from "@/services/auditService";
import { AuditConfig } from "@/types/audit";
import { toast } from "sonner";

export default function AuditSettings() {
  const queryClient = useQueryClient();
  const { data: config, isLoading } = useQuery({
    queryKey: ["audit-config"],
    queryFn: () => AuditService.getConfig(),
  });

  const [form, setForm] = useState<Partial<AuditConfig>>({});
  const [newField, setNewField] = useState("");

  useEffect(() => {
    if (config) {
      setForm({
        retention_days: config.retention_days,
        is_immutable: config.is_immutable,
        track_reads: config.track_reads,
        auto_export_enabled: config.auto_export_enabled,
        auto_export_period: config.auto_export_period,
        alert_email: config.alert_email,
        enable_real_time: config.enable_real_time,
        sensitive_fields: config.sensitive_fields,
        slack_webhook_url: config.slack_webhook_url,
      });
    }
  }, [config]);

  const updateMutation = useMutation({
    mutationFn: (updates: Partial<AuditConfig>) => AuditService.updateConfig(updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["audit-config"] });
      toast.success("Configuración actualizada");
    },
    onError: () => toast.error("Error al guardar"),
  });

  const handleSave = () => {
    updateMutation.mutate(form);
  };

  const addSensitiveField = () => {
    const f = newField.trim();
    if (!f) return;
    const current = form.sensitive_fields ?? [];
    if (current.includes(f)) {
      toast.warning("Campo ya está en la lista");
      return;
    }
    setForm({ ...form, sensitive_fields: [...current, f] });
    setNewField("");
  };

  const removeSensitiveField = (field: string) => {
    setForm({
      ...form,
      sensitive_fields: (form.sensitive_fields ?? []).filter((f) => f !== field),
    });
  };

  if (isLoading) {
    return <div className="container mx-auto p-6">Cargando configuración...</div>;
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Configuración de Auditoría</h1>
        <p className="text-muted-foreground">Ajustes de retención, alertas y campos sensibles</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Retención de datos</CardTitle>
          <CardDescription>
            Días que se conservan los registros antes de purgar o archivar.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>Días de retención</Label>
              <Input
                type="number"
                value={form.retention_days ?? 365}
                onChange={(e) => setForm({ ...form, retention_days: Number(e.target.value) })}
                min={30}
                max={3650}
              />
            </div>
            <div className="flex items-center justify-between border rounded p-3">
              <div>
                <Label>Inmutable</Label>
                <p className="text-xs text-muted-foreground">
                  No se pueden editar/borrar registros
                </p>
              </div>
              <Switch
                checked={form.is_immutable ?? true}
                onCheckedChange={(v) => setForm({ ...form, is_immutable: v })}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tracking</CardTitle>
          <CardDescription>Configuración de qué eventos registrar</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between border rounded p-3">
            <div>
              <Label>Registrar lecturas (READ)</Label>
              <p className="text-xs text-muted-foreground">
                Genera alto volumen. Desactivado por defecto.
              </p>
            </div>
            <Switch
              checked={form.track_reads ?? false}
              onCheckedChange={(v) => setForm({ ...form, track_reads: v })}
            />
          </div>
          <div className="flex items-center justify-between border rounded p-3">
            <div>
              <Label>Tiempo real</Label>
              <p className="text-xs text-muted-foreground">Suscripción Realtime en el dashboard</p>
            </div>
            <Switch
              checked={form.enable_real_time ?? true}
              onCheckedChange={(v) => setForm({ ...form, enable_real_time: v })}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Alertas de eventos críticos</CardTitle>
          <CardDescription>Notificaciones para eventos CRITICAL</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>Email de alerta</Label>
            <Input
              type="email"
              placeholder="admin@grupohorizonte.mx"
              value={form.alert_email ?? ""}
              onChange={(e) => setForm({ ...form, alert_email: e.target.value || null })}
            />
          </div>
          <div>
            <Label>Slack Webhook URL</Label>
            <Input
              type="url"
              placeholder="https://hooks.slack.com/services/..."
              value={form.slack_webhook_url ?? ""}
              onChange={(e) => setForm({ ...form, slack_webhook_url: e.target.value || null })}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Campos sensibles</CardTitle>
          <CardDescription>
            Estos campos se redactarán automáticamente en los registros
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input
              placeholder="Ejemplo: password, token, api_key"
              value={newField}
              onChange={(e) => setNewField(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") addSensitiveField();
              }}
            />
            <Button onClick={addSensitiveField}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {(form.sensitive_fields ?? []).map((f) => (
              <Badge key={f} variant="secondary" className="text-sm">
                {f}
                <button onClick={() => removeSensitiveField(f)} className="ml-2">
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => setForm({})}>
          Cancelar
        </Button>
        <Button onClick={handleSave} disabled={updateMutation.isPending}>
          <Save className="h-4 w-4 mr-2" /> Guardar configuración
        </Button>
      </div>
    </div>
  );
}
