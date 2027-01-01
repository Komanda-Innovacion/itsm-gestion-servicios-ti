import type { LucideIcon } from "lucide-react";
import {
  Bot,
  Brain,
  Building2,
  ClipboardList,
  Headset,
  LayoutGrid,
  LifeBuoy,
  Mail,
  Monitor,
  Shield,
  Truck,
  Users,
  Wrench,
} from "lucide-react";

export const DEFAULT_SETTINGS_TAB = "platform-identity";

export const SETTINGS_GROUP_ORDER = [
  "General",
  "Operaciones y Help Desk",
  "Catálogos y Facturación",
  "Inteligencia Artificial",
  "Seguridad y Auditoría",
] as const;

export type SettingsGroup = (typeof SETTINGS_GROUP_ORDER)[number];

export type SettingsTab = {
  value: string;
  label: string;
  icon: LucideIcon;
  show: boolean;
  hint: string;
  group: SettingsGroup;
};

export type SettingsAccess = {
  isAdmin: boolean;
  canViewAudit: boolean;
  isOwner: boolean;
};

// owner = admin + AI Playground: las pestañas repiten la matriz de isAdmin;
// las restricciones sensibles a owner (roles de usuario) se aplican en Settings.
export const getSettingsTabs = ({
  isAdmin,
  canViewAudit,
  isOwner,
}: SettingsAccess): SettingsTab[] => [
  {
    value: "platform-identity",
    label: "Identidad de la plataforma",
    icon: Building2,
    show: isAdmin,
    hint: "Nombre, logotipos y tema predeterminado",
    group: "General",
  },
  {
    value: "modules",
    label: "Módulos",
    icon: LayoutGrid,
    show: isAdmin,
    hint: "Habilitar o deshabilitar módulos del sistema",
    group: "General",
  },
  {
    value: "ticket-emails",
    label: "Correos de tickets",
    icon: Mail,
    show: isAdmin,
    hint: "Recepción, respuesta y cierre",
    group: "Operaciones y Help Desk",
  },
  {
    value: "equipment",
    label: "Tipos de Equipo",
    icon: Monitor,
    show: isAdmin || canViewAudit,
    hint: "Catálogo de equipos",
    group: "Catálogos y Facturación",
  },
  {
    value: "business",
    label: "Unidades de Negocio",
    icon: Building2,
    show: isAdmin || canViewAudit,
    hint: "Organización",
    group: "Catálogos y Facturación",
  },
  {
    value: "supplier",
    label: "Proveedores",
    icon: Truck,
    show: isAdmin || canViewAudit,
    hint: "Directorio",
    group: "Catálogos y Facturación",
  },
  {
    value: "maintenance",
    label: "Mantenimiento",
    icon: Wrench,
    show: isAdmin,
    hint: "Plantillas",
    group: "Catálogos y Facturación",
  },
  {
    value: "activity-reports",
    label: "Plantillas diarias",
    icon: ClipboardList,
    show: isAdmin,
    hint: "Checklist del reporte diario",
    group: "Catálogos y Facturación",
  },
  {
    value: "users",
    label: "Usuarios",
    icon: Users,
    show: isAdmin || canViewAudit || isOwner,
    hint: "Roles y accesos",
    group: "General",
  },
  {
    value: "helpdesk",
    label: "Help Desk",
    icon: Headset,
    show: isAdmin || canViewAudit,
    hint: "Categorías y clientes",
    group: "Operaciones y Help Desk",
  },
  {
    value: "facturas",
    label: "Facturas",
    icon: Mail,
    show: isAdmin,
    hint: "Destinatarios email",
    group: "Catálogos y Facturación",
  },
  {
    value: "weekly-summary",
    label: "Resumen ITSM email",
    icon: ClipboardList,
    show: isAdmin,
    hint: "Semanal (lunes) y mensual (día 1), 07:00",
    group: "Operaciones y Help Desk",
  },
  {
    value: "ai-providers",
    label: "Proveedores IA",
    icon: Bot,
    show: isAdmin,
    hint: "OpenAI, Anthropic y OpenRouter: claves y modelos",
    group: "Inteligencia Artificial",
  },
  {
    value: "ai-classification",
    label: "Clasificación IA",
    icon: Brain,
    show: isAdmin,
    hint: "Precisión del modelo",
    group: "Inteligencia Artificial",
  },
  {
    value: "portal-analytics",
    label: "Portal de Soporte",
    icon: LifeBuoy,
    show: isAdmin,
    hint: "Analítica del autoservicio",
    group: "Operaciones y Help Desk",
  },
  {
    value: "login-history",
    label: "Historial de Acceso",
    icon: Shield,
    show: isAdmin,
    hint: "Últimos 100 accesos",
    group: "Seguridad y Auditoría",
  },
  {
    value: "audit",
    label: "Auditoría",
    icon: Shield,
    show: canViewAudit,
    hint: "Eventos del sistema",
    group: "Seguridad y Auditoría",
  },
];

export const filterSettingsTabs = (tabs: SettingsTab[], search: string) => {
  const term = search.trim().toLowerCase();
  if (!term) return tabs;
  return tabs.filter(
    (tab) =>
      tab.label.toLowerCase().includes(term) ||
      tab.hint.toLowerCase().includes(term) ||
      tab.group.toLowerCase().includes(term),
  );
};

export const groupSettingsTabs = (tabs: SettingsTab[]) =>
  SETTINGS_GROUP_ORDER.map((group) => ({
    group,
    tabs: tabs.filter((tab) => tab.group === group),
  })).filter((item) => item.tabs.length > 0);

export const getSettingsTabFromLocation = (
  searchParams: URLSearchParams,
  hash = "",
) => {
  const hashValue = hash.replace(/^#\/?/, "").split(/[/?]/)[0];
  const raw = (
    searchParams.get("tab") ??
    searchParams.get("seccion") ??
    searchParams.get("section") ??
    (hashValue ? decodeURIComponent(hashValue) : "")
  ).trim();
  return raw || DEFAULT_SETTINGS_TAB;
};

export const resolveSettingsTab = (requested: string, tabs: SettingsTab[]) => {
  if (tabs.some((tab) => tab.value === requested)) return requested;
  if (tabs.some((tab) => tab.value === DEFAULT_SETTINGS_TAB)) return DEFAULT_SETTINGS_TAB;
  return tabs[0]?.value ?? DEFAULT_SETTINGS_TAB;
};
