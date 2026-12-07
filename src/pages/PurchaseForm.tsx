import React from "react";
import { Button } from "@/components/ui/button";
import { usePurchaseForm } from "@/hooks/usePurchaseForm";
import PurchaseInfoSection from "@/components/purchases/PurchaseInfoSection";
import AssetInfoSection from "@/components/purchases/AssetInfoSection";
import FileUploadSection from "@/components/purchases/FileUploadSection";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Save,
  Loader2,
  ShoppingCart,
  Package,
  FileText,
  CheckCircle2,
  Receipt,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const PurchaseForm: React.FC = () => {
  const navigate = useNavigate();
  const {
    formData,
    setFormData,
    assetData,
    setAssetData,
    date,
    setDate,
    isSubmitting,
    uploadedFiles,
    isEditing,
    editingPurchaseId,
    isLoadingPurchase,
    editingPurchase,
    handleSubmit,
    handleFileUploadComplete,
    handleFileDeleted,
  } = usePurchaseForm();

  if (isEditing && isLoadingPurchase) {
    return (
      <div className="container mx-auto py-8 px-4 max-w-5xl">
        <div className="space-y-6">
          <Skeleton className="h-12 w-64" />
          <Skeleton className="h-[300px] w-full rounded-xl" />
          <Skeleton className="h-[400px] w-full rounded-xl" />
        </div>
      </div>
    );
  }

  const steps = [
    {
      number: 1,
      label: "Datos de compra",
      icon: ShoppingCart,
      completed: !!formData.invoice && !!formData.supplier_id,
    },
    {
      number: 2,
      label: "Info del activo",
      icon: Package,
      completed: !!assetData.description || !!assetData.brand,
    },
    { number: 3, label: "Documentos", icon: FileText, completed: uploadedFiles.length > 0 },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/10">
      <div className="container mx-auto py-8 px-4 max-w-5xl">
        {/* Header mejorado */}
        <div className="mb-8 animate-fade-in">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate("/consulta-compras")}
            className="mb-4 -ml-2 text-muted-foreground hover:text-foreground gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a compras
          </Button>

          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/10 flex items-center justify-center shadow-lg">
                <ShoppingCart className="h-7 w-7 text-primary" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text">
                  {isEditing ? "Editar Compra" : "Nueva Compra"}
                </h1>
                <p className="text-sm text-muted-foreground mt-1">
                  {isEditing
                    ? "Modifica los datos de la compra existente"
                    : "Registra una nueva compra y su activo asociado"}
                </p>
              </div>
            </div>
            {isEditing && formData.invoice && (
              <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center">
                <Badge
                  variant="secondary"
                  className="self-start font-semibold px-3 py-1.5 bg-primary/10 text-primary border-0"
                >
                  Factura: {formData.invoice}
                </Badge>
                {(editingPurchase as any)?.facturas?.length > 0 ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2 border-green-500/50 text-green-600 hover:text-green-700 hover:bg-green-500/10"
                    onClick={() => navigate(`/facturas/${(editingPurchase as any).facturas[0].id}`)}
                  >
                    <Receipt className="h-4 w-4" />
                    Ver Factura
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2 border-green-500/50 text-green-600 hover:text-green-700 hover:bg-green-500/10"
                    onClick={() =>
                      navigate(
                        `/facturas/new?purchaseId=${editingPurchaseId}&invoice=${encodeURIComponent(formData.invoice)}`,
                      )
                    }
                  >
                    <Receipt className="h-4 w-4" />
                    Crear Factura
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Indicador de progreso visual mejorado */}
        <div className="mb-8 hidden sm:block animate-fade-in" style={{ animationDelay: "100ms" }}>
          <div className="flex items-center justify-between bg-muted/30 rounded-2xl p-4">
            {steps.map((step, index) => (
              <React.Fragment key={step.number}>
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      "h-10 w-10 rounded-xl flex items-center justify-center text-sm font-bold transition-[background-color,box-shadow,color]",
                      step.completed
                        ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/20"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {step.completed ? <CheckCircle2 className="h-5 w-5" /> : step.number}
                  </div>
                  <div className="flex flex-col">
                    <span
                      className={cn(
                        "text-sm font-semibold",
                        step.completed ? "text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {step.label}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {step.completed ? "Completado" : "Pendiente"}
                    </span>
                  </div>
                </div>
                {index < steps.length - 1 && (
                  <div
                    className={cn(
                      "flex-1 h-1 mx-4 rounded-full transition-[background-color]",
                      step.completed ? "bg-emerald-500/50" : "bg-border",
                    )}
                  />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Formularios */}
        <div className="space-y-6">
          <div className="animate-fade-in" style={{ animationDelay: "150ms" }}>
            <PurchaseInfoSection
              formData={formData}
              setFormData={setFormData}
              date={date}
              setDate={setDate}
            />
          </div>

          <div className="animate-fade-in" style={{ animationDelay: "200ms" }}>
            <AssetInfoSection assetData={assetData} setAssetData={setAssetData} />
          </div>

          <div className="animate-fade-in" style={{ animationDelay: "250ms" }}>
            <FileUploadSection
              uploadedFiles={uploadedFiles}
              editingPurchaseId={editingPurchaseId}
              onFileUploadComplete={handleFileUploadComplete}
              onFileDeleted={handleFileDeleted}
            />
          </div>
        </div>

        {/* Footer con botones de acción mejorado */}
        <div
          className="mt-8 flex flex-col sm:flex-row gap-3 sm:justify-end sticky bottom-4 bg-background/95 backdrop-blur-md p-4 -mx-4 sm:mx-0 sm:p-4 rounded-2xl border border-border/50 shadow-lg animate-fade-in"
          style={{ animationDelay: "300ms" }}
        >
          <Button
            variant="outline"
            onClick={() => navigate("/consulta-compras")}
            className="sm:order-1 h-11"
          >
            Cancelar
          </Button>
          <Button
            disabled={isSubmitting}
            onClick={handleSubmit}
            className="sm:order-2 gap-2 h-11 px-6 shadow-md"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                {isEditing ? "Actualizar Compra" : "Guardar Compra"}
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default PurchaseForm;
