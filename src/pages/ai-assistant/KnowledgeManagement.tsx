import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  FileText,
  Upload,
  Search,
  Trash2,
  RefreshCw,
  Eye,
  Tag,
  FolderOpen,
  Loader2,
  BookOpen,
  Database,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { knowledgeService } from "@/services/ai/knowledgeService";
import { documentService } from "@/services/ai/documentService";
import { indexerService } from "@/services/ai/indexerService";
import { cn } from "@/lib/utils";
import {
  TICKET_BUTTON_OUTLINE,
  TICKET_BUTTON_PRIMARY,
  TICKET_INPUT,
  TICKET_SELECT_TRIGGER,
} from "@/components/helpdesk/ticketModalStyles";
import { TICKET_CARD } from "@/components/helpdesk/ticketDarkStyles";
import "@/components/intelligence-dashboard/intelligence.css";

const SELECT_CONTENT =
  "ki-portal rounded-xl border border-white/10 bg-[#131722] text-slate-200 shadow-2xl shadow-black/60";
const SELECT_ITEM =
  "rounded-lg text-slate-200 focus:bg-white/[0.08] focus:text-slate-100 data-[highlighted]:bg-white/[0.08] data-[highlighted]:text-slate-100";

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
      articulo: "border border-sky-500/20 bg-sky-500/10 text-sky-300",
      ticket: "border border-emerald-500/20 bg-emerald-500/10 text-emerald-300",
      documento: "border border-violet-500/20 bg-violet-500/10 text-violet-300",
      noticia: "border border-amber-500/20 bg-amber-500/10 text-amber-300",
      configuracion: "border border-white/10 bg-white/[0.06] text-slate-300",
    };
    return colors[tipo] || "border border-white/10 bg-white/[0.06] text-slate-300";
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
    <section
      className="ki-surface relative -m-4 min-h-[calc(100vh-4rem)] space-y-4 bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6"
      aria-label="Administrar conocimiento"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="type-page-title flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-indigo-400" />
            Administrar conocimiento
          </h1>
          <p className="type-meta mt-1">
            Gestiona documentos, reindexa y administra la base de conocimiento
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => importAllMutation.mutate()}
            disabled={importAllMutation.isPending}
            className={cn(TICKET_BUTTON_OUTLINE, "gap-2")}
            title="Importa artículos, noticias y newsletters existentes al RAG"
          >
            {importAllMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Database className="h-4 w-4" />
            )}
            Importar desde HelpDesk
          </Button>
          <Button
            variant="outline"
            onClick={() => reindexAllMutation.mutate()}
            disabled={reindexAllMutation.isPending}
            className={cn(TICKET_BUTTON_OUTLINE, "gap-2")}
          >
            <RefreshCw
              className={cn("h-4 w-4", reindexAllMutation.isPending && "animate-spin")}
            />
            Reindexar Todo
          </Button>
          <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
            <DialogTrigger asChild>
              <Button className={cn(TICKET_BUTTON_PRIMARY, "gap-2")}>
                <Upload className="h-4 w-4" />
                Subir Documento
              </Button>
            </DialogTrigger>
            <DialogContent className="ki-surface rounded-2xl border border-white/10 bg-[#131722] text-slate-100 sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Subir Documento</DialogTitle>
                <DialogDescription>
                  Sube un archivo para extraer su texto e indexarlo en la base de conocimiento.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-slate-300">Archivo</Label>
                  <Input
                    type="file"
                    ref={fileInputRef}
                    accept=".txt,.md,.pdf,.doc,.docx,.csv,.json,.xml"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    className={TICKET_INPUT}
                  />
                  {uploadFile && (
                    <p className="text-xs text-slate-400">
                      {uploadFile.name} ({(uploadFile.size / 1024).toFixed(1)} KB)
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-300">Título *</Label>
                  <Input
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    placeholder="Nombre del documento"
                    className={TICKET_INPUT}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-300">Descripción</Label>
                  <Input
                    value={uploadDesc}
                    onChange={(e) => setUploadDesc(e.target.value)}
                    placeholder="Breve descripción"
                    className={TICKET_INPUT}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-slate-300">Tipo</Label>
                    <Select value={uploadTipo} onValueChange={setUploadTipo}>
                      <SelectTrigger className={cn(TICKET_SELECT_TRIGGER, "w-full")}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className={SELECT_CONTENT}>
                        <SelectItem value="documento" className={SELECT_ITEM}>
                          Documento
                        </SelectItem>
                        <SelectItem value="articulo" className={SELECT_ITEM}>
                          Artículo
                        </SelectItem>
                        <SelectItem value="configuracion" className={SELECT_ITEM}>
                          Configuración
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-300">Etiquetas</Label>
                    <Input
                      value={uploadTags}
                      onChange={(e) => setUploadTags(e.target.value)}
                      placeholder="tag1, tag2"
                      className={TICKET_INPUT}
                    />
                  </div>
                </div>
                {progressMsg && (
                  <div className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-sm text-slate-300">
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-400" />
                    <span className="truncate">{progressMsg}</span>
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    variant="outline"
                    onClick={() => setUploadOpen(false)}
                    disabled={uploadMutation.isPending}
                    className={TICKET_BUTTON_OUTLINE}
                  >
                    Cancelar
                  </Button>
                  <Button
                    onClick={() => uploadMutation.mutate()}
                    disabled={!uploadFile || !uploadTitle || uploadMutation.isPending}
                    className={cn(TICKET_BUTTON_PRIMARY, "gap-2")}
                  >
                    {uploadMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    Subir e Indexar
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card className={TICKET_CARD}>
        <CardContent className="p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input
                placeholder="Buscar documentos..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={cn(TICKET_INPUT, "h-10 pl-9")}
              />
            </div>
            <Select
              value={tipoFilter || "todos"}
              onValueChange={(value) => setTipoFilter(value === "todos" ? "" : value)}
            >
              <SelectTrigger
                className={cn(TICKET_SELECT_TRIGGER, "h-10 w-full shrink-0 sm:w-56")}
                aria-label="Filtrar por tipo"
              >
                <SelectValue placeholder="Todos los tipos" />
              </SelectTrigger>
              <SelectContent className={SELECT_CONTENT}>
                <SelectItem value="todos" className={SELECT_ITEM}>
                  Todos los tipos
                </SelectItem>
                <SelectItem value="articulo" className={SELECT_ITEM}>
                  Artículos
                </SelectItem>
                <SelectItem value="ticket" className={SELECT_ITEM}>
                  Tickets
                </SelectItem>
                <SelectItem value="documento" className={SELECT_ITEM}>
                  Documentos
                </SelectItem>
                <SelectItem value="noticia" className={SELECT_ITEM}>
                  Noticias
                </SelectItem>
                <SelectItem value="configuracion" className={SELECT_ITEM}>
                  Configuraciones
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-white/[0.06] bg-[#131722]"
            />
          ))}
        </div>
      ) : documents?.length === 0 ? (
        <Card className={TICKET_CARD}>
          <CardContent className="flex flex-col items-center py-12">
            <FileText className="mb-4 h-12 w-12 text-slate-500" />
            <p className="text-lg font-medium text-slate-200">No hay documentos</p>
            <p className="mt-1 text-xs text-slate-400">
              Sube documentos o convierte tickets en conocimiento
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {documents?.map((doc) => (
            <Card
              key={doc.id}
              className={cn(TICKET_CARD, "transition-colors hover:border-white/[0.1]")}
            >
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <Badge className={getTipoColor(doc.tipo)} variant="secondary">
                        {getTipoLabel(doc.tipo)}
                      </Badge>
                      {doc.estado === "inactivo" && (
                        <Badge
                          variant="outline"
                          className="border-red-500/20 bg-red-500/10 text-red-300"
                        >
                          Inactivo
                        </Badge>
                      )}
                    </div>
                    <h3 className="truncate font-medium text-slate-100">{doc.titulo}</h3>
                    {doc.descripcion && (
                      <p className="line-clamp-2 text-xs text-slate-400">{doc.descripcion}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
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
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                      title="Ver fragmentos"
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                      onClick={() => reindexMutation.mutate(doc.id)}
                      disabled={reindexMutation.isPending}
                      title="Reindexar"
                    >
                      <RefreshCw
                        className={cn("h-4 w-4", reindexMutation.isPending && "animate-spin")}
                      />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-red-400 hover:bg-red-500/10 hover:text-red-300"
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
    </section>
  );
}
