import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Upload, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { uploadFile, saveInvoiceFileMetadata, UploadedFile } from "@/utils/fileUpload";

interface FileUploaderProps {
  purchaseId?: string;
  onUploadComplete: (file: any) => void;
  onUploadStart?: () => void;
  icon?: React.ReactNode;
  className?: string;
  buttonText?: string;
  accept?: string;
}

const FileUploader: React.FC<FileUploaderProps> = ({
  purchaseId,
  onUploadComplete,
  onUploadStart,
  icon = <Upload className="mr-2 h-4 w-4" />,
  className = "",
  buttonText = "Seleccionar archivo",
  accept = "application/pdf,image/*,.xlsx,.xls",
}) => {
  const { toast } = useToast();
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleButtonClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    console.log("=== FILE UPLOAD PROCESS START ===");
    console.log("File selected:", file.name, file.type, file.size);
    console.log("Purchase ID:", purchaseId);

    if (!purchaseId) {
      console.error("No purchase ID provided");
      toast({
        title: "Error",
        description: "ID de compra requerido para subir archivos",
        variant: "destructive",
      });
      return;
    }

    setIsUploading(true);

    if (onUploadStart) {
      onUploadStart();
    }

    try {
      console.log("Starting file upload process for purchase:", purchaseId);

      // Upload file to storage
      const uploadedFile = await uploadFile("invoices", file, `purchase_${purchaseId}`);

      if (!uploadedFile) {
        throw new Error("Error al subir el archivo al almacenamiento");
      }

      console.log("File uploaded to storage successfully:", uploadedFile);

      // Save metadata in database
      const fileData = await saveInvoiceFileMetadata(purchaseId, uploadedFile);

      console.log("File metadata saved successfully:", fileData);

      toast({
        title: "Éxito",
        description: "Archivo subido y registrado correctamente",
      });

      // Reset the file input
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      onUploadComplete(fileData);
    } catch (error: any) {
      console.error("=== FILE UPLOAD ERROR ===");
      console.error("Error details:", error);

      let errorMessage = "No se pudo subir el archivo. Intente nuevamente.";

      if (error.message) {
        errorMessage = error.message;
      }

      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className={className}>
      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        onChange={handleFileChange}
        className="hidden"
      />
      <Button
        type="button"
        variant="outline"
        onClick={handleButtonClick}
        disabled={isUploading}
        className="w-full"
      >
        {isUploading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Subiendo...
          </>
        ) : (
          <>
            {icon}
            {buttonText}
          </>
        )}
      </Button>
    </div>
  );
};

export default FileUploader;
