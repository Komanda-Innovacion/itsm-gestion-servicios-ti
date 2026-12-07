import React, { useState } from "react";
import { FileText, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { getInvoiceFileUrl, deleteInvoiceFile } from "@/utils/fileUpload";

interface TempFileInfo {
  id: string;
  file_path: string;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_at: string;
  storage_backend?: "supabase" | "cloudinary" | null;
  external_url?: string | null;
}

interface TempFilesListProps {
  files: TempFileInfo[];
  onFileDeleted: (filePath: string) => void;
}

const TempFilesList: React.FC<TempFilesListProps> = ({ files, onFileDeleted }) => {
  const { toast } = useToast();
  const [deletingFilePath, setDeletingFilePath] = useState<string | null>(null);

  const handleViewFile = (file: TempFileInfo) => {
    const url = getInvoiceFileUrl(file);
    window.open(url, "_blank");
  };

  const handleDeleteFile = async (file: TempFileInfo) => {
    setDeletingFilePath(file.file_path);

    try {
      const deleted = await deleteInvoiceFile(file.id, file.file_path, file);

      if (deleted) {
        toast({
          title: "Archivo eliminado",
          description: "El archivo fue eliminado correctamente",
        });
        onFileDeleted(file.file_path);
      } else {
        throw new Error("No se pudo eliminar el archivo");
      }
    } catch (error) {
      console.error("Error deleting file:", error);
      toast({
        title: "Error",
        description: "No se pudo eliminar el archivo. Intente nuevamente.",
        variant: "destructive",
      });
    } finally {
      setDeletingFilePath(null);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} bytes`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  if (files.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2 mt-2">
      <p className="text-sm font-medium">Archivos adjuntos:</p>
      {files.map((file) => (
        <div
          key={file.id}
          className="flex items-center justify-between p-2 border rounded-md bg-background hover:bg-accent/10"
        >
          <div className="flex items-center gap-2 overflow-hidden">
            <FileText className="h-4 w-4 shrink-0 text-primary" />
            <span className="text-sm font-medium truncate" title={file.file_name}>
              {file.file_name}
            </span>
            <span className="text-xs text-muted-foreground">{formatFileSize(file.file_size)}</span>
          </div>

          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleViewFile(file)}
              title="Ver archivo"
            >
              <FileText className="h-4 w-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleDeleteFile(file)}
              disabled={deletingFilePath === file.file_path}
              title="Eliminar archivo"
            >
              {deletingFilePath === file.file_path ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4 text-destructive" />
              )}
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
};

export default TempFilesList;
