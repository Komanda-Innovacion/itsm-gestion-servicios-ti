import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import FileUploader from "@/components/common/FileUploader";
import TempFilesList from "@/components/common/TempFilesList";
import { FileInfo } from "@/types/purchase";
import { Paperclip, Upload, Info, FileCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface FileUploadSectionProps {
  uploadedFiles: FileInfo[];
  editingPurchaseId?: string | null;
  onFileUploadComplete: (file: any) => void;
  onFileDeleted: (filePath: string) => void;
}

const FileUploadSection: React.FC<FileUploadSectionProps> = ({
  uploadedFiles,
  editingPurchaseId,
  onFileUploadComplete,
  onFileDeleted,
}) => {
  return (
    <Card className="border-0 shadow-lg bg-gradient-to-br from-card via-card to-amber-500/5 overflow-hidden">
      <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 rounded-full -translate-y-16 translate-x-16" />
      <CardHeader className="pb-6 relative">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/20">
            <Paperclip className="h-6 w-6 text-white" />
          </div>
          <div>
            <CardTitle className="text-xl font-bold">Documentos Adjuntos</CardTitle>
            <CardDescription className="text-muted-foreground">
              Adjunta la factura u otros documentos relacionados
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 relative">
        {editingPurchaseId ? (
          <div className="space-y-5">
            <div className="rounded-xl border-2 border-dashed border-border/60 bg-muted/20 p-6 transition-colors hover:border-primary/50 hover:bg-muted/30">
              <FileUploader
                purchaseId={editingPurchaseId}
                onUploadComplete={onFileUploadComplete}
              />
            </div>
            {uploadedFiles.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                  <FileCheck className="h-4 w-4 text-emerald-500" />
                  Archivos subidos ({uploadedFiles.length})
                </div>
                <TempFilesList files={uploadedFiles} onFileDeleted={onFileDeleted} />
              </div>
            )}
          </div>
        ) : (
          <Alert className="border-amber-500/30 bg-gradient-to-r from-amber-500/10 to-amber-500/5">
            <Info className="h-5 w-5 text-amber-500" />
            <AlertDescription className="ml-2">
              <p className="font-semibold text-foreground">Los documentos se adjuntarán después</p>
              <p className="text-muted-foreground mt-1 text-sm">
                Una vez guardada la compra, podrás subir la factura y otros archivos relacionados
                desde la vista de edición.
              </p>
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
};

export default FileUploadSection;
