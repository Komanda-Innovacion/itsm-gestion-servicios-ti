import React, { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  PlusCircle,
  ShoppingCart,
  Search,
  Settings,
  FileSearch,
  Printer,
  Eye,
  BarChart3,
  Headset,
  Ticket,
  BookOpen,
  Newspaper,
  ChevronDown,
  Package,
  Wrench,
  CalendarPlus,
  History,
  Mail,
  FileText,
  Monitor,
  ClipboardList,
  FolderOpen,
  FileSpreadsheet,
  Handshake,
  BarChart4,
  Target,
  Brain,
  Bot,
  Shield,
  ArrowLeftRight,
  ClipboardCheck,
  Gamepad2,
  Calendar,
  Truck,
  KeyRound,
  Activity,
  Sparkles,
  CreditCard,
  AlertCircle,
  Users,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useMyQuizzes } from "@/hooks/useQuizQueries";
import { usePortalIdentity } from "@/hooks/usePortalIdentity";
import { LifeBuoy, MessageSquare, HelpCircle } from "lucide-react";
import { usePlatformIdentity } from "@/hooks/usePlatformIdentity";
import { useModules } from "@/hooks/useModules";

const AppSidebar: React.FC = () => {
  const { isAdmin, isTechnician, isAuditor, isOwner, canEdit, canViewAudit, user, profile } =
    useAuth();
  const location = useLocation();
  const { isMobile, setOpenMobile } = useSidebar();
  const { data: portalIdentity } = usePortalIdentity();
  const { data: platformIdentity } = usePlatformIdentity();
  const { estaHabilitado } = useModules();

  const getInitials = (name: string) => {
    return name
      ? name
          .split(" ")
          .map((n) => n[0])
          .join("")
          .toUpperCase()
          .substring(0, 2)
      : "U";
  };
  const displayName = profile?.full_name || user?.email || "Usuario";
  const initials = profile?.full_name
    ? getInitials(profile.full_name)
    : user?.email?.substring(0, 2).toUpperCase() || "U";

  // Cerrar sidebar en móvil al navegar
  const handleNavClick = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  // State for collapsible menus
  const [inventarioOpen, setInventarioOpen] = useState(
    location.pathname === "/activos/nuevo" ||
      location.pathname === "/activos" ||
      location.pathname === "/equipos/remoto" ||
      location.pathname.startsWith("/inventory/transfers"),
  );
  const [transfersOpen, setTransfersOpen] = useState(
    location.pathname.startsWith("/inventory/transfers"),
  );
  const [comprasOpen, setComprasOpen] = useState(
    location.pathname === "/compras" ||
      location.pathname === "/consulta-compras" ||
      location.pathname === "/proveedores",
  );
  const [tonerOpen, setTonerOpen] = useState(
    location.pathname === "/consulta-toners" || location.pathname === "/toners",
  );
  const [maintenanceOpen, setMaintenanceOpen] = useState(
    location.pathname.startsWith("/mantenimiento"),
  );
  const [endpointsOpen, setEndpointsOpen] = useState(location.pathname.startsWith("/endpoints"));
  const [helpdeskOpen, setHelpdeskOpen] = useState(location.pathname.startsWith("/helpdesk"));
  const [portalOpen, setPortalOpen] = useState(location.pathname.startsWith("/portal"));
  const [aiOpen, setAiOpen] = useState(location.pathname.startsWith("/ai-assistant"));
  const [gestionOpen, setGestionOpen] = useState(
    location.pathname.startsWith("/gestion") || location.pathname.startsWith("/reportes"),
  );
  const [minutasOpen, setMinutasOpen] = useState(location.pathname.startsWith("/gestion/minutas"));
  const [acuerdosOpen, setAcuerdosOpen] = useState(
    location.pathname.startsWith("/gestion/acuerdos"),
  );
  const [eosOpen, setEosOpen] = useState(location.pathname.startsWith("/gestion/eos"));
  const [reportesOpen, setReportesOpen] = useState(location.pathname.startsWith("/reportes"));

  // Main menu items (without submenus)
  const mainMenuItems = [
    {
      title: "Dashboard",
      path: "/",
      icon: LayoutDashboard,
      visible: true,
    },
    {
      title: "Estadísticas",
      path: "/estadisticas",
      icon: BarChart3,
      visible: true,
    },
    {
      title: "Trivias",
      path: "/trivias",
      icon: Gamepad2,
      visible: estaHabilitado("trivias"),
    },
  ];

  const { data: myQuizzes = [] } = useMyQuizzes();
  const activeQuizCount = myQuizzes.filter(
    (g) => g.status === "published" && !g.myAttempt?.completedAt,
  ).length;

  // Inventario submenu
  const inventarioItems = [
    {
      title: "Alta de Activos",
      path: "/activos/nuevo",
      icon: PlusCircle,
      visible: canEdit,
    },
    {
      title: "Consulta de Equipos",
      path: "/activos",
      icon: Search,
      visible: true,
    },
    {
      title: "Conexión Remota",
      path: "/equipos/remoto",
      icon: Monitor,
      visible: canEdit,
    },
  ];

  // Transferencias submenu
  const transferItems = [
    {
      title: "Historial de Transferencias",
      path: "/inventory/transfers",
      icon: History,
      visible: true,
    },
    {
      title: "Nueva Transferencia",
      path: "/inventory/transfers/new",
      icon: ArrowLeftRight,
      visible: canEdit,
    },
    {
      title: "Pendientes de Aprobación",
      path: "/inventory/transfers/pending",
      icon: ClipboardList,
      visible: isAdmin,
    },
  ];

  // Compras submenu
  const comprasItems = [
    {
      title: "Alta de Compras",
      path: "/compras",
      icon: PlusCircle,
      visible: canEdit,
    },
    {
      title: "Consulta de Compras",
      path: "/consulta-compras",
      icon: FileSearch,
      visible: true,
    },
    {
      title: "Directorio Proveedores",
      path: "/proveedores",
      icon: Truck,
      visible: true,
    },
  ];

  // Tóner submenu
  const tonerItems = [
    {
      title: "Consulta de Tóners",
      path: "/consulta-toners",
      icon: Eye,
      visible: true,
    },
    {
      title: "Control de Tóners",
      path: "/toners",
      icon: Printer,
      visible: canEdit,
    },
  ];

  // Facturas submenu
  const facturasItems = [
    {
      title: "Control de Facturas",
      path: "/facturas",
      icon: FileText,
      visible: true,
    },
  ];

  // Mantenimiento submenu
  const maintenanceItems = [
    {
      title: "Programar",
      path: "/mantenimiento/programar",
      icon: CalendarPlus,
      visible: canEdit,
    },
    {
      title: "Historial",
      path: "/mantenimiento/historial",
      icon: History,
      visible: true,
    },
  ];

  // Endpoints submenu
  const endpointsItems = [
    {
      title: "Dashboard",
      path: "/endpoints",
      icon: LayoutDashboard,
      visible: true,
    },
    {
      title: "Inventario",
      path: "/endpoints/inventario",
      icon: Search,
      visible: true,
    },
    {
      title: "Actualizaciones",
      path: "/endpoints/actualizaciones",
      icon: Package,
      visible: true,
    },
    {
      title: "Salud",
      path: "/endpoints/salud",
      icon: Activity,
      visible: true,
    },
    {
      title: "Seguridad",
      path: "/endpoints/seguridad",
      icon: Shield,
      visible: true,
    },
    {
      title: "Estadísticas",
      path: "/endpoints/estadisticas",
      icon: BarChart3,
      visible: true,
    },
    {
      title: "Reglas",
      path: "/endpoints/reglas",
      icon: Settings,
      visible: isAdmin,
    },
    {
      title: "Auditoría",
      path: "/endpoints/auditoria",
      icon: FileText,
      visible: isAdmin,
    },
  ];

  // Portal de Soporte (colaboradores/clientes)
  const portalItems = [
    {
      title: "Inicio",
      path: "/portal",
      icon: LifeBuoy,
    },
    {
      title: "Centro de Ayuda",
      path: "/portal/centro-ayuda",
      icon: HelpCircle,
    },
    {
      title: "Asistente IA",
      path: "/portal/chat",
      icon: MessageSquare,
    },
    ...(portalIdentity
      ? [
          {
            title: "Nueva Solicitud",
            path: "/portal/nueva-solicitud",
            icon: PlusCircle,
          },
          {
            title: "Mis Solicitudes",
            path: "/portal/mis-solicitudes",
            icon: ClipboardList,
          },
        ]
      : []),
  ];

  // Help Desk submenu
  const helpdeskItems = [
    {
      title: "Tickets",
      path: "/helpdesk/tickets",
      icon: Ticket,
    },
    {
      title: "Base de Conocimiento",
      path: "/helpdesk/knowledge",
      icon: BookOpen,
    },
    {
      title: "Noticias",
      path: "/helpdesk/news",
      icon: Newspaper,
    },
    {
      title: "Newsletters",
      path: "/helpdesk/newsletters",
      icon: Mail,
      adminOnly: true,
    },
  ];

  // AI Assistant submenu
  const aiItems = [
    {
      title: "Asistente IA",
      path: "/ai-assistant/chat",
      icon: Bot,
    },
    {
      title: "Dashboard IA",
      path: "/ai-assistant/dashboard",
      icon: BarChart4,
    },
    {
      title: "Administrar Conocimiento",
      path: "/ai-assistant/knowledge",
      icon: BookOpen,
    },
    {
      title: "Configuración IA",
      path: "/ai-assistant/config",
      icon: Brain,
      adminOnly: true,
    },
  ];
  const isInventarioActive =
    inventarioItems.some((item) => location.pathname === item.path) ||
    location.pathname === "/equipos/remoto" ||
    location.pathname.startsWith("/activos/") ||
    location.pathname.startsWith("/inventory/transfers");
  const isTransfersActive = location.pathname.startsWith("/inventory/transfers");
  const isComprasActive =
    comprasItems.some((item) => location.pathname === item.path) ||
    location.pathname === "/proveedores";
  const isTonerActive = tonerItems.some((item) => location.pathname === item.path);
  const isFacturasActive = facturasItems.some((item) => location.pathname === item.path);
  const isMaintenanceActive = location.pathname.startsWith("/mantenimiento");
  const isEndpointsActive = location.pathname.startsWith("/endpoints");
  const isHelpdeskActive = location.pathname.startsWith("/helpdesk");
  const isAiActive = location.pathname.startsWith("/ai-assistant");
  const isPortalActive = location.pathname.startsWith("/portal");
  const isGestionActive =
    location.pathname.startsWith("/gestion") || location.pathname.startsWith("/reportes");
  const isServiciosActive = location.pathname.startsWith("/servicios");
  // El grupo Gestión agrupa módulos independientes: se muestra si alguno está habilitado
  const mostrarGestion =
    estaHabilitado("minutas") ||
    estaHabilitado("acuerdos") ||
    estaHabilitado("eos") ||
    estaHabilitado("reportes") ||
    estaHabilitado("trivias");

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="p-4">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-accent/20 bg-accent/10 shrink-0">
            <LayoutDashboard className="h-5 w-5 text-accent" />
          </div>
          <div className="flex flex-col overflow-hidden group-data-[collapsible=icon]:hidden">
            <span className="truncate text-lg font-semibold tracking-tight">{platformIdentity?.nombre_organizacion?.trim() || "Gestión tecnológica"}</span>
            <span className="text-xs text-muted-foreground">Gestión TI V3.47</span>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navegación</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {/* Main menu items */}
              {mainMenuItems
                .filter((item) => item.visible)
                .map((item) => (
                  <SidebarMenuItem key={item.path}>
                    <SidebarMenuButton asChild tooltip={item.title}>
                      <NavLink
                        to={item.path}
                        onClick={handleNavClick}
                        className={({ isActive }) =>
                          isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                        }
                      >
                        <item.icon className="h-5 w-5 shrink-0" />
                        <span className="flex-1">{item.title}</span>
                        {item.path === "/trivias" && activeQuizCount > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-600 px-1.5 text-[11px] font-bold text-white">
                            {activeQuizCount}
                          </span>
                        )}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}

              {/* Inventario with submenu */}
              {estaHabilitado("inventario") && (
              <Collapsible open={inventarioOpen} onOpenChange={setInventarioOpen}>
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      tooltip="Inventario"
                      className={
                        isInventarioActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                      }
                    >
                      <Package className="h-5 w-5 shrink-0" />
                      <span>Inventario</span>
                      <ChevronDown
                        className={`ml-auto h-4 w-4 shrink-0 transition-transform ${inventarioOpen ? "rotate-180" : ""}`}
                      />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {inventarioItems
                        .filter((item) => item.visible)
                        .map((item) => (
                          <SidebarMenuSubItem key={item.path}>
                            <SidebarMenuSubButton asChild>
                              <NavLink
                                to={item.path}
                                onClick={handleNavClick}
                                className={({ isActive }) =>
                                  isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                                }
                              >
                                <item.icon className="h-4 w-4 shrink-0" />
                                <span>{item.title}</span>
                              </NavLink>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                    </SidebarMenuSub>

                    {/* Transferencias - subgrupo de Inventario */}
                    <Collapsible open={transfersOpen} onOpenChange={setTransfersOpen}>
                      <SidebarMenuSub>
                        <SidebarMenuSubItem>
                          <CollapsibleTrigger asChild>
                            <SidebarMenuSubButton asChild className="font-semibold">
                              <NavLink
                                to="/inventory/transfers"
                                onClick={handleNavClick}
                                className={
                                  isTransfersActive
                                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                                    : ""
                                }
                              >
                                <ArrowLeftRight className="h-4 w-4 shrink-0" />
                                <span>Transferencias</span>
                                <ChevronDown
                                  className={`ml-auto h-3 w-3 shrink-0 transition-transform ${transfersOpen ? "rotate-180" : ""}`}
                                />
                              </NavLink>
                            </SidebarMenuSubButton>
                          </CollapsibleTrigger>
                        </SidebarMenuSubItem>
                      </SidebarMenuSub>
                      <CollapsibleContent>
                        <SidebarMenuSub>
                          {transferItems
                            .filter((item) => item.visible)
                            .map((item) => (
                              <SidebarMenuSubItem key={item.path}>
                                <SidebarMenuSubButton asChild>
                                  <NavLink
                                    to={item.path}
                                    onClick={handleNavClick}
                                    className={({ isActive }) =>
                                      isActive
                                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                                        : ""
                                    }
                                  >
                                    <item.icon className="h-4 w-4 shrink-0" />
                                    <span>{item.title}</span>
                                  </NavLink>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                            ))}
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </Collapsible>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
              )}

              {/* Compras with submenu */}
              {estaHabilitado("compras") && (
              <Collapsible open={comprasOpen} onOpenChange={setComprasOpen}>
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      tooltip="Compras"
                      className={
                        isComprasActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                      }
                    >
                      <ShoppingCart className="h-5 w-5 shrink-0" />
                      <span>Compras</span>
                      <ChevronDown
                        className={`ml-auto h-4 w-4 shrink-0 transition-transform ${comprasOpen ? "rotate-180" : ""}`}
                      />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {comprasItems
                        .filter((item) => item.visible)
                        .map((item) => (
                          <SidebarMenuSubItem key={item.path}>
                            <SidebarMenuSubButton asChild>
                              <NavLink
                                to={item.path}
                                onClick={handleNavClick}
                                className={({ isActive }) =>
                                  isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                                }
                              >
                                <item.icon className="h-4 w-4 shrink-0" />
                                <span>{item.title}</span>
                              </NavLink>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
              )}

              {/* Tóner with submenu */}
              {estaHabilitado("toner") && (
              <Collapsible open={tonerOpen} onOpenChange={setTonerOpen}>
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      tooltip="Tóner"
                      className={
                        isTonerActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                      }
                    >
                      <Printer className="h-5 w-5 shrink-0" />
                      <span>Tóner</span>
                      <ChevronDown
                        className={`ml-auto h-4 w-4 shrink-0 transition-transform ${tonerOpen ? "rotate-180" : ""}`}
                      />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {tonerItems
                        .filter((item) => item.visible)
                        .map((item) => (
                          <SidebarMenuSubItem key={item.path}>
                            <SidebarMenuSubButton asChild>
                              <NavLink
                                to={item.path}
                                onClick={handleNavClick}
                                className={({ isActive }) =>
                                  isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                                }
                              >
                                <item.icon className="h-4 w-4 shrink-0" />
                                <span>{item.title}</span>
                              </NavLink>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
              )}

              {/* Facturas - solo admin */}
              {isAdmin && estaHabilitado("facturas") && (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    tooltip="Facturas"
                    className={
                      isFacturasActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                    }
                  >
                    <NavLink to="/facturas" onClick={handleNavClick}>
                      <FileText className="h-5 w-5" />
                      <span>Facturas</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}

              {/* Mantenimiento with submenu */}
              {estaHabilitado("mantenimiento") && (
              <Collapsible open={maintenanceOpen} onOpenChange={setMaintenanceOpen}>
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      tooltip="Mantenimiento"
                      className={
                        isMaintenanceActive
                          ? "bg-sidebar-accent text-sidebar-accent-foreground"
                          : ""
                      }
                    >
                      <Wrench className="h-5 w-5 shrink-0" />
                      <span>Mantenimiento</span>
                      <ChevronDown
                        className={`ml-auto h-4 w-4 shrink-0 transition-transform ${maintenanceOpen ? "rotate-180" : ""}`}
                      />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {maintenanceItems
                        .filter((item) => item.visible)
                        .map((item) => (
                          <SidebarMenuSubItem key={item.path}>
                            <SidebarMenuSubButton asChild>
                              <NavLink
                                to={item.path}
                                onClick={handleNavClick}
                                className={({ isActive }) =>
                                  isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                                }
                              >
                                <item.icon className="h-4 w-4 shrink-0" />
                                <span>{item.title}</span>
                              </NavLink>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
              )}

              {/* Gestión de Endpoints with submenu */}
              {estaHabilitado("endpoints") && (
              <Collapsible open={endpointsOpen} onOpenChange={setEndpointsOpen}>
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      tooltip="Gestión de Endpoints"
                      className={
                        isEndpointsActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                      }
                    >
                      <Monitor className="h-5 w-5 shrink-0" />
                      <span>Endpoints</span>
                      <ChevronDown
                        className={`ml-auto h-4 w-4 shrink-0 transition-transform ${endpointsOpen ? "rotate-180" : ""}`}
                      />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {endpointsItems
                        .filter((item) => item.visible)
                        .map((item) => (
                          <SidebarMenuSubItem key={item.path}>
                            <SidebarMenuSubButton asChild>
                              <NavLink
                                to={item.path}
                                onClick={handleNavClick}
                                className={({ isActive }) =>
                                  isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                                }
                              >
                                <item.icon className="h-4 w-4 shrink-0" />
                                <span>{item.title}</span>
                              </NavLink>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
              )}

              {/* Portal de Soporte (todos los usuarios autenticados) */}
              {estaHabilitado("portal") && (
              <Collapsible open={portalOpen} onOpenChange={setPortalOpen}>
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      tooltip="Portal de Soporte"
                      className={
                        isPortalActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                      }
                    >
                      <LifeBuoy className="h-5 w-5 shrink-0" />
                      <span>Portal de Soporte</span>
                      <ChevronDown
                        className={`ml-auto h-4 w-4 shrink-0 transition-transform ${portalOpen ? "rotate-180" : ""}`}
                      />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {portalItems.map((item) => (
                        <SidebarMenuSubItem key={item.path}>
                          <SidebarMenuSubButton asChild>
                            <NavLink
                              to={item.path}
                              onClick={handleNavClick}
                              className={({ isActive }) =>
                                isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                              }
                            >
                              <item.icon className="h-4 w-4 shrink-0" />
                              <span>{item.title}</span>
                            </NavLink>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
              )}

              {/* Help Desk with submenu */}
              {estaHabilitado("helpdesk") && (
              <Collapsible open={helpdeskOpen} onOpenChange={setHelpdeskOpen}>
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      tooltip="Help Desk"
                      className={
                        isHelpdeskActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                      }
                    >
                      <Headset className="h-5 w-5 shrink-0" />
                      <span>Help Desk</span>
                      <ChevronDown
                        className={`ml-auto h-4 w-4 shrink-0 transition-transform ${helpdeskOpen ? "rotate-180" : ""}`}
                      />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {helpdeskItems
                        .filter((item) => !item.adminOnly || isAdmin)
                        .map((item) => (
                          <SidebarMenuSubItem key={item.path}>
                            <SidebarMenuSubButton asChild>
                              <NavLink
                                to={item.path}
                                onClick={handleNavClick}
                                className={({ isActive }) =>
                                  isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                                }
                              >
                                <item.icon className="h-4 w-4 shrink-0" />
                                <span>{item.title}</span>
                              </NavLink>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
              )}

              {/* AI Assistant */}
              {estaHabilitado("asistente-ia") && (
              <Collapsible open={aiOpen} onOpenChange={setAiOpen}>
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      tooltip="Asistente IA"
                      className={
                        isAiActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                      }
                    >
                      <Bot className="h-5 w-5 shrink-0" />
                      <span>Asistente IA</span>
                      <ChevronDown
                        className={`ml-auto h-4 w-4 shrink-0 transition-transform ${aiOpen ? "rotate-180" : ""}`}
                      />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {aiItems
                        .filter((item) => !item.adminOnly || isAdmin)
                        .map((item) => (
                          <SidebarMenuSubItem key={item.path}>
                            <SidebarMenuSubButton asChild>
                              <NavLink
                                to={item.path}
                                onClick={handleNavClick}
                                className={({ isActive }) =>
                                  isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                                }
                              >
                                <item.icon className="h-4 w-4 shrink-0" />
                                <span>{item.title}</span>
                              </NavLink>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
              )}

              {/* Gestión with nested groups */}
              {mostrarGestion && (
              <Collapsible open={gestionOpen} onOpenChange={setGestionOpen}>
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      tooltip="Gestión"
                      className={
                        isGestionActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                      }
                    >
                      <ClipboardList className="h-5 w-5 shrink-0" />
                      <span>Gestión</span>
                      <ChevronDown
                        className={`ml-auto h-4 w-4 shrink-0 transition-transform ${gestionOpen ? "rotate-180" : ""}`}
                      />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    {/* Trivias y Encuestas - solo admin */}
                    {isAdmin && estaHabilitado("trivias") && (
                      <SidebarMenuSub>
                        <SidebarMenuSubItem>
                          <SidebarMenuSubButton asChild>
                            <NavLink
                              to="/gestion/trivias"
                              onClick={handleNavClick}
                              className={({ isActive }) =>
                                isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                              }
                            >
                              <Gamepad2 className="h-4 w-4 shrink-0" />
                              <span>Trivias y Encuestas</span>
                            </NavLink>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      </SidebarMenuSub>
                    )}

                    {/* Minutas group */}
                    {estaHabilitado("minutas") && (
                    <Collapsible open={minutasOpen} onOpenChange={setMinutasOpen}>
                      <SidebarMenuSub>
                        <SidebarMenuSubItem>
                          <CollapsibleTrigger asChild>
                            <SidebarMenuSubButton asChild className="font-semibold">
                              <NavLink to="/gestion/minutas" onClick={handleNavClick}>
                                <ClipboardList className="h-4 w-4 shrink-0" />
                                <span>Minutas</span>
                                <ChevronDown
                                  className={`ml-auto h-3 w-3 shrink-0 transition-transform ${minutasOpen ? "rotate-180" : ""}`}
                                />
                              </NavLink>
                            </SidebarMenuSubButton>
                          </CollapsibleTrigger>
                        </SidebarMenuSubItem>
                      </SidebarMenuSub>
                      <CollapsibleContent>
                        <SidebarMenuSub>
                          <SidebarMenuSubItem>
                            <SidebarMenuSubButton asChild>
                              <NavLink to="/gestion/minutas/nueva" onClick={handleNavClick}>
                                <FileSpreadsheet className="h-4 w-4 shrink-0" />
                                <span>Nueva Minuta</span>
                              </NavLink>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                          <SidebarMenuSubItem>
                            <SidebarMenuSubButton asChild>
                              <NavLink to="/gestion/series" onClick={handleNavClick}>
                                <FolderOpen className="h-4 w-4 shrink-0" />
                                <span>Series</span>
                              </NavLink>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                          <SidebarMenuSubItem>
                            <SidebarMenuSubButton asChild>
                              <NavLink to="/gestion/plantillas" onClick={handleNavClick}>
                                <FileText className="h-4 w-4 shrink-0" />
                                <span>Plantillas</span>
                              </NavLink>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </Collapsible>
                    )}

                    {/* Acuerdos y Seguimiento group */}
                    {estaHabilitado("acuerdos") && (
                    <Collapsible open={acuerdosOpen} onOpenChange={setAcuerdosOpen}>
                      <SidebarMenuSub>
                        <SidebarMenuSubItem>
                          <CollapsibleTrigger asChild>
                            <SidebarMenuSubButton asChild className="font-semibold">
                              <NavLink to="/gestion/acuerdos" onClick={handleNavClick}>
                                <Handshake className="h-4 w-4 shrink-0" />
                                <span className="min-w-0 flex-1 truncate">
                                  Acuerdos y Seguimiento
                                </span>
                                <ChevronDown
                                  className={`ml-auto h-3 w-3 shrink-0 transition-transform ${acuerdosOpen ? "rotate-180" : ""}`}
                                />
                              </NavLink>
                            </SidebarMenuSubButton>
                          </CollapsibleTrigger>
                        </SidebarMenuSubItem>
                      </SidebarMenuSub>
                      <CollapsibleContent>
                        <div className="ml-3.5">
                          <SidebarMenuSub>
                            <SidebarMenuSubItem>
                              <SidebarMenuSubButton asChild>
                                <NavLink to="/gestion/acuerdos/dashboard" onClick={handleNavClick}>
                                  <BarChart4 className="h-4 w-4 shrink-0" />
                                  <span>Dashboard</span>
                                </NavLink>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                            <SidebarMenuSubItem>
                              <SidebarMenuSubButton asChild>
                                <NavLink to="/gestion/acuerdos/nuevo" onClick={handleNavClick}>
                                  <PlusCircle className="h-4 w-4 shrink-0" />
                                  <span>Nuevo Acuerdo</span>
                                </NavLink>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                            <SidebarMenuSubItem>
                              <SidebarMenuSubButton asChild>
                                <NavLink to="/gestion/acuerdos/ejecutivo" onClick={handleNavClick}>
                                  <Target className="h-4 w-4 shrink-0" />
                                  <span>Seguimiento Ejecutivo</span>
                                </NavLink>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                            <SidebarMenuSubItem>
                              <SidebarMenuSubButton asChild>
                                <NavLink
                                  to="/gestion/acuerdos/cumplimiento-minutas"
                                  onClick={handleNavClick}
                                >
                                  <FileText className="h-4 w-4 shrink-0" />
                                  <span>Cumplimiento x Minuta</span>
                                </NavLink>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          </SidebarMenuSub>
                        </div>
                      </CollapsibleContent>
                    </Collapsible>
                    )}

                    {/* EOS group */}
                    {estaHabilitado("eos") && (
                      <Collapsible open={eosOpen} onOpenChange={setEosOpen}>
                        <SidebarMenuSub>
                          <SidebarMenuSubItem>
                            <CollapsibleTrigger asChild>
                              <SidebarMenuSubButton asChild className="font-semibold">
                                <NavLink to="/gestion/eos" end onClick={handleNavClick}>
                                  <Target className="h-4 w-4 shrink-0" />
                                  <span className="min-w-0 flex-1 truncate">EOS</span>
                                  <ChevronDown
                                    className={`ml-auto h-3 w-3 shrink-0 transition-transform ${eosOpen ? "rotate-180" : ""}`}
                                  />
                                </NavLink>
                              </SidebarMenuSubButton>
                            </CollapsibleTrigger>
                          </SidebarMenuSubItem>
                        </SidebarMenuSub>
                        <CollapsibleContent>
                          <div className="ml-3.5">
                            <SidebarMenuSub>
                              <SidebarMenuSubItem>
                                <SidebarMenuSubButton asChild>
                                  <NavLink to="/gestion/eos" end onClick={handleNavClick}>
                                    <LayoutDashboard className="h-4 w-4 shrink-0" />
                                    <span>Dashboard</span>
                                  </NavLink>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                              <SidebarMenuSubItem>
                                <SidebarMenuSubButton asChild>
                                  <NavLink to="/gestion/eos/scorecard" onClick={handleNavClick}>
                                    <BarChart3 className="h-4 w-4 shrink-0" />
                                    <span>Scorecard</span>
                                  </NavLink>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                              <SidebarMenuSubItem>
                                <SidebarMenuSubButton asChild>
                                  <NavLink to="/gestion/eos/rocks" onClick={handleNavClick}>
                                    <ClipboardList className="h-4 w-4 shrink-0" />
                                    <span>Rocks</span>
                                  </NavLink>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                              <SidebarMenuSubItem>
                                <SidebarMenuSubButton asChild>
                                  <NavLink to="/gestion/eos/issues" onClick={handleNavClick}>
                                    <AlertCircle className="h-4 w-4 shrink-0" />
                                    <span>Issues</span>
                                  </NavLink>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                              <SidebarMenuSubItem>
                                <SidebarMenuSubButton asChild>
                                  <NavLink to="/gestion/eos/l10" onClick={handleNavClick}>
                                    <Calendar className="h-4 w-4 shrink-0" />
                                    <span>L10</span>
                                  </NavLink>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                              <SidebarMenuSubItem>
                                <SidebarMenuSubButton asChild>
                                  <NavLink to="/gestion/eos/asientos" onClick={handleNavClick}>
                                    <Users className="h-4 w-4 shrink-0" />
                                    <span>Asientos</span>
                                  </NavLink>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                              <SidebarMenuSubItem>
                                <SidebarMenuSubButton asChild>
                                  <NavLink to="/gestion/eos/vto" onClick={handleNavClick}>
                                    <FileText className="h-4 w-4 shrink-0" />
                                    <span>V/TO</span>
                                  </NavLink>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                            </SidebarMenuSub>
                          </div>
                        </CollapsibleContent>
                      </Collapsible>
                    )}

                    {/* Reportes de Actividad group */}
                    {(isAdmin || isTechnician) && estaHabilitado("reportes") && (
                      <Collapsible open={reportesOpen} onOpenChange={setReportesOpen}>
                        <SidebarMenuSub>
                          <SidebarMenuSubItem>
                            <CollapsibleTrigger asChild>
                              <SidebarMenuSubButton asChild className="font-semibold">
                                <NavLink to="/reportes" onClick={handleNavClick}>
                                  <ClipboardCheck className="h-4 w-4 shrink-0" />
                                  <span className="min-w-0 flex-1 truncate">
                                    Reportes de Actividad
                                  </span>
                                  <ChevronDown
                                    className={`ml-auto h-3 w-3 shrink-0 transition-transform ${reportesOpen ? "rotate-180" : ""}`}
                                  />
                                </NavLink>
                              </SidebarMenuSubButton>
                            </CollapsibleTrigger>
                          </SidebarMenuSubItem>
                        </SidebarMenuSub>
                        <CollapsibleContent>
                          <div className="ml-3.5">
                            <SidebarMenuSub>
                              <SidebarMenuSubItem>
                                <SidebarMenuSubButton asChild>
                                  <NavLink to="/reportes" onClick={handleNavClick}>
                                    <ClipboardCheck className="h-4 w-4 shrink-0" />
                                    <span className="min-w-0 flex-1 truncate">
                                      Consultar Reportes
                                    </span>
                                  </NavLink>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                              <SidebarMenuSubItem>
                                <SidebarMenuSubButton asChild>
                                  <NavLink to="/reportes/editar" onClick={handleNavClick}>
                                    <PlusCircle className="h-4 w-4 shrink-0" />
                                    <span>Nuevo Reporte</span>
                                  </NavLink>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                              <SidebarMenuSubItem>
                                <SidebarMenuSubButton asChild>
                                  <NavLink to="/reportes/semanales" onClick={handleNavClick}>
                                    <Calendar className="h-4 w-4 shrink-0" />
                                    <span>Informe Semanal</span>
                                  </NavLink>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                            </SidebarMenuSub>
                          </div>
                        </CollapsibleContent>
                      </Collapsible>
                    )}
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
              )}

              {/* Gestión de servicios (suscripciones, dominios, licencias).
                  Las secciones del módulo viven en su propia barra interna. */}
              {estaHabilitado("servicios") && (
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  tooltip="Servicios"
                  className={
                    isServiciosActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                  }
                >
                  <NavLink to="/servicios" onClick={handleNavClick}>
                    <CreditCard className="h-5 w-5 shrink-0" />
                    <span>Servicios</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
              )}

              {/* Bóveda - solo admin */}
              {isAdmin && estaHabilitado("boveda") && (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    tooltip="Bóveda"
                    className={
                      location.pathname === "/boveda"
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : ""
                    }
                  >
                    <NavLink to="/boveda" onClick={handleNavClick}>
                      <KeyRound className="h-5 w-5" />
                      <span>Bóveda</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}

              {/* Configuración - solo para admins */}
              {(isAdmin || canViewAudit) && (
                <SidebarMenuItem>
                  <SidebarMenuButton asChild tooltip="Configuración">
                    <NavLink
                      to="/configuracion"
                      onClick={handleNavClick}
                      className={({ isActive }) =>
                        isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                      }
                    >
                      <Settings className="h-5 w-5 shrink-0" />
                      <span>Configuración</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}

              {/* AI Playground - exclusivo del rol owner (propietario funcional).
                  Placeholder: la funcionalidad real llega en una fase posterior. */}
              {isOwner && estaHabilitado("herramientas-owner") && (
                <SidebarMenuItem>
                  <SidebarMenuButton asChild tooltip="AI Playground">
                    <NavLink
                      to="/ai-playground"
                      onClick={handleNavClick}
                      className={({ isActive }) =>
                        isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                      }
                    >
                      <Sparkles className="h-5 w-5 shrink-0" />
                      <span>AI Playground</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}

              {/* Monitoreo de latencia (OpenTelemetry) - exclusivo del rol owner. */}
              {isOwner && estaHabilitado("herramientas-owner") && (
                <SidebarMenuItem>
                  <SidebarMenuButton asChild tooltip="Monitoreo de latencia">
                    <NavLink
                      to="/monitoreo"
                      onClick={handleNavClick}
                      className={({ isActive }) =>
                        isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                      }
                    >
                      <Activity className="h-5 w-5 shrink-0" />
                      <span>Monitoreo de latencia</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t">
        <div className="flex items-center gap-2 p-4">
          <Avatar className="h-8 w-8 shrink-0">
            <AvatarImage src={profile?.avatar_url} />
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col text-sm overflow-hidden group-data-[collapsible=icon]:hidden">
            <span className="font-medium truncate">{displayName}</span>
            <span className="text-xs text-muted-foreground">
              {isOwner
                ? "Propietario"
                : isAdmin
                  ? "Administrador"
                  : isAuditor
                    ? "Auditor"
                    : isTechnician
                      ? "Técnico"
                      : "Usuario"}
            </span>
          </div>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
};
export default AppSidebar;
