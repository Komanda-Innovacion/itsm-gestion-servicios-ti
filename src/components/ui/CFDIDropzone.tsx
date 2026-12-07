import React, { useCallback, useState } from "react";
import { Upload, FileText, X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { parseCFDIXML, extractFromPDF, CFDIInvoiceData } from "@/utils/cfdiParser";

interface CFDIDropzoneProps {
  onDataExtracted: (data: Partial<CFDIInvoiceData>) => void;
  onFileSelected?: (file: File) => void;
}

export const CFDIDropzone: React.FC<CFDIDropzoneProps> = ({ onDataExtracted, onFileSelected }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const processFile = useCallback(
    async (file: File) => {
      setError(null);
      setFileName(file.name);
      setIsProcessing(true);

      try {
        const fileType = file.name.toLowerCase();

        if (fileType.endsWith(".xml")) {
          const text = await file.text();
          const result = parseCFDIXML(text);

          if (result.success && result.data) {
            onDataExtracted(result.data);
            setError(null);
          } else {
            setError(result.error || "Error al parsear XML");
          }
        } else if (fileType.endsWith(".pdf")) {
          const arrayBuffer = await file.arrayBuffer();
          const result = await extractFromPDF(arrayBuffer);

          if (result.success && result.data) {
            onDataExtracted(result.data);
            setError(null);
          } else {
            setError(result.error || "Error al extraer datos del PDF");
          }
        } else {
          setError("Tipo de archivo no soportado. Use XML o PDF.");
        }
      } catch (err) {
        setError(
          "Error al procesar archivo: " +
            (err instanceof Error ? err.message : "Error desconocido"),
        );
      } finally {
        setIsProcessing(false);
      }
    },
    [onDataExtracted],
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);

      const files = e.dataTransfer.files;
      if (files.length > 0) {
        processFile(files[0]);
      }
    },
    [processFile],
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (files && files.length > 0) {
        processFile(files[0]);
      }
    },
    [processFile],
  );

  const clearFile = useCallback(() => {
    setFileName(null);
    setError(null);
  }, []);

  return (
    <Card
      className={`border-2 border-dashed transition-colors ${
        isDragging ? "border-primary bg-primary/5" : "border-muted"
      }`}
    >
      <CardContent className="py-6">
        {isProcessing ? (
          <div className="flex flex-col items-center justify-center py-8">
            <Loader2 className="h-10 w-10 animate-spin text-primary mb-4" />
            <p className="text-sm text-muted-foreground">Procesando archivo CFDI...</p>
          </div>
        ) : fileName ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-primary/10 p-2 rounded-lg">
                <FileText className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="font-medium text-sm">{fileName}</p>
                <p className="text-xs text-muted-foreground">Archivo cargado</p>
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={clearFile}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div
            className="flex flex-col items-center justify-center py-8 cursor-pointer"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => document.getElementById("cfdi-file-input")?.click()}
          >
            <div className="bg-primary/10 p-4 rounded-full mb-4">
              <Upload className="h-8 w-8 text-primary" />
            </div>
            <p className="font-medium mb-1">Arrastra tu archivo CFDI aquí</p>
            <p className="text-sm text-muted-foreground mb-4">o haz clic para seleccionar</p>
            <div className="flex gap-2">
              <span className="text-xs bg-muted px-2 py-1 rounded">XML</span>
              <span className="text-xs bg-muted px-2 py-1 rounded">PDF</span>
            </div>
            <input
              id="cfdi-file-input"
              type="file"
              accept=".xml,.pdf"
              className="hidden"
              onChange={handleFileInput}
            />
          </div>
        )}

        {error && (
          <div className="mt-4 p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
            <p className="text-sm text-destructive">{error}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default CFDIDropzone;
