import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  FileText,
  Upload,
  Search,
  Trash2,
  RefreshCw,
  Plus,
  Eye,
  Tag,
  FolderOpen,
  Download,
  Loader2,
  MoreHorizontal,
  BookOpen,
  Database,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { knowledgeService } from "@/services/ai/knowledgeService";
import { documentService } from "@/services/ai/documentService";
import { indexerService } from "@/services/ai/indexerService";
import type { KnowledgeDocument } from "@/types/ai-assistant";

export default function KnowledgeManagement() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [tipoFilter, setTipoFilter] = useState<string>("");

  const { data: documents, isLoading } = useQuery({
    queryKey: ["knowledge-documents", search, tipoFilter],
    queryFn: () =>
      knowledgeService.fetchDocuments({
        search: search || undefined,
        tipo: (tipoFilter as any) || undefined,
      }),
  });

  const { data: categories } = useQuery({
    queryKey: ["knowledge-categories"],
    queryFn: () => knowledgeService.fetchCategories(),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => documentService.deleteDocument(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["knowledge-documents"] });
      toast.success("Documento eliminado");
    },
    onError: () => toast.error("Error al eliminar el documento"),
  });

  const reindexMutation = useMutation({
    mutationFn: (id: string) => knowledgeService.reindexDocument(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["knowledge-documents"] });
      toast.success("Documento reindexado");
    },
    onError: () => toast.error("Error al reindexar"),
  });

  const reindexAllMutation = useMutation({
    mutationFn: () => knowledgeService.reindexAll(),
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["knowledge-documents"] });
      toast.success(`${count} documentos reindexados`);
    },
    onError: () => toast.error("Error al reindexar"),
  });

  const importAllMutation = useMutation({
    mutationFn: () => indexerService.importAllExisting(),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["knowledge-documents"] });
      toast.success(
        `Importados: ${result.articles_imported} artículos, ${result.news_imported} noticias, ` +
          `${result.newsletters_imported} newsletters — ${result.chunks_created} fragmentos creados`,
      );
      if (result.errors.length > 0) {
        toast.error(`${result.errors.length} errores durante la importación`);
        console.error("Import errors:", result.errors);
      }
    },
    onError: () => toast.error("Error al importar desde HelpDesk"),
  });

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadDesc, setUploadDesc] = useState("");
  const [uploadTipo, setUploadTipo] = useState("documento");
  const [uploadTags, setUploadTags] = useState("");
  const [progressMsg, setProgressMsg] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadMutation = useMutation({
    mutationFn: () => {
      if (!uploadFile || !uploadTitle) throw new Error("Archivo y título requeridos");
      setProgressMsg("");
      return documentService.uploadAndIndex(
        uploadFile,
        {
          titulo: uploadTitle,
          descripcion: uploadDesc,
          tipo: uploadTipo,
          etiquetas: uploadTags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        },
        (msg) => setProgressMsg(msg),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["knowledge-documents"] });
      toast.success("Documento subido e indexado");
      setUploadOpen(false);
      setProgressMsg("");
      setUploadFile(null);
      setUploadTitle("");
      setUploadDesc("");
      setUploadTipo("documento");
      setUploadTags("");
    },
    onError: (e) => toast.error(`Error: ${e instanceof Error ? e.message : "Error al subir"}`),
  });

  const getTipoColor = (tipo: string) => {
    const colors: Record<string, string> = {
      articulo: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
      ticket: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
      documento: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
      noticia: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",
      configuracion: "bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-400",
    };
    return colors[tipo] || "bg-gray-100 text-gray-700";
  };

  const getTipoLabel = (tipo: string) => {
    const labels: Record<string, string> = {
      articulo: "Artículo",
      ticket: "Ticket",
      documento: "Documento",
      noticia: "Noticia",
      configuracion: "Configuración",
    };
    return labels[tipo] || tipo;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-primary" />
            Administrar Conocimiento
          </h1>
          <p className="text-sm text-muted-foreground">
            Gestiona documentos, reindexa y administra la base de conocimiento
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => importAllMutation.mutate()}
            disabled={importAllMutation.isPending}
            title="Importa artículos, noticias y newsletters existentes al RAG"
          >
            {importAllMutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Database className="mr-2 h-4 w-4" />
            )}
            Importar desde HelpDesk
          </Button>
          <Button
            variant="outline"
            onClick={() => reindexAllMutation.mutate()}
            disabled={reindexAllMutation.isPending}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${reindexAllMutation.isPending ? "animate-spin" : ""}`}
            />
            Reindexar Todo
          </Button>
          <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
            <DialogTrigger asChild>
              <Button>
                <Upload className="mr-2 h-4 w-4" />
                Subir Documento
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Subir Documento</DialogTitle>
                <DialogDescription>
                  Sube un archivo para extraer su texto e indexarlo en la base de conocimiento.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label>Archivo</Label>
                  <Input
                    type="file"
                    ref={fileInputRef}
                    accept=".txt,.md,.pdf,.doc,.docx,.csv,.json,.xml"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  />
                  {uploadFile && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {uploadFile.name} ({(uploadFile.size / 1024).toFixed(1)} KB)
                    </p>
                  )}
                </div>
                <div>
                  <Label>Título *</Label>
                  <Input
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    placeholder="Nombre del documento"
                  />
                </div>
                <div>
                  <Label>Descripción</Label>
                  <Input
                    value={uploadDesc}
                    onChange={(e) => setUploadDesc(e.target.value)}
                    placeholder="Breve descripción"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Tipo</Label>
                    <select
                      value={uploadTipo}
                      onChange={(e) => setUploadTipo(e.target.value)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="documento">Documento</option>
                      <option value="articulo">Artículo</option>
                      <option value="configuracion">Configuración</option>
                    </select>
                  </div>
                  <div>
                    <Label>Etiquetas</Label>
                    <Input
                      value={uploadTags}
                      onChange={(e) => setUploadTags(e.target.value)}
                      placeholder="tag1, tag2"
                    />
                  </div>
                </div>
                {progressMsg && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted rounded-md px-3 py-2">
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                    <span className="truncate">{progressMsg}</span>
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    variant="outline"
                    onClick={() => setUploadOpen(false)}
                    disabled={uploadMutation.isPending}
                  >
                    Cancelar
                  </Button>
                  <Button
                    onClick={() => uploadMutation.mutate()}
                    disabled={!uploadFile || !uploadTitle || uploadMutation.isPending}
                  >
                    {uploadMutation.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="mr-2 h-4 w-4" />
                    )}
                    Subir e Indexar
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="flex gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar documentos..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <select
          value={tipoFilter}
          onChange={(e) => setTipoFilter(e.target.value)}
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">Todos los tipos</option>
          <option value="articulo">Artículos</option>
          <option value="ticket">Tickets</option>
          <option value="documento">Documentos</option>
          <option value="noticia">Noticias</option>
          <option value="configuracion">Configuraciones</option>
        </select>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse bg-muted rounded-lg" />
          ))}
        </div>
      ) : documents?.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center py-12">
            <FileText className="h-12 w-12 text-muted-foreground/50 mb-4" />
            <p className="text-lg font-medium">No hay documentos</p>
            <p className="text-sm text-muted-foreground">
              Sube documentos o convierte tickets en conocimiento
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {documents?.map((doc) => (
            <Card key={doc.id} className="hover:bg-muted/30 transition-colors">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center gap-2">
                      <Badge className={getTipoColor(doc.tipo)} variant="secondary">
                        {getTipoLabel(doc.tipo)}
                      </Badge>
                      {doc.estado === "inactivo" && (
                        <Badge variant="outline" className="text-red-500">
                          Inactivo
                        </Badge>
                      )}
                    </div>
                    <h3 className="font-medium truncate">{doc.titulo}</h3>
                    {doc.descripcion && (
                      <p className="text-sm text-muted-foreground line-clamp-2">
                        {doc.descripcion}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      {doc.knowledge_categories && (
                        <span className="flex items-center gap-1">
                          <FolderOpen className="h-3.5 w-3.5" />
                          {doc.knowledge_categories.nombre}
                        </span>
                      )}
                      {doc.etiquetas && doc.etiquetas.length > 0 && (
                        <span className="flex items-center gap-1">
                          <Tag className="h-3.5 w-3.5" />
                          {doc.etiquetas.slice(0, 3).join(", ")}
                        </span>
                      )}
                      {doc.archivo_nombre && (
                        <span className="flex items-center gap-1">
                          <FileText className="h-3.5 w-3.5" />
                          {doc.archivo_nombre}
                        </span>
                      )}
                      {doc.profiles?.full_name && <span>por {doc.profiles.full_name}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="Ver fragmentos">
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => reindexMutation.mutate(doc.id)}
                      disabled={reindexMutation.isPending}
                      title="Reindexar"
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${reindexMutation.isPending ? "animate-spin" : ""}`}
                      />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-red-500 hover:text-red-600"
                      onClick={() => deleteMutation.mutate(doc.id)}
                      title="Eliminar"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
