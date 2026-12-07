import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Search,
  Bot,
  PlusCircle,
  ClipboardList,
  Building2,
  ArrowRight,
  LifeBuoy,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge, PriorityBadge } from "@/components/portal/PortalBadges";
import { portalService } from "@/services/portalService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { usePortalIdentity } from "@/hooks/usePortalIdentity";
import { format } from "date-fns";
import { es } from "date-fns/locale";

export default function PortalHome() {
  const navigate = useNavigate();
  const { data: identity, isLoading: identityLoading } = usePortalIdentity();
  const [searchQuery, setSearchQuery] = useState("");

  const { data: myTickets, isLoading: ticketsLoading } = useQuery({
    queryKey: ["portal-my-tickets"],
    queryFn: () => portalService.fetchMyTickets(),
    enabled: Boolean(identity),
    staleTime: 60 * 1000,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: () => ticketCategoryService.fetchCategories(),
    staleTime: 5 * 60 * 1000,
  });

  const { data: faqs = [], isLoading: faqsLoading } = useQuery({
    queryKey: ["portal-faqs-home"],
    queryFn: () => portalService.fetchPublicArticles(),
    staleTime: 5 * 60 * 1000,
  });

  const recentTickets = (myTickets ?? []).slice(0, 4);

  function buscar() {
    const q = searchQuery.trim();
    navigate(q ? `/portal/centro-ayuda?q=${encodeURIComponent(q)}` : "/portal/centro-ayuda");
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Encabezado */}
      <div className="space-y-1">
        <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
          <LifeBuoy className="h-7 w-7 text-primary" />
          Portal de Soporte TI
        </h1>
        {identityLoading ? (
          <Skeleton className="h-4 w-64" />
        ) : identity ? (
          <p className="text-sm text-muted-foreground flex items-center gap-1.5">
            Hola, <span className="font-medium">{identity.fullName}</span>
            <span className="text-muted-foreground/50">·</span>
            <Building2 className="h-3.5 w-3.5" />
            {identity.businessUnitName ?? "Sin sucursal asignada"}
          </p>
        ) : (
          <p className="text-sm text-amber-600">
            Tu cuenta no está registrada como cliente de soporte. Puedes consultar el centro de
            ayuda, pero para crear o ver solicitudes contacta a TI.
          </p>
        )}
      </div>

      {/* Buscador de soluciones */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && buscar()}
            placeholder="Busca soluciones: red, correo, impresora, sistema…"
            className="pl-9 h-11"
          />
        </div>
        <Button size="lg" onClick={buscar} className="h-11">
          Buscar
        </Button>
      </div>

      {/* Acciones rápidas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card
          className="cursor-pointer hover:border-primary/40 hover:bg-primary/5 transition-colors"
          onClick={() => navigate("/portal/chat")}
        >
          <CardContent className="p-4 flex items-start gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Bot className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="font-medium text-sm">Asistente IA</p>
              <p className="text-xs text-muted-foreground">
                Resuelve tu duda paso a paso con guía interactiva
              </p>
            </div>
          </CardContent>
        </Card>

        {identity && (
          <Card
            className="cursor-pointer hover:border-primary/40 hover:bg-primary/5 transition-colors"
            onClick={() => navigate("/portal/nueva-solicitud")}
          >
            <CardContent className="p-4 flex items-start gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <PlusCircle className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="font-medium text-sm">Crear solicitud</p>
                <p className="text-xs text-muted-foreground">
                  Reporta un incidente o pide apoyo a TI
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {identity && (
          <Card
            className="cursor-pointer hover:border-primary/40 hover:bg-primary/5 transition-colors"
            onClick={() => navigate("/portal/mis-solicitudes")}
          >
            <CardContent className="p-4 flex items-start gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <ClipboardList className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="font-medium text-sm">Mis solicitudes</p>
                <p className="text-xs text-muted-foreground">
                  Consulta el estado y responde a los técnicos
                </p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Categorías de soporte */}
      <section>
        <h2 className="text-sm font-semibold text-muted-foreground mb-2">Categorías de soporte</h2>
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <Button
              key={cat.id}
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() =>
                navigate(`/portal/centro-ayuda/categoria/${encodeURIComponent(cat.name)}`)
              }
            >
              <span
                className="h-2 w-2 rounded-full mr-1.5"
                style={{ backgroundColor: cat.color }}
              />
              {cat.name}
            </Button>
          ))}
        </div>
      </section>

      {/* FAQ / artículos destacados */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-muted-foreground">Preguntas frecuentes</h2>
          <Button variant="ghost" size="sm" onClick={() => navigate("/portal/centro-ayuda")}>
            Ver todas <ArrowRight className="h-3.5 w-3.5 ml-1" />
          </Button>
        </div>
        {faqsLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : faqs.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aún no hay artículos publicados en el centro de ayuda.
          </p>
        ) : (
          <div className="space-y-2">
            {faqs.slice(0, 4).map((a) => (
              <Card
                key={a.id}
                className="cursor-pointer hover:border-primary/40 hover:bg-muted/40 transition-colors"
                onClick={() => navigate(`/portal/centro-ayuda/articulo/${a.id}`)}
              >
                <CardContent className="p-3">
                  <p className="font-medium text-sm">{a.title}</p>
                  <p className="text-xs text-muted-foreground line-clamp-1">
                    {a.content?.replace(/[#*_>`]/g, "").slice(0, 140)}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Tickets recientes */}
      {identity && (
        <section>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-muted-foreground">
              Mis solicitudes recientes
            </h2>
            <Button variant="ghost" size="sm" onClick={() => navigate("/portal/mis-solicitudes")}>
              Ver todas <ArrowRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </div>
          {ticketsLoading ? (
            <div className="space-y-2">
              {[1, 2].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : (recentTickets.length ?? 0) === 0 ? (
            <Card>
              <CardContent className="p-4 text-sm text-muted-foreground text-center">
                Aún no tienes solicitudes de soporte.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {recentTickets.map((t: any) => (
                <Card
                  key={t.id}
                  className="cursor-pointer hover:border-primary/40 transition-colors"
                  onClick={() => navigate(`/portal/solicitud/${t.id}`)}
                >
                  <CardContent className="p-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                    <div className="shrink-0 font-mono text-xs text-muted-foreground">
                      {t.ticket_number}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{t.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.created_at
                          ? format(new Date(t.created_at), "dd MMM yyyy, HH:mm", { locale: es })
                          : ""}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <PriorityBadge priority={t.priority} />
                      <StatusBadge status={t.status} />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
