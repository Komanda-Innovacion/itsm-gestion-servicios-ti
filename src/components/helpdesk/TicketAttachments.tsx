import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ticketAttachmentService } from "@/services/ticketAttachmentService";
import { toast } from "sonner";
import { Paperclip, Download, Upload } from "lucide-react";
import { formatBytes } from "@/utils/formatters";
import type { TicketAttachment } from "@/types/helpdesk";

interface TicketAttachmentsProps {
  ticketId: string;
}

export function TicketAttachments({ ticketId }: TicketAttachmentsProps) {
  const [uploading, setUploading] = useState(false);

  const { data: attachments, refetch } = useQuery({
    queryKey: ["ticket-attachments", ticketId],
    queryFn: () => ticketAttachmentService.fetchTicketAttachments(ticketId),
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        await ticketAttachmentService.addAttachment(ticketId, file);
      }
      toast.success("Archivos subidos exitosamente");
      refetch();
    } catch (error) {
      toast.error("Error al subir archivos");
    } finally {
      setUploading(false);
    }
  };

  const downloadFile = async (attachment: TicketAttachment) => {
    try {
      await ticketAttachmentService.downloadAttachment(attachment);
    } catch (error) {
      console.error("Error downloading file:", error);
      toast.error("Error al descargar archivo");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Paperclip className="h-5 w-5" />
            Archivos Adjuntos
          </div>
          <Button size="sm" variant="outline" asChild disabled={uploading}>
            <label className="cursor-pointer">
              <Upload className="h-4 w-4 mr-2" />
              {uploading ? "Subiendo..." : "Subir"}
              <input
                type="file"
                multiple
                className="hidden"
                onChange={handleFileUpload}
                disabled={uploading}
              />
            </label>
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {attachments && attachments.length > 0 ? (
          <div className="space-y-2">
            {attachments.map((attachment) => (
              <div
                key={attachment.id}
                className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">{attachment.file_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatBytes(attachment.file_size)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => downloadFile(attachment)}
                  title="Descargar"
                >
                  <Download className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground text-center py-4">No hay archivos adjuntos</p>
        )}
      </CardContent>
    </Card>
  );
}
