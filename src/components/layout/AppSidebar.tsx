import React, { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeft,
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
  LifeBuoy,
  MessageSquare,
  HelpCircle,
  PanelLeftClose,
  PanelLeftOpen,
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
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useMyQuizzes } from "@/hooks/useQuizQueries";
import { usePortalIdentity } from "@/hooks/usePortalIdentity";
import { usePlatformIdentity } from "@/hooks/usePlatformIdentity";
import { useModules } from "@/hooks/useModules";
import { useUbicacionApp } from "@/contexts/LocationContext";
import {
  filterSettingsTabs,
  getSettingsTabFromLocation,
  getSettingsTabs,
  groupSettingsTabs,
  resolveSettingsTab,
} from "@/components/settings/settingsNavigation";

type NavItem = {
  title: string;
  path: string;
  icon: LucideIcon;
  visible?: boolean;
  adminOnly?: boolean;
  end?: boolean;
  badge?: number;
};

type NavItemProps = {
  item: NavItem;
  pathname: string;
  onNavigate: () => void;
};

const NAV_LAYOUT_CLASS = "h-8 text-[13px] rounded-lg [&>svg]:text-current";
const NAV_IDLE_CLASS = "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100";
const ACTIVE_NAV_CLASS = "bg-indigo-500/15 text-indigo-400 font-medium rounded-lg";
const NAV_TRIGGER_IDLE_CLASS = `${NAV_LAYOUT_CLASS} ${NAV_IDLE_CLASS} data-[state=open]:text-slate-200`;
const NAV_TRIGGER_ACTIVE_CLASS = `${NAV_LAYOUT_CLASS} ${ACTIVE_NAV_CLASS} hover:bg-indigo-500/20 hover:text-indigo-300 data-[state=open]:text-indigo-400`;
const GROUP_LABEL_CLASS =
  "text-[10px] font-semibold uppercase tracking-wider text-slate-500 px-3 mt-5 mb-1.5 group-data-[collapsible=icon]:hidden";
const SUB_MENU_CLASS = "ml-3.5 mr-1 gap-0.5 border-slate-800/70 py-0.5";

const clasesItem = (activo: boolean) =>
  activo
    ? `${NAV_LAYOUT_CLASS} ${ACTIVE_NAV_CLASS} hover:bg-indigo-500/15 hover:text-indigo-300`
    : `${NAV_LAYOUT_CLASS} ${NAV_IDLE_CLASS}`;

const esRutaActiva = (pathname: string, path: string, end = false) => {
  if (path === "/") return pathname === "/";
  if (end) return pathname === path;
  return pathname === path || pathname.startsWith(`${path}/`);
};

const LeafNavItem: React.FC<NavItemProps> = ({ item, pathname, onNavigate }) => {
  const activo = esRutaActiva(pathname, item.path, item.end);
  const ubicacion = useUbicacionApp();
  const tooltip = activo
    ? ubicacion.migas.map((miga) => miga.etiqueta).join(" · ")
    : item.title;

  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild tooltip={tooltip} className={clasesItem(activo)}>
        <NavLink to={item.path} end={item.end} onClick={onNavigate}>
          <item.icon className="h-4 w-4 shrink-0" />
          <span className="flex-1 truncate">{item.title}</span>
          {typeof item.badge === "number" && item.badge > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-500/15 px-1.5 text-[11px] font-semibold text-indigo-300">
              {item.badge}
            </span>
          )}
        </NavLink>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
};

const SubNavItem: React.FC<NavItemProps> = ({ item, pathname, onNavigate }) => {
  const activo = esRutaActiva(pathname, item.path, item.end);

  return (
    <SidebarMenuSubItem>
      <SidebarMenuSubButton asChild className={clasesItem(activo)}>
        <NavLink to={item.path} end={item.end} onClick={onNavigate}>
          <item.icon className="h-4 w-4 shrink-0" />
          <span className="truncate">{item.title}</span>
        </NavLink>
      </SidebarMenuSubButton>
    </SidebarMenuSubItem>
  );
};

type CollapsibleMenuProps = {
  title: string;
  icon: LucideIcon;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activo?: boolean;
  tooltipActivo?: string;
  children: React.ReactNode;
};

const CollapsibleMenu: React.FC<CollapsibleMenuProps> = ({
  title,
  icon: Icon,
  open,
  onOpenChange,
  activo = false,
  tooltipActivo,
  children,
}) => (
  <Collapsible open={open} onOpenChange={onOpenChange}>
    <SidebarMenuItem>
      <CollapsibleTrigger asChild>
        <SidebarMenuButton
          tooltip={activo ? tooltipActivo || title : title}
          className={activo ? NAV_TRIGGER_ACTIVE_CLASS : NAV_TRIGGER_IDLE_CLASS}
        >
          <Icon className="h-4 w-4 shrink-0" />
          <span className="flex-1 truncate">{title}</span>
          <ChevronDown
            className={`ml-auto h-3.5 w-3.5 shrink-0 transition-transform ${
              activo ? "text-indigo-400" : "text-slate-500"
            } ${open ? "rotate-180" : ""}`}
          />
        </SidebarMenuButton>
      </CollapsibleTrigger>
      <CollapsibleContent>{children}</CollapsibleContent>
    </SidebarMenuItem>
  </Collapsible>
);

type SubGroupTriggerProps = {
  item: NavItem;
  open: boolean;
  onNavigate: () => void;
  activo?: boolean;
};

const SubGroupTrigger: React.FC<SubGroupTriggerProps> = ({
  item,
  open,
  onNavigate,
  activo = false,
}) => (
  <SidebarMenuSubItem>
    <CollapsibleTrigger asChild>
      <SidebarMenuSubButton
        asChild
        className={
          activo
            ? `${NAV_LAYOUT_CLASS} ${ACTIVE_NAV_CLASS} hover:bg-indigo-500/20 hover:text-indigo-300`
            : `${NAV_LAYOUT_CLASS} ${NAV_IDLE_CLASS}`
        }
      >
        <NavLink to={item.path} end={item.end} onClick={onNavigate}>
          <item.icon className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">{item.title}</span>
          <ChevronDown
            className={`ml-auto h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </NavLink>
      </SidebarMenuSubButton>
    </CollapsibleTrigger>
  </SidebarMenuSubItem>
);

const AppSidebar: React.FC = () => {
  const { isAdmin, isTechnician, isAuditor, isOwner, canEdit, canViewAudit, user, profile } =
    useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isMobile, setOpenMobile, state, toggleSidebar } = useSidebar();
  const { data: portalIdentity } = usePortalIdentity();
  const { data: platformIdentity } = usePlatformIdentity();
  const { estaHabilitado } = useModules();
  const ubicacion = useUbicacionApp();
  const ubicacionTexto = ubicacion.migas.map((miga) => miga.etiqueta).join(" · ");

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

  const organizacion = platformIdentity?.nombre_organizacion?.trim();
  const subtituloMarca =
    organizacion && organizacion.toLowerCase() !== "komanda"
      ? organizacion
      : "Gestión tecnológica";

  const colapsado = state === "collapsed";

  // Cerrar sidebar en móvil al navegar
  const handleNavClick = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  const handleToggleSidebar = () => {
    if (isMobile) {
      setOpenMobile(false);
      return;
    }
    toggleSidebar();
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
  const [minutasOpen, setMinutasOpen] = useState(
    location.pathname.startsWith("/gestion/minutas") ||
      location.pathname.startsWith("/gestion/series") ||
      location.pathname.startsWith("/gestion/plantillas"),
  );
  const [acuerdosOpen, setAcuerdosOpen] = useState(
    location.pathname.startsWith("/gestion/acuerdos"),
  );
  const [reportesOpen, setReportesOpen] = useState(location.pathname.startsWith("/reportes"));

  const dentroDe = (prefijo: string) => {
    const ruta = location.pathname;
    return ruta === prefijo || ruta.startsWith(`${prefijo}/`);
  };

  const grupoActivo = (...prefijos: string[]) => prefijos.some((prefijo) => dentroDe(prefijo));

  // Auto-expansión inteligente: al entrar directo a una URL hija, abre sus grupos padre.
  useEffect(() => {
    const ruta = location.pathname;
    const enRuta = (prefijo: string) => ruta === prefijo || ruta.startsWith(`${prefijo}/`);

    if (enRuta("/activos") || enRuta("/equipos/remoto") || enRuta("/inventory/transfers")) {
      setInventarioOpen(true);
    }
    if (enRuta("/inventory/transfers")) setTransfersOpen(true);
    if (enRuta("/compras") || enRuta("/consulta-compras") || enRuta("/proveedores")) {
      setComprasOpen(true);
    }
    if (enRuta("/consulta-toners") || enRuta("/toners")) setTonerOpen(true);
    if (enRuta("/mantenimiento")) setMaintenanceOpen(true);
    if (enRuta("/endpoints")) setEndpointsOpen(true);
    if (enRuta("/helpdesk")) setHelpdeskOpen(true);
    if (enRuta("/portal")) setPortalOpen(true);
    if (enRuta("/ai-assistant")) setAiOpen(true);
    if (enRuta("/gestion") || enRuta("/reportes")) setGestionOpen(true);
    if (enRuta("/gestion/minutas") || enRuta("/gestion/series") || enRuta("/gestion/plantillas")) {
      setMinutasOpen(true);
    }
    if (enRuta("/gestion/acuerdos")) setAcuerdosOpen(true);
    if (enRuta("/reportes")) setReportesOpen(true);
  }, [location.pathname]);

  const { data: myQuizzes = [] } = useMyQuizzes();
  const activeQuizCount = myQuizzes.filter(
    (g) => g.status === "published" && !g.myAttempt?.completedAt,
  ).length;

  // Main menu items (without submenus)
  const mainMenuItems: NavItem[] = [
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
      badge: activeQuizCount,
    },
  ];

  // Inventario submenu
  const inventarioItems: NavItem[] = [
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
  const transferItems: NavItem[] = [
    {
      title: "Historial de Transferencias",
      path: "/inventory/transfers",
      icon: History,
      visible: true,
      end: true,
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
  const comprasItems: NavItem[] = [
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
  const tonerItems: NavItem[] = [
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

  // Mantenimiento submenu
  const maintenanceItems: NavItem[] = [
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
  const endpointsItems: NavItem[] = [
    {
      title: "Dashboard",
      path: "/endpoints",
      icon: LayoutDashboard,
      visible: true,
      end: true,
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
  const portalItems: NavItem[] = [
    {
      title: "Inicio",
      path: "/portal",
      icon: LifeBuoy,
      end: true,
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
  const helpdeskItems: NavItem[] = [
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
  const aiItems: NavItem[] = [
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

  // El grupo Gestión agrupa módulos independientes: se muestra si alguno está habilitado
  const mostrarGestion =
    estaHabilitado("minutas") ||
    estaHabilitado("acuerdos") ||
    estaHabilitado("eos") ||
    estaHabilitado("reportes") ||
    estaHabilitado("trivias");

  const hayItemsSistema =
    (isOwner && estaHabilitado("herramientas-owner")) || isAdmin || canViewAudit;

  const esRutaConfiguracion =
    location.pathname === "/configuracion" || location.pathname.startsWith("/configuracion/");

  if (esRutaConfiguracion) {
    const visibleSettingsTabs = getSettingsTabs({ isAdmin, canViewAudit, isOwner }).filter(
      (tab) => tab.show,
    );
    const settingsQuery = searchParams.get("q") ?? "";
    const activeSettingsTab = resolveSettingsTab(
      getSettingsTabFromLocation(searchParams, location.hash),
      visibleSettingsTabs,
    );
    const groupedSettingsTabs = groupSettingsTabs(
      filterSettingsTabs(visibleSettingsTabs, settingsQuery),
    );

    const settingsTabUrl = (tabValue: string) => {
      const next = new URLSearchParams(searchParams);
      next.set("tab", tabValue);
      next.delete("q");
      return `/configuracion?${next.toString()}`;
    };

    const volverAKomanda = () => {
      if (isMobile) setOpenMobile(false);
      if (location.key !== "default") navigate(-1);
      else navigate("/");
    };

    return (
      <Sidebar collapsible="icon">
        <SidebarHeader className="flex-col items-stretch gap-1 border-b border-sidebar-border px-3 py-3 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-1.5">
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={volverAKomanda}
              className="mb-4 flex items-center gap-2 text-xs font-medium text-slate-400 transition-colors hover:text-white group-data-[collapsible=icon]:justify-center"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              <span className="group-data-[collapsible=icon]:hidden">Volver a Komanda</span>
            </button>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={handleToggleSidebar}
                  aria-label={colapsado ? "Expandir menú" : "Colapsar menú"}
                  className="h-7 w-7 min-w-0 shrink-0 rounded-lg p-0 text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"
                >
                  {colapsado ? (
                    <PanelLeftOpen className="h-4 w-4" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">
                {colapsado ? "Expandir menú" : "Colapsar menú"}
              </TooltipContent>
            </Tooltip>
          </div>
          <div className="flex min-w-0 items-center gap-2 group-data-[collapsible=icon]:justify-center">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-400">
              <Settings className="h-4 w-4" />
            </div>
            <span className="truncate text-sm font-semibold tracking-tight text-slate-100 group-data-[collapsible=icon]:hidden">
              Configuración
            </span>
          </div>
        </SidebarHeader>

        <SidebarContent className="gap-0 overflow-hidden">
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden py-2">
            {groupedSettingsTabs.length === 0 ? (
              <p className="px-3 py-4 text-xs text-slate-500">
                Sin resultados para “{settingsQuery}”. Prueba con “checklist”, “email” o
                “usuarios”.
              </p>
            ) : (
              groupedSettingsTabs.map(({ group, tabs: groupTabs }) => (
                <SidebarGroup key={group} className="p-2 py-1">
                  <SidebarGroupLabel className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500 group-data-[collapsible=icon]:hidden">
                    <Link
                      to={settingsTabUrl(groupTabs[0].value)}
                      onClick={handleNavClick}
                      className={
                        groupTabs.some((tab) => tab.value === activeSettingsTab)
                          ? "block w-full text-indigo-300 transition-colors hover:text-indigo-200"
                          : "block w-full transition-colors hover:text-slate-300"
                      }
                    >
                      {group}
                    </Link>
                  </SidebarGroupLabel>
                  <SidebarGroupContent>
                    <SidebarMenu className="gap-0.5">
                      {groupTabs.map((tab) => {
                        const Icon = tab.icon;
                        const active = activeSettingsTab === tab.value;
                        return (
                          <SidebarMenuItem key={tab.value}>
                            <SidebarMenuButton
                              asChild
                              tooltip={tab.hint}
                              className={`h-8 rounded-lg text-[13px] [&>svg]:text-current ${
                                active
                                  ? "bg-indigo-500/10 font-medium text-indigo-400 rounded-lg"
                                  : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                              }`}
                            >
                              <Link
                                to={settingsTabUrl(tab.value)}
                                onClick={handleNavClick}
                                aria-current={active ? "page" : undefined}
                              >
                                <Icon className="h-4 w-4 shrink-0" />
                                <span className="truncate">{tab.label}</span>
                              </Link>
                            </SidebarMenuButton>
                          </SidebarMenuItem>
                        );
                      })}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </SidebarGroup>
              ))
            )}
          </div>
        </SidebarContent>

        <SidebarFooter className="border-t border-sidebar-border p-2">
          <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
            <Avatar className="h-8 w-8 shrink-0 ring-2 ring-indigo-500/20">
              <AvatarImage src={profile?.avatar_url} />
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col overflow-hidden text-[13px] group-data-[collapsible=icon]:hidden">
              <span className="truncate font-medium text-slate-200">{displayName}</span>
              <span className="truncate text-[11px] text-slate-500">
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
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-14 flex-row items-center justify-between gap-1 border-b border-sidebar-border px-3 py-0 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-1.5">
        <Link
          to="/"
          onClick={handleNavClick}
          className="flex min-w-0 items-center gap-2.5 group-data-[collapsible=icon]:hidden"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm shadow-indigo-950/50">
            <LayoutDashboard className="h-4 w-4" />
          </div>
          <div className="flex min-w-0 flex-col">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-sm font-semibold tracking-tight text-slate-100">
                Komanda
              </span>
              <span className="shrink-0 rounded-md border border-indigo-400/20 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-medium leading-none text-indigo-300">V4.17</span>
            </div>
            <span className="truncate text-[11px] leading-tight text-slate-500">
              {subtituloMarca}
            </span>
          </div>
        </Link>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleToggleSidebar}
              aria-label={colapsado ? "Expandir menú" : "Colapsar menú"}
              className="h-7 w-7 min-w-0 shrink-0 rounded-lg p-0 text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"
            >
              {colapsado ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">
            {colapsado ? "Expandir menú" : "Colapsar menú"}
          </TooltipContent>
        </Tooltip>
      </SidebarHeader>

      <SidebarContent className="gap-0 overflow-hidden">
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden py-1">
          <SidebarGroup className="p-2 pt-0">
            <SidebarGroupLabel className={GROUP_LABEL_CLASS}>Operación</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {mainMenuItems
                  .filter((item) => item.visible && item.path !== "/trivias")
                  .map((item) => (
                    <LeafNavItem
                      key={item.path}
                      item={item}
                      pathname={location.pathname}
                      onNavigate={handleNavClick}
                    />
                  ))}

                {/* Help Desk with submenu */}
                {estaHabilitado("helpdesk") && (
                  <CollapsibleMenu
                    title="Help Desk"
                    icon={Headset}
                    open={helpdeskOpen}
                    onOpenChange={setHelpdeskOpen}
                    activo={grupoActivo("/helpdesk")}
                    tooltipActivo={ubicacionTexto}
                  >
                    <SidebarMenuSub className={SUB_MENU_CLASS}>
                      {helpdeskItems
                        .filter((item) => !item.adminOnly || isAdmin)
                        .map((item) => (
                          <SubNavItem
                            key={item.path}
                            item={item}
                            pathname={location.pathname}
                            onNavigate={handleNavClick}
                          />
                        ))}
                    </SidebarMenuSub>
                  </CollapsibleMenu>
                )}

                {/* Portal de Soporte (todos los usuarios autenticados) */}
                {estaHabilitado("portal") && (
                  <CollapsibleMenu
                    title="Portal de Soporte"
                    icon={LifeBuoy}
                    open={portalOpen}
                    onOpenChange={setPortalOpen}
                    activo={grupoActivo("/portal")}
                    tooltipActivo={ubicacionTexto}
                  >
                    <SidebarMenuSub className={SUB_MENU_CLASS}>
                      {portalItems.map((item) => (
                        <SubNavItem
                          key={item.path}
                          item={item}
                          pathname={location.pathname}
                          onNavigate={handleNavClick}
                        />
                      ))}
                    </SidebarMenuSub>
                  </CollapsibleMenu>
                )}

                {/* Inventario with submenu */}
                {estaHabilitado("inventario") && (
                  <CollapsibleMenu
                    title="Inventario"
                    icon={Package}
                    open={inventarioOpen}
                    onOpenChange={setInventarioOpen}
                    activo={grupoActivo("/activos", "/equipos/remoto", "/inventory/transfers")}
                    tooltipActivo={ubicacionTexto}
                  >
                    <SidebarMenuSub className={SUB_MENU_CLASS}>
                      {inventarioItems
                        .filter((item) => item.visible)
                        .map((item) => (
                          <SubNavItem
                            key={item.path}
                            item={item}
                            pathname={location.pathname}
                            onNavigate={handleNavClick}
                          />
                        ))}
                    </SidebarMenuSub>

                    {/* Transferencias - subgrupo de Inventario */}
                    <Collapsible open={transfersOpen} onOpenChange={setTransfersOpen}>
                      <SidebarMenuSub className={SUB_MENU_CLASS}>
                        <SubGroupTrigger
                          item={{
                            title: "Transferencias",
                            path: "/inventory/transfers",
                            icon: ArrowLeftRight,
                          }}
                          open={transfersOpen}
                          onNavigate={handleNavClick}
                          activo={grupoActivo("/inventory/transfers")}
                        />
                      </SidebarMenuSub>
                      <CollapsibleContent>
                        <SidebarMenuSub className={SUB_MENU_CLASS}>
                          {transferItems
                            .filter((item) => item.visible)
                            .map((item) => (
                              <SubNavItem
                                key={item.path}
                                item={item}
                                pathname={location.pathname}
                                onNavigate={handleNavClick}
                              />
                            ))}
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </Collapsible>
                  </CollapsibleMenu>
                )}

                {/* Compras with submenu */}
                {estaHabilitado("compras") && (
                  <CollapsibleMenu
                    title="Compras"
                    icon={ShoppingCart}
                    open={comprasOpen}
                    onOpenChange={setComprasOpen}
                    activo={grupoActivo("/compras", "/consulta-compras", "/proveedores")}
                    tooltipActivo={ubicacionTexto}
                  >
                    <SidebarMenuSub className={SUB_MENU_CLASS}>
                      {comprasItems
                        .filter((item) => item.visible)
                        .map((item) => (
                          <SubNavItem
                            key={item.path}
                            item={item}
                            pathname={location.pathname}
                            onNavigate={handleNavClick}
                          />
                        ))}
                    </SidebarMenuSub>
                  </CollapsibleMenu>
                )}

                {/* Tóner with submenu */}
                {estaHabilitado("toner") && (
                  <CollapsibleMenu
                    title="Tóner"
                    icon={Printer}
                    open={tonerOpen}
                    onOpenChange={setTonerOpen}
                    activo={grupoActivo("/consulta-toners", "/toners")}
                    tooltipActivo={ubicacionTexto}
                  >
                    <SidebarMenuSub className={SUB_MENU_CLASS}>
                      {tonerItems
                        .filter((item) => item.visible)
                        .map((item) => (
                          <SubNavItem
                            key={item.path}
                            item={item}
                            pathname={location.pathname}
                            onNavigate={handleNavClick}
                          />
                        ))}
                    </SidebarMenuSub>
                  </CollapsibleMenu>
                )}

                {/* Facturas - solo admin */}
                {isAdmin && estaHabilitado("facturas") && (
                  <LeafNavItem
                    item={{ title: "Facturas", path: "/facturas", icon: FileText }}
                    pathname={location.pathname}
                    onNavigate={handleNavClick}
                  />
                )}

                {/* Mantenimiento with submenu */}
                {estaHabilitado("mantenimiento") && (
                  <CollapsibleMenu
                    title="Mantenimiento"
                    icon={Wrench}
                    open={maintenanceOpen}
                    onOpenChange={setMaintenanceOpen}
                    activo={grupoActivo("/mantenimiento")}
                    tooltipActivo={ubicacionTexto}
                  >
                    <SidebarMenuSub className={SUB_MENU_CLASS}>
                      {maintenanceItems
                        .filter((item) => item.visible)
                        .map((item) => (
                          <SubNavItem
                            key={item.path}
                            item={item}
                            pathname={location.pathname}
                            onNavigate={handleNavClick}
                          />
                        ))}
                    </SidebarMenuSub>
                  </CollapsibleMenu>
                )}

                {/* Gestión de Endpoints with submenu */}
                {estaHabilitado("endpoints") && (
                  <CollapsibleMenu
                    title="Endpoints"
                    icon={Monitor}
                    open={endpointsOpen}
                    onOpenChange={setEndpointsOpen}
                    activo={grupoActivo("/endpoints")}
                    tooltipActivo={ubicacionTexto}
                  >
                    <SidebarMenuSub className={SUB_MENU_CLASS}>
                      {endpointsItems
                        .filter((item) => item.visible)
                        .map((item) => (
                          <SubNavItem
                            key={item.path}
                            item={item}
                            pathname={location.pathname}
                            onNavigate={handleNavClick}
                          />
                        ))}
                    </SidebarMenuSub>
                  </CollapsibleMenu>
                )}

                {/* Trivias */}
                {mainMenuItems
                  .filter((item) => item.visible && item.path === "/trivias")
                  .map((item) => (
                    <LeafNavItem
                      key={item.path}
                      item={item}
                      pathname={location.pathname}
                      onNavigate={handleNavClick}
                    />
                  ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup className="p-2 pt-0">
            <SidebarGroupLabel className={GROUP_LABEL_CLASS}>Gestión &amp; IA</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {/* AI Assistant */}
                {estaHabilitado("asistente-ia") && (
                  <CollapsibleMenu
                    title="Asistente IA"
                    icon={Bot}
                    open={aiOpen}
                    onOpenChange={setAiOpen}
                    activo={grupoActivo("/ai-assistant")}
                    tooltipActivo={ubicacionTexto}
                  >
                    <SidebarMenuSub className={SUB_MENU_CLASS}>
                      {aiItems
                        .filter((item) => !item.adminOnly || isAdmin)
                        .map((item) => (
                          <SubNavItem
                            key={item.path}
                            item={item}
                            pathname={location.pathname}
                            onNavigate={handleNavClick}
                          />
                        ))}
                    </SidebarMenuSub>
                  </CollapsibleMenu>
                )}

                {/* Gestión with nested groups */}
                {mostrarGestion && (
                  <CollapsibleMenu
                    title="Gestión"
                    icon={ClipboardList}
                    open={gestionOpen}
                    onOpenChange={setGestionOpen}
                    activo={grupoActivo("/gestion", "/reportes")}
                    tooltipActivo={ubicacionTexto}
                  >
                    {/* Trivias y Encuestas - solo admin */}
                    {isAdmin && estaHabilitado("trivias") && (
                      <SidebarMenuSub className={SUB_MENU_CLASS}>
                        <SubNavItem
                          item={{
                            title: "Trivias y Encuestas",
                            path: "/gestion/trivias",
                            icon: Gamepad2,
                          }}
                          pathname={location.pathname}
                          onNavigate={handleNavClick}
                        />
                      </SidebarMenuSub>
                    )}

                    {/* Minutas group */}
                    {estaHabilitado("minutas") && (
                      <Collapsible open={minutasOpen} onOpenChange={setMinutasOpen}>
                        <SidebarMenuSub className={SUB_MENU_CLASS}>
                          <SubGroupTrigger
                            item={{
                              title: "Minutas",
                              path: "/gestion/minutas",
                              icon: ClipboardList,
                            }}
                            open={minutasOpen}
                            onNavigate={handleNavClick}
                            activo={grupoActivo(
                              "/gestion/minutas",
                              "/gestion/series",
                              "/gestion/plantillas",
                            )}
                          />
                        </SidebarMenuSub>
                        <CollapsibleContent>
                          <SidebarMenuSub className={SUB_MENU_CLASS}>
                            <SubNavItem
                              item={{
                                title: "Nueva Minuta",
                                path: "/gestion/minutas/nueva",
                                icon: FileSpreadsheet,
                              }}
                              pathname={location.pathname}
                              onNavigate={handleNavClick}
                            />
                            <SubNavItem
                              item={{
                                title: "Series",
                                path: "/gestion/series",
                                icon: FolderOpen,
                              }}
                              pathname={location.pathname}
                              onNavigate={handleNavClick}
                            />
                            <SubNavItem
                              item={{
                                title: "Plantillas",
                                path: "/gestion/plantillas",
                                icon: FileText,
                              }}
                              pathname={location.pathname}
                              onNavigate={handleNavClick}
                            />
                          </SidebarMenuSub>
                        </CollapsibleContent>
                      </Collapsible>
                    )}

                    {/* Acuerdos y Seguimiento group */}
                    {estaHabilitado("acuerdos") && (
                      <Collapsible open={acuerdosOpen} onOpenChange={setAcuerdosOpen}>
                        <SidebarMenuSub className={SUB_MENU_CLASS}>
                          <SubGroupTrigger
                            item={{
                              title: "Acuerdos y Seguimiento",
                              path: "/gestion/acuerdos",
                              icon: Handshake,
                            }}
                            open={acuerdosOpen}
                            onNavigate={handleNavClick}
                            activo={grupoActivo("/gestion/acuerdos")}
                          />
                        </SidebarMenuSub>
                        <CollapsibleContent>
                          <div className="ml-3.5">
                            <SidebarMenuSub className={SUB_MENU_CLASS}>
                              <SubNavItem
                                item={{
                                  title: "Dashboard",
                                  path: "/gestion/acuerdos/dashboard",
                                  icon: BarChart4,
                                }}
                                pathname={location.pathname}
                                onNavigate={handleNavClick}
                              />
                              <SubNavItem
                                item={{
                                  title: "Nuevo Acuerdo",
                                  path: "/gestion/acuerdos/nuevo",
                                  icon: PlusCircle,
                                }}
                                pathname={location.pathname}
                                onNavigate={handleNavClick}
                              />
                              <SubNavItem
                                item={{
                                  title: "Cumplimiento x Minuta",
                                  path: "/gestion/acuerdos/cumplimiento-minutas",
                                  icon: FileText,
                                }}
                                pathname={location.pathname}
                                onNavigate={handleNavClick}
                              />
                            </SidebarMenuSub>
                          </div>
                        </CollapsibleContent>
                      </Collapsible>
                    )}

                    {/* EOS: enlace directo; la navegación interna vive en EosTabs. */}
                    {estaHabilitado("eos") && (
                      <SidebarMenuSub className={SUB_MENU_CLASS}>
                        <SubNavItem
                          item={{
                            title: "EOS (Interno)",
                            path: "/gestion/eos",
                            icon: Target,
                          }}
                          pathname={location.pathname}
                          onNavigate={handleNavClick}
                        />
                      </SidebarMenuSub>
                    )}

                    {/* Reportes de Actividad group */}
                    {(isAdmin || isTechnician) && estaHabilitado("reportes") && (
                      <Collapsible open={reportesOpen} onOpenChange={setReportesOpen}>
                        <SidebarMenuSub className={SUB_MENU_CLASS}>
                          <SubGroupTrigger
                            item={{
                              title: "Reportes de Actividad",
                              path: "/reportes",
                              icon: ClipboardCheck,
                            }}
                            open={reportesOpen}
                            onNavigate={handleNavClick}
                            activo={grupoActivo("/reportes")}
                          />
                        </SidebarMenuSub>
                        <CollapsibleContent>
                          <div className="ml-3.5">
                            <SidebarMenuSub className={SUB_MENU_CLASS}>
                              <SubNavItem
                                item={{
                                  title: "Consultar Reportes",
                                  path: "/reportes",
                                  icon: ClipboardCheck,
                                  end: true,
                                }}
                                pathname={location.pathname}
                                onNavigate={handleNavClick}
                              />
                              <SubNavItem
                                item={{
                                  title: "Nuevo Reporte",
                                  path: "/reportes/editar",
                                  icon: PlusCircle,
                                }}
                                pathname={location.pathname}
                                onNavigate={handleNavClick}
                              />
                              <SubNavItem
                                item={{
                                  title: "Informe Semanal",
                                  path: "/reportes/semanales",
                                  icon: Calendar,
                                }}
                                pathname={location.pathname}
                                onNavigate={handleNavClick}
                              />
                            </SidebarMenuSub>
                          </div>
                        </CollapsibleContent>
                      </Collapsible>
                    )}
                  </CollapsibleMenu>
                )}

                {/* Gestión de servicios (suscripciones, dominios, licencias).
                    Las secciones del módulo viven en su propia barra interna. */}
                {estaHabilitado("servicios") && (
                  <LeafNavItem
                    item={{ title: "Servicios", path: "/servicios", icon: CreditCard }}
                    pathname={location.pathname}
                    onNavigate={handleNavClick}
                  />
                )}

                {/* Bóveda - solo admin */}
                {isAdmin && estaHabilitado("boveda") && (
                  <LeafNavItem
                    item={{ title: "Bóveda", path: "/boveda", icon: KeyRound }}
                    pathname={location.pathname}
                    onNavigate={handleNavClick}
                  />
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </div>

        {hayItemsSistema && (
          <SidebarGroup className="mt-auto shrink-0 border-t border-sidebar-border p-2">
            <SidebarGroupLabel className={GROUP_LABEL_CLASS}>Sistema</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {/* Monitoreo de latencia (OpenTelemetry) - exclusivo del rol owner. */}
                {isOwner && estaHabilitado("herramientas-owner") && (
                  <LeafNavItem
                    item={{
                      title: "Monitoreo de latencia",
                      path: "/monitoreo",
                      icon: Activity,
                    }}
                    pathname={location.pathname}
                    onNavigate={handleNavClick}
                  />
                )}

                {/* AI Playground - exclusivo del rol owner (propietario funcional). */}
                {isOwner && estaHabilitado("herramientas-owner") && (
                  <LeafNavItem
                    item={{ title: "AI Playground", path: "/ai-playground", icon: Sparkles }}
                    pathname={location.pathname}
                    onNavigate={handleNavClick}
                  />
                )}

                {/* Configuración - solo para admins o auditoría */}
                {(isAdmin || canViewAudit) && (
                  <LeafNavItem
                    item={{ title: "Configuración", path: "/configuracion", icon: Settings }}
                    pathname={location.pathname}
                    onNavigate={handleNavClick}
                  />
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2">
        <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
          <Avatar className="h-8 w-8 shrink-0 ring-2 ring-indigo-500/20">
            <AvatarImage src={profile?.avatar_url} />
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col overflow-hidden text-[13px] group-data-[collapsible=icon]:hidden">
            <span className="truncate font-medium text-slate-200">{displayName}</span>
            <span className="truncate text-[11px] text-slate-500">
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
