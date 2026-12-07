import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, ArrowRightLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AssetSearchCombobox, TransferableAsset } from "@/components/transfers/AssetSearchCombobox";
import { EvidenceUploader } from "@/components/transfers/EvidenceUploader";
import { transferService } from "@/services/transferService";
import { fetchBusinessUnits } from "@/services/businessUnitService";
import { supabase } from "@/integrations/supabase/client";
import {
  TRANSFER_TYPE_LABELS,
  TransferType,
  UrgencyLevel,
  URGENCY_LABELS,
} from "@/types/transfers";
import { cn } from "@/lib/utils";

interface Custodian {
  id: string;
  full_name: string | null;
  username: string;
}

export default function NewTransfer() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [assets, setAssets] = useState<TransferableAsset[]>([]);
  const [toBusinessUnitId, setToBusinessUnitId] = useState("");
  const [toLocation, setToLocation] = useState("");
  const [toCustodianId, setToCustodianId] = useState("");
  const [transferType, setTransferType] = useState<TransferType>("REUBICACION_PLANEADA");
  const [urgencyLevel, setUrgencyLevel] = useState<UrgencyLevel>("NORMAL");
  const [reason, setReason] = useState("");
  const [expectedReturnDate, setExpectedReturnDate] = useState("");
  const [additionalNotes, setAdditionalNotes] = useState("");
  const [evidence, setEvidence] = useState<File[]>([]);
  const [attempted, setAttempted] = useState(false);

  const { data: businessUnits = [] } = useQuery({
    queryKey: ["businessUnits"],
    queryFn: fetchBusinessUnits,
  });

  const { data: custodians = [] } = useQuery({
    queryKey: ["custodians"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, username")
        .order("full_name");
      if (error) return [];
      return (data ?? []) as Custodian[];
    },
  });

  const preselectedAssetId = searchParams.get("asset");

  useEffect(() => {
    if (!preselectedAssetId) return;
    const already = assets.some((a) => a.id === preselectedAssetId);
    if (already) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("assets")
        .select(`
          id, serial_number, brand, model, description, business_unit_id, status, is_transferable,
          business_units(name), locations(name)
        `)
        .eq("id", preselectedAssetId)
        .maybeSingle();
      if (cancelled || error || !data) return;
      setAssets((prev) =>
        prev.some((a) => a.id === data.id) ? prev : [...prev, data as TransferableAsset],
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [preselectedAssetId]);

  const errors = useMemo(() => {
    const errs: Record<string, string> = {};
    if (assets.length === 0) errs.assets = "Selecciona al menos un activo transferible.";
    if (!toBusinessUnitId) errs.toBusinessUnitId = "Selecciona la unidad de destino.";
    if (toLocation.trim().length < 2) errs.toLocation = "Indica la ubicación de destino.";
    if (reason.trim().length < 50)
      errs.reason = "La justificación debe tener al menos 50 caracteres.";
    return errs;
  }, [assets, toBusinessUnitId, toLocation, reason]);

  const createMutation = useMutation({
    mutationFn: async () => {
      const evidenceFiles: Awaited<ReturnType<typeof transferService.uploadEvidence>>[] = [];
      for (const file of evidence) {
        const meta = await transferService.uploadEvidence(assets[0].id, file);
        evidenceFiles.push(meta);
      }
      const created: string[] = [];
      for (const asset of assets) {
        const transfer = await transferService.createTransfer({
          asset_id: asset.id,
          to_business_unit_id: toBusinessUnitId,
          to_location: toLocation.trim(),
          to_custodian_id: toCustodianId || null,
          transfer_type: transferType,
          reason: reason.trim(),
          urgency_level: urgencyLevel,
          expected_return_date: expectedReturnDate || null,
          additional_notes: additionalNotes.trim() || null,
          evidence_files: evidenceFiles,
        });
        created.push(transfer.transfer_number);
      }
      return created;
    },
    onSuccess: (folios) => {
      toast.success(
        folios.length === 1
          ? `Transferencia ${folios[0]} creada correctamente.`
          : `${folios.length} transferencias creadas: ${folios.join(", ")}.`,
      );
      navigate("/inventory/transfers");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Error al crear la transferencia.");
    },
  });

  const canSubmit = Object.keys(errors).length === 0 && !createMutation.isPending;

  const handleSubmit = () => {
    setAttempted(true);
    if (Object.keys(errors).length > 0) {
      toast.error("Revisa los campos marcados.");
      return;
    }
    createMutation.mutate();
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/inventory/transfers">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <ArrowRightLeft className="h-7 w-7 text-primary" />
            Nueva Transferencia
          </h1>
          <p className="text-muted-foreground">
            Solicita el movimiento de uno o más activos entre unidades
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Activos a transferir</CardTitle>
          <CardDescription>
            Selecciona equipos con estatus "Activo" y marcados como transferibles. Puedes elegir
            varios.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <AssetSearchCombobox selected={assets} onSelectedChange={setAssets} />
          {attempted && errors.assets && <p className="text-sm text-red-600">{errors.assets}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Destino</CardTitle>
          <CardDescription>
            Unidad de negocio, ubicación y custodio que recibirá los activos.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <Label>Unidad de destino</Label>
            <Select value={toBusinessUnitId} onValueChange={setToBusinessUnitId}>
              <SelectTrigger
                className={cn(attempted && errors.toBusinessUnitId && "border-red-500")}
              >
                <SelectValue placeholder="Seleccionar unidad" />
              </SelectTrigger>
              <SelectContent>
                {businessUnits.map((unit) => (
                  <SelectItem key={unit.id} value={unit.id}>
                    {unit.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {attempted && errors.toBusinessUnitId && (
              <p className="text-sm text-red-600">{errors.toBusinessUnitId}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label>Ubicación de destino</Label>
            <Input
              value={toLocation}
              onChange={(e) => setToLocation(e.target.value)}
              placeholder="Ej. Oficina Central, Piso 3"
              className={cn(attempted && errors.toLocation && "border-red-500")}
            />
            {attempted && errors.toLocation && (
              <p className="text-sm text-red-600">{errors.toLocation}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label>Custodio receptor</Label>
            <Select value={toCustodianId} onValueChange={setToCustodianId}>
              <SelectTrigger>
                <SelectValue placeholder="Opcional" />
              </SelectTrigger>
              <SelectContent>
                {custodians.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.full_name || c.username}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Detalles de la solicitud</CardTitle>
          <CardDescription>Tipo, urgencia y justificación del movimiento.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Tipo de transferencia</Label>
            <Select value={transferType} onValueChange={(v) => setTransferType(v as TransferType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(TRANSFER_TYPE_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value as TransferType}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Urgencia</Label>
            <Select value={urgencyLevel} onValueChange={(v) => setUrgencyLevel(v as UrgencyLevel)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(URGENCY_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value as UrgencyLevel}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>
              Justificación <span className="text-muted-foreground">(mínimo 50 caracteres)</span>
            </Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Describe el motivo de la transferencia, la operación que sustenta y el impacto esperado..."
              className={cn("min-h-[110px]", attempted && errors.reason && "border-red-500")}
            />
            {attempted && errors.reason && <p className="text-sm text-red-600">{errors.reason}</p>}
          </div>
          <div className="space-y-2">
            <Label>Fecha de retorno esperada (opcional)</Label>
            <Input
              type="date"
              value={expectedReturnDate}
              onChange={(e) => setExpectedReturnDate(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Notas adicionales (opcional)</Label>
            <Input
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
              placeholder="Comentarios internos del área de TI"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Evidencia adjunta</CardTitle>
          <CardDescription>Fotos del equipo o documentos de soporte.</CardDescription>
        </CardHeader>
        <CardContent>
          <EvidenceUploader files={evidence} onFilesChange={setEvidence} />
        </CardContent>
      </Card>

      <div className="flex justify-end gap-3">
        <Button
          variant="outline"
          onClick={() => navigate("/inventory/transfers")}
          disabled={createMutation.isPending}
        >
          Cancelar
        </Button>
        <Button onClick={handleSubmit} disabled={!canSubmit}>
          {createMutation.isPending ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Creando...
            </>
          ) : (
            <>
              <ArrowRightLeft className="mr-2 h-4 w-4" />
              {assets.length > 1
                ? `Solicitar ${assets.length} transferencias`
                : "Solicitar transferencia"}
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
