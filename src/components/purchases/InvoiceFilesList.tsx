import React, { useState } from "react";
import { FileText, Trash2, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { getInvoiceFileUrl, deleteInvoiceFile } from "@/utils/fileUpload";

interface FileInfo {
  id: string;
  file_path: string;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_at: string;
  storage_backend?: "supabase" | "cloudinary" | null;
  external_url?: string | null;
}

interface InvoiceFilesListProps {
  files: FileInfo[];
  onFileDeleted: (fileId: string) => void;
}

const InvoiceFilesList: React.FC<InvoiceFilesListProps> = ({ files, onFileDeleted }) => {
  const { toast } = useToast();
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);

  const handleViewFile = (file: FileInfo) => {
    const url = getInvoiceFileUrl(file);
    window.open(url, "_blank");
  };

  const handleDeleteFile = async (file: FileInfo) => {
    setDeletingFileId(file.id);

    try {
      const deleted = await deleteInvoiceFile(file.id, file.file_path, file);

      if (deleted) {
        toast({
          title: "Archivo eliminado",
          description: "El archivo fue eliminado correctamente",
        });
        onFileDeleted(file.id);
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
      setDeletingFileId(null);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} bytes`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  if (files.length === 0) {
    return <p className="text-sm text-muted-foreground italic">No hay archivos adjuntos</p>;
  }

  return (
    <div className="space-y-2">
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
              <ExternalLink className="h-4 w-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleDeleteFile(file)}
              disabled={deletingFileId === file.id}
              title="Eliminar archivo"
            >
              {deletingFileId === file.id ? (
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

export default InvoiceFilesList;
