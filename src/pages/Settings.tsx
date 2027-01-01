import React, { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Settings as SettingsIcon,
  Save,
  Plus,
  Trash2,
  Edit,
  Check,
  X,
  User,
  UserPlus,
  History,
  Key,
  Monitor,
  Building2,
  Truck,
  Wrench,
  Users,
  Headset,
  Shield,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Mail,
  Brain,
  ClipboardList,
  Search,
  LifeBuoy,
  BarChart3,
  Bot,
  LayoutGrid,
} from "lucide-react";
import { Link } from "react-router-dom";
import "@/components/intelligence-dashboard/intelligence.css";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { TicketCategoriesSettings } from "@/components/helpdesk/settings/TicketCategoriesSettings";
import { HelpdeskClientsSettings } from "@/components/helpdesk/settings/HelpdeskClientsSettings";
import {
  PolicyPlansManagement,
  AccountsManagement,
  BranchesManagement,
  PoliciesManagement,
  ContactsManagement,
} from "@/components/helpdesk/settings/b2b";
import { MaintenanceChecklistSettings } from "@/components/settings/MaintenanceChecklistSettings";
import { ActivityReportChecklistSettings } from "@/components/settings/ActivityReportChecklistSettings";
import { CategoryAccuracyDashboard } from "@/components/settings/CategoryAccuracyDashboard";
import AuditSettingsView from "@/components/settings/AuditSettingsView";
import { SupplierSettings } from "@/components/settings/SupplierSettings";
import { WeeklySummarySettings } from "@/components/settings/WeeklySummarySettings";
import { PlatformIdentitySettings } from "@/components/settings/PlatformIdentitySettings";
import { AiProvidersSettings } from "@/components/settings/AiProvidersSettings";
import { ModulesSettings } from "@/components/settings/ModulesSettings";
import { TicketEmailSettings } from "@/components/settings/TicketEmailSettings";
import {
  prepareOptimistic,
  prependListItem,
  removeListItem,
  restoreQueries,
  updateListItem,
} from "@/lib/optimisticUpdate";

const EQUIPMENT_TYPES_QUERY_KEY = ["equipmentTypes"];
const BUSINESS_UNITS_QUERY_KEY = ["businessUnits"];
const USERS_QUERY_KEY = ["users"];

type ConfigItem = { id: string; name: string } & Record<string, unknown>;
type UserRecord = { id: string } & Record<string, unknown>;

// Form validation schema
const configItemSchema = z.object({
  name: z.string().min(1, { message: "El nombre es requerido" }),
});

const userSchema = z.object({
  role: z.string().min(1, { message: "El rol es requerido" }),
  is_active: z.boolean().default(true),
  username: z.string().email({ message: "Email inválido" }).optional().or(z.literal("")),
});

const registerUserSchema = z.object({
  email: z.string().email({ message: "Email inválido" }),
  password: z.string().optional(),
  full_name: z.string().min(1, { message: "El nombre completo es requerido" }),
  role: z.string().min(1, { message: "El rol es requerido" }),
});

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, { message: "La contraseña actual es requerida" }),
    newPassword: z
      .string()
      .min(6, { message: "La nueva contraseña debe tener al menos 6 caracteres" }),
    confirmPassword: z.string().min(6, { message: "Debe confirmar la contraseña" }),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

const destinatarioSchema = z.object({
  email: z.string().email({ message: "Email inválido" }),
  nombre: z.string().min(1, { message: "El nombre es requerido" }),
});

type ConfigItemFormValues = z.infer<typeof configItemSchema>;
type UserFormValues = z.infer<typeof userSchema>;
type RegisterUserFormValues = z.infer<typeof registerUserSchema>;
type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

// Fetch functions for data
const fetchEquipmentTypes = async () => {
  const { data, error } = await supabase.from("equipment_types").select("*").order("name");

  if (error) throw error;
  return data;
};

const fetchBusinessUnits = async () => {
  const { data, error } = await supabase.from("business_units").select("*").order("name");

  if (error) throw error;
  return data;
};

const fetchUsers = async () => {
  const { data, error } = await supabase.from("profiles").select("*").order("full_name");

  if (error) throw error;
  return data || [];
};

const fetchLoginHistory = async () => {
  const { data, error } = await supabase
    .from("login_history")
    .select("*")
    .order("login_time", { ascending: false })
    .limit(100);

  if (error) throw error;
  return data || [];
};

// Tab configuration — Reportes Diarios y Resumen semanal son módulos distintos y se mantienen separados
// owner = admin + AI Playground: las pestañas repiten la matriz de isAdmin;
// las restricciones sensibles a owner (roles de usuario) se aplican más abajo.
const getTabConfig = (isAdmin: boolean, canViewAudit: boolean, isOwner: boolean) => [
  {
    value: "platform-identity",
    label: "Identidad de la plataforma",
    icon: Building2,
    show: isAdmin,
    hint: "Nombre, logotipos y tema predeterminado",
  },
  {
    value: "modules",
    label: "Módulos",
    icon: LayoutGrid,
    show: isAdmin,
    hint: "Habilitar o deshabilitar módulos del sistema",
  },
  {
    value: "ticket-emails",
    label: "Correos de tickets",
    icon: Mail,
    show: isAdmin,
    hint: "Recepción, respuesta y cierre",
  },
  {
    value: "equipment",
    label: "Tipos de Equipo",
    icon: Monitor,
    show: isAdmin || canViewAudit,
    hint: "Catálogo de equipos",
  },
  {
    value: "business",
    label: "Unidades de Negocio",
    icon: Building2,
    show: isAdmin || canViewAudit,
    hint: "Organización",
  },
  {
    value: "supplier",
    label: "Proveedores",
    icon: Truck,
    show: isAdmin || canViewAudit,
    hint: "Directorio",
  },
  { value: "maintenance", label: "Mantenimiento", icon: Wrench, show: isAdmin, hint: "Plantillas" },
  {
    value: "activity-reports",
    label: "Plantillas diarias",
    icon: ClipboardList,
    show: isAdmin,
    hint: "Checklist del reporte diario",
  },
  {
    value: "users",
    label: "Usuarios",
    icon: Users,
    show: isAdmin || canViewAudit || isOwner,
    hint: "Roles y accesos",
  },
  {
    value: "helpdesk",
    label: "Help Desk",
    icon: Headset,
    show: isAdmin || canViewAudit,
    hint: "Categorías y clientes",
  },
  { value: "facturas", label: "Facturas", icon: Mail, show: isAdmin, hint: "Destinatarios email" },
  {
    value: "weekly-summary",
    label: "Resumen ITSM email",
    icon: ClipboardList,
    show: isAdmin,
    hint: "Semanal (lunes) y mensual (día 1), 07:00",
  },
  {
    value: "ai-providers",
    label: "Proveedores IA",
    icon: Bot,
    show: isAdmin,
    hint: "OpenAI, Anthropic y OpenRouter: claves y modelos",
  },
  {
    value: "ai-classification",
    label: "Clasificación IA",
    icon: Brain,
    show: isAdmin,
    hint: "Precisión del modelo",
  },
  {
    value: "portal-analytics",
    label: "Portal de Soporte",
    icon: LifeBuoy,
    show: isAdmin,
    hint: "Analítica del autoservicio",
  },
  {
    value: "login-history",
    label: "Historial de Acceso",
    icon: Shield,
    show: isAdmin,
    hint: "Últimos 100 accesos",
  },
  {
    value: "audit",
    label: "Auditoría",
    icon: Shield,
    show: canViewAudit,
    hint: "Eventos del sistema",
  },
];

const TAB_GROUP_ORDER = [
  "General",
  "Operaciones y Help Desk",
  "Catálogos y Facturación",
  "Inteligencia Artificial",
  "Seguridad y Auditoría",
] as const;

const TAB_GROUPS: Record<string, (typeof TAB_GROUP_ORDER)[number]> = {
  "platform-identity": "General",
  modules: "General",
  users: "General",
  helpdesk: "Operaciones y Help Desk",
  "ticket-emails": "Operaciones y Help Desk",
  "weekly-summary": "Operaciones y Help Desk",
  "portal-analytics": "Operaciones y Help Desk",
  equipment: "Catálogos y Facturación",
  business: "Catálogos y Facturación",
  supplier: "Catálogos y Facturación",
  facturas: "Catálogos y Facturación",
  maintenance: "Catálogos y Facturación",
  "activity-reports": "Catálogos y Facturación",
  "ai-providers": "Inteligencia Artificial",
  "ai-classification": "Inteligencia Artificial",
  "login-history": "Seguridad y Auditoría",
  audit: "Seguridad y Auditoría",
};

const PRIMARY_BUTTON_CLASS = "bg-indigo-600 text-white hover:bg-indigo-500";
const INDIGO_SWITCH_CLASS = "data-[state=checked]:bg-indigo-600";
const DEFAULT_SETTINGS_TAB = "platform-identity";

const getInitialSettingsTab = () => {
  if (typeof window === "undefined") return DEFAULT_SETTINGS_TAB;
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash.replace(/^#\/?/, "").split(/[/?]/)[0];
  const candidate = (
    params.get("tab") ??
    params.get("seccion") ??
    params.get("section") ??
    decodeURIComponent(hash)
  ).trim();
  return candidate || DEFAULT_SETTINGS_TAB;
};

// Loading skeleton component
const TableSkeleton = ({ columns = 3, rows = 5 }: { columns?: number; rows?: number }) => (
  <div className="space-y-2">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex gap-4">
        {Array.from({ length: columns }).map((_, j) => (
          <Skeleton key={j} className="h-10 flex-1" />
        ))}
      </div>
    ))}
  </div>
);

const Settings: React.FC = () => {
  const [activeTab, setActiveTab] = useState(getInitialSettingsTab);
  const [settingsSearch, setSettingsSearch] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [registerUserOpen, setRegisterUserOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [selectedUserForPasswordChange, setSelectedUserForPasswordChange] = useState<any>(null);
  const queryClient = useQueryClient();
  const { isAdmin, isOwner, isAuditor, canViewAudit, canManageUsers, user: authUser } = useAuth();
  const { toast } = useToast();

  const equipmentForm = useForm<ConfigItemFormValues>({
    resolver: zodResolver(configItemSchema),
    defaultValues: { name: "" },
  });

  const businessForm = useForm<ConfigItemFormValues>({
    resolver: zodResolver(configItemSchema),
    defaultValues: { name: "" },
  });

  const userForm = useForm<UserFormValues>({
    resolver: zodResolver(userSchema),
    defaultValues: { role: "tecnico", is_active: true },
  });

  const registerUserForm = useForm<RegisterUserFormValues>({
    resolver: zodResolver(registerUserSchema),
    defaultValues: { email: "", password: "", full_name: "", role: "tecnico" },
  });

  const changePasswordForm = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  const addForm = useForm<z.infer<typeof destinatarioSchema>>({
    resolver: zodResolver(destinatarioSchema),
    defaultValues: { email: "", nombre: "" },
  });

  const [destinatarios, setDestinatarios] = useState<any[]>([]);
  const [isLoadingDestinatarios, setIsLoadingDestinatarios] = useState(false);
  const [isAddingDestinatario, setIsAddingDestinatario] = useState(false);
  const [isToggling, setIsToggling] = useState<Record<string, boolean>>({});
  const [isDeleting, setIsDeleting] = useState<Record<string, boolean>>({});

  // Fetch destinatarios
  useEffect(() => {
    const fetchDestinatarios = async () => {
      setIsLoadingDestinatarios(true);
      const { data, error } = await (supabase as any)
        .from("factura_email_destinatarios")
        .select("*")
        .order("created_at", { ascending: false });

      if (!error && data) {
        setDestinatarios(data);
      }
      setIsLoadingDestinatarios(false);
    };

    if (isAdmin) {
      fetchDestinatarios();
    }
  }, [isAdmin]);

  const handleAddDestinatario = async (data: z.infer<typeof destinatarioSchema>) => {
    setIsAddingDestinatario(true);
    const { error } = await (supabase as any)
      .from("factura_email_destinatarios")
      .insert({ email: data.email, nombre: data.nombre, activo: true });

    if (!error) {
      toast({
        title: "Destinatario agregado",
        description: "El destinatario ha sido agregado correctamente.",
      });
      const { data: newData } = await (supabase as any)
        .from("factura_email_destinatarios")
        .select("*")
        .order("created_at", { ascending: false });
      if (newData) setDestinatarios(newData);
      addForm.reset();
    } else {
      toast({
        title: "Error",
        description: "No se pudo agregar el destinatario.",
        variant: "destructive",
      });
    }
    setIsAddingDestinatario(false);
  };

  const handleToggleActivo = async (dest: any) => {
    setIsToggling((prev) => ({ ...prev, [dest.id]: true }));
    const { error } = await (supabase as any)
      .from("factura_email_destinatarios")
      .update({ activo: !dest.activo })
      .eq("id", dest.id);

    if (!error) {
      setDestinatarios((prev) =>
        prev.map((d) => (d.id === dest.id ? { ...d, activo: !d.activo } : d)),
      );
      toast({ title: dest.activo ? "Destinatario desactivado" : "Destinatario activado" });
    }
    setIsToggling((prev) => ({ ...prev, [dest.id]: false }));
  };

  const handleDeleteDestinatario = async (id: string) => {
    setIsDeleting((prev) => ({ ...prev, [id]: true }));
    const { error } = await (supabase as any)
      .from("factura_email_destinatarios")
      .delete()
      .eq("id", id);

    if (!error) {
      setDestinatarios((prev) => prev.filter((d) => d.id !== id));
      toast({ title: "Destinatario eliminado" });
    } else {
      toast({
        title: "Error",
        description: "No se pudo eliminar el destinatario.",
        variant: "destructive",
      });
    }
    setIsDeleting((prev) => ({ ...prev, [id]: false }));
  };

  // Fetch data using React Query
  const { data: equipmentTypes = [], isLoading: isLoadingEquipment } = useQuery({
    queryKey: ["equipmentTypes"],
    queryFn: fetchEquipmentTypes,
    staleTime: 3600000, // 1 hour - datos estáticos
  });

  const { data: businessUnits = [], isLoading: isLoadingBusiness } = useQuery({
    queryKey: ["businessUnits"],
    queryFn: fetchBusinessUnits,
    staleTime: 3600000, // 1 hour - datos estáticos
  });

  const { data: users = [], isLoading: isLoadingUsers } = useQuery({
    queryKey: ["users"],
    queryFn: fetchUsers,
  });

  const { data: loginHistory = [], isLoading: isLoadingLoginHistory } = useQuery({
    queryKey: ["loginHistory"],
    queryFn: fetchLoginHistory,
    enabled: isAdmin,
  });

  // Mutations for CRUD operations
  const createEquipmentMutation = useMutation({
    mutationFn: async (data: ConfigItemFormValues) => {
      const { error } = await supabase.from("equipment_types").insert([{ name: data.name }]);
      if (error) throw error;
      return data;
    },
    onMutate: async (data) => {
      const snapshot = await prepareOptimistic(queryClient, EQUIPMENT_TYPES_QUERY_KEY);
      const tempId = `optimistic-${Date.now()}`;
      prependListItem<ConfigItem>(queryClient, EQUIPMENT_TYPES_QUERY_KEY, {
        id: tempId,
        name: data.name,
      });
      return { snapshot, tempId };
    },
    onSuccess: (_data, _variables, context) => {
      if (context?.tempId) {
        removeListItem<ConfigItem>(queryClient, EQUIPMENT_TYPES_QUERY_KEY, context.tempId);
      }
      queryClient.invalidateQueries({ queryKey: EQUIPMENT_TYPES_QUERY_KEY });
      toast({ description: "Tipo de equipo creado exitosamente." });
      equipmentForm.reset({ name: "" });
    },
    onError: (error, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast({ variant: "destructive", description: `Error: ${error.message}` });
    },
  });

  const updateEquipmentMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: ConfigItemFormValues }) => {
      const { error } = await supabase
        .from("equipment_types")
        .update({ name: data.name })
        .eq("id", id);
      if (error) throw error;
      return data;
    },
    onMutate: async ({ id, data }) => {
      const snapshot = await prepareOptimistic(queryClient, EQUIPMENT_TYPES_QUERY_KEY);
      updateListItem<ConfigItem>(queryClient, EQUIPMENT_TYPES_QUERY_KEY, id, { name: data.name });
      return { snapshot };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: EQUIPMENT_TYPES_QUERY_KEY });
      toast({ description: "Tipo de equipo actualizado." });
      setIsEditing(false);
      setEditingItem(null);
      equipmentForm.reset({ name: "" });
    },
    onError: (error, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast({ variant: "destructive", description: `Error: ${error.message}` });
    },
  });

  const deleteEquipmentMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("equipment_types").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onMutate: async (id) => {
      const snapshot = await prepareOptimistic(queryClient, EQUIPMENT_TYPES_QUERY_KEY);
      removeListItem<ConfigItem>(queryClient, EQUIPMENT_TYPES_QUERY_KEY, id);
      return { snapshot };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: EQUIPMENT_TYPES_QUERY_KEY });
      toast({ description: "Tipo de equipo eliminado." });
    },
    onError: (error, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast({ variant: "destructive", description: `Error: ${error.message}` });
    },
  });

  const createBusinessUnitMutation = useMutation({
    mutationFn: async (data: ConfigItemFormValues) => {
      const { error } = await supabase.from("business_units").insert([{ name: data.name }]);
      if (error) throw error;
      return data;
    },
    onMutate: async (data) => {
      const snapshot = await prepareOptimistic(queryClient, BUSINESS_UNITS_QUERY_KEY);
      const tempId = `optimistic-${Date.now()}`;
      prependListItem<ConfigItem>(queryClient, BUSINESS_UNITS_QUERY_KEY, {
        id: tempId,
        name: data.name,
      });
      return { snapshot, tempId };
    },
    onSuccess: (_data, _variables, context) => {
      if (context?.tempId) {
        removeListItem<ConfigItem>(queryClient, BUSINESS_UNITS_QUERY_KEY, context.tempId);
      }
      queryClient.invalidateQueries({ queryKey: BUSINESS_UNITS_QUERY_KEY });
      toast({ description: "Unidad de negocio creada." });
      businessForm.reset({ name: "" });
    },
    onError: (error, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast({ variant: "destructive", description: `Error: ${error.message}` });
    },
  });

  const updateBusinessUnitMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: ConfigItemFormValues }) => {
      const { error } = await supabase
        .from("business_units")
        .update({ name: data.name })
        .eq("id", id);
      if (error) throw error;
      return data;
    },
    onMutate: async ({ id, data }) => {
      const snapshot = await prepareOptimistic(queryClient, BUSINESS_UNITS_QUERY_KEY);
      updateListItem<ConfigItem>(queryClient, BUSINESS_UNITS_QUERY_KEY, id, { name: data.name });
      return { snapshot };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BUSINESS_UNITS_QUERY_KEY });
      toast({ description: "Unidad de negocio actualizada." });
      setIsEditing(false);
      setEditingItem(null);
      businessForm.reset({ name: "" });
    },
    onError: (error, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast({ variant: "destructive", description: `Error: ${error.message}` });
    },
  });

  const deleteBusinessUnitMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("business_units").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onMutate: async (id) => {
      const snapshot = await prepareOptimistic(queryClient, BUSINESS_UNITS_QUERY_KEY);
      removeListItem<ConfigItem>(queryClient, BUSINESS_UNITS_QUERY_KEY, id);
      return { snapshot };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BUSINESS_UNITS_QUERY_KEY });
      toast({ description: "Unidad de negocio eliminada." });
    },
    onError: (error, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast({ variant: "destructive", description: `Error: ${error.message}` });
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: UserFormValues }) => {
      // Guardas del cliente (la validación definitiva es server-side:
      // trigger profiles_role_guard en la migración add_owner_role).
      if (data.role === "owner" && !isOwner) {
        throw new Error("No autorizado: solo un owner puede asignar el rol owner.");
      }
      // Impedir cambio de rol propio desde la UI (anti-autoasignación).
      const perfilActual = users.find((u: any) => u.id === id);
      if (id === authUser?.id && perfilActual && perfilActual.role !== data.role) {
        throw new Error(
          "No puedes cambiar tu propio rol. Solicita el cambio a otro owner o administrador.",
        );
      }
      // El cambio de email en Supabase Auth exige la Edge Function
      // admin-update-user-email (admin u owner).
      if (
        !canManageUsers &&
        perfilActual &&
        data.username &&
        data.username !== perfilActual.username
      ) {
        throw new Error("No autorizado: solo admin u owner pueden cambiar el email de un usuario.");
      }

      const updates: any = {
        role: data.role,
        is_active: data.is_active,
      };

      // Incluir username (email) si se proporcionó
      if (data.username && data.username.trim()) {
        updates.username = data.username.trim();
      }

      // Actualizar perfil en tabla profiles
      const { error } = await supabase.from("profiles").update(updates).eq("id", id);
      if (error) throw error;

      // Si se cambió el email, actualizar también en Supabase Auth via Edge Function
      if (data.username && data.username.trim()) {
        const { error: fnError } = await supabase.functions.invoke("admin-update-user-email", {
          body: {
            userId: id,
            newEmail: data.username.trim(),
          },
        });

        if (fnError) {
          console.error("Error calling admin-update-user-email function:", fnError);
          // No lanzamos error aquí porque el perfil ya se actualizó
          // Solo logueamos y mostramos aviso
          throw new Error(
            `Perfil actualizado, pero error al actualizar email en Auth: ${fnError.message}`,
          );
        }
      }

      return data;
    },
    onMutate: async ({ id, data }) => {
      const snapshot = await prepareOptimistic(queryClient, USERS_QUERY_KEY);
      updateListItem<UserRecord>(queryClient, USERS_QUERY_KEY, id, {
        role: data.role,
        is_active: data.is_active,
        ...(data.username && data.username.trim() ? { username: data.username.trim() } : {}),
      });
      return { snapshot };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
      toast({ description: "Usuario actualizado." });
      setIsEditing(false);
      setEditingItem(null);
      userForm.reset({ role: "tecnico", is_active: true, username: "" });
    },
    onError: (error, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast({ variant: "destructive", description: `Error: ${error.message}` });
    },
  });

  const registerUserMutation = useMutation({
    mutationFn: async (data: RegisterUserFormValues) => {
      const generatedPassword = data.password || Math.random().toString(36).slice(-10) + "A1!";
      const { data: result, error } = await supabase.functions.invoke("admin-create-user", {
        body: {
          email: data.email,
          password: generatedPassword,
          full_name: data.full_name,
          role: data.role,
        },
      });
      if (error) throw error;
      if ((result as any)?.error) throw new Error((result as any).error);
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      toast({ description: "Usuario registrado." });
      setRegisterUserOpen(false);
      registerUserForm.reset({ email: "", password: "", full_name: "", role: "tecnico" });
    },
    onError: (error) => {
      toast({ variant: "destructive", description: `Error: ${error.message}` });
    },
  });

  const changeUserPasswordMutation = useMutation({
    mutationFn: async ({ userId, newPassword }: { userId: string; newPassword: string }) => {
      const { data, error } = await supabase.functions.invoke("admin-change-password", {
        body: { userId, newPassword },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast({ description: "Contraseña cambiada exitosamente." });
      setChangePasswordOpen(false);
      setSelectedUserForPasswordChange(null);
      changePasswordForm.reset({ newPassword: "", confirmPassword: "" });
    },
    onError: (error) => {
      toast({ variant: "destructive", description: `Error: ${error.message}` });
    },
  });

  const handleEditItem = (item: any, type: string) => {
    setIsEditing(true);
    setEditingItem(item);

    switch (type) {
      case "equipment":
        equipmentForm.reset({ name: item.name });
        break;
      case "business":
        businessForm.reset({ name: item.name });
        break;
      case "user":
        userForm.reset({
          role: item.role || "tecnico",
          is_active: item.is_active ?? true,
          username: item.username || "",
        });
        break;
    }
  };

  const handleReset = (type: string) => {
    setIsEditing(false);
    setEditingItem(null);

    switch (type) {
      case "equipment":
        equipmentForm.reset({ name: "" });
        break;
      case "business":
        businessForm.reset({ name: "" });
        break;
      case "user":
        userForm.reset({ role: "tecnico", is_active: true, username: "" });
        break;
    }
  };

  const handleDeleteItem = (id: string, type: string) => {
    switch (type) {
      case "equipment":
        deleteEquipmentMutation.mutate(id);
        break;
      case "business":
        deleteBusinessUnitMutation.mutate(id);
        break;
    }
  };

  const onSubmitEquipment = (data: ConfigItemFormValues) => {
    if (isEditing && editingItem) {
      updateEquipmentMutation.mutate({ id: editingItem.id, data });
    } else {
      createEquipmentMutation.mutate(data);
    }
  };

  const onSubmitBusiness = (data: ConfigItemFormValues) => {
    if (isEditing && editingItem) {
      updateBusinessUnitMutation.mutate({ id: editingItem.id, data });
    } else {
      createBusinessUnitMutation.mutate(data);
    }
  };

  const onSubmitUser = (data: UserFormValues) => {
    if (editingItem) {
      updateUserMutation.mutate({ id: editingItem.id, data });
    }
  };

  const onSubmitRegisterUser = (data: RegisterUserFormValues) => {
    registerUserMutation.mutate(data);
  };

  const onSubmitChangePassword = (data: ChangePasswordFormValues) => {
    if (selectedUserForPasswordChange) {
      changeUserPasswordMutation.mutate({
        userId: selectedUserForPasswordChange.id,
        newPassword: data.newPassword,
      });
    }
  };

  const handlePasswordChange = (user: any) => {
    setSelectedUserForPasswordChange(user);
    setChangePasswordOpen(true);
  };

  const getUserRoleText = (role: string) => {
    switch (role) {
      case "admin":
        return "Administrador";
      case "owner":
        return "Propietario";
      case "tecnico":
        return "Técnico";
      case "read_only":
        return "Usuario";
      default:
        return role;
    }
  };

  const getRoleBadgeClass = (role: string) => {
    switch (role) {
      case "owner":
        return "border-indigo-500/20 bg-indigo-500/10 text-indigo-300";
      case "admin":
        return "border-violet-500/20 bg-violet-500/10 text-violet-300";
      case "tecnico":
        return "border-white/10 bg-white/[0.05] text-slate-300";
      case "read_only":
        return "border-white/10 bg-transparent text-slate-400";
      default:
        return "border-white/10 bg-white/[0.05] text-slate-300";
    }
  };

  const tabs = getTabConfig(isAdmin, canViewAudit, isOwner);
  const visibleTabs = tabs.filter((tab) => tab.show);
  const filteredTabs = visibleTabs.filter(
    (tab) =>
      settingsSearch.trim() === "" ||
      tab.label.toLowerCase().includes(settingsSearch.toLowerCase()) ||
      (tab.hint ?? "").toLowerCase().includes(settingsSearch.toLowerCase()),
  );
  const groupedTabs = TAB_GROUP_ORDER.map((group) => ({
    group,
    tabs: filteredTabs.filter((tab) => TAB_GROUPS[tab.value] === group),
  })).filter((item) => item.tabs.length > 0);

  // Si la pestaña activa no está visible con el rol actual (p. ej. owner solo
  // ve "Usuarios"), caer a la primera pestaña disponible.
  useEffect(() => {
    if (!visibleTabs.some((tab) => tab.value === activeTab)) {
      setActiveTab(visibleTabs[0]?.value ?? activeTab);
    }
  }, [activeTab, visibleTabs]);

  return (
    <div className="ki-surface relative -m-4 min-h-[calc(100vh-4rem)] space-y-6 bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="type-page-title flex items-center gap-2 text-slate-50">
              <SettingsIcon className="h-6 w-6 text-indigo-400" />
              Configuración
            </h1>
            <Badge
              variant="outline"
              className="border-white/10 bg-white/[0.04] text-slate-300 tabular-nums"
            >
              {visibleTabs.length} secciones
            </Badge>
          </div>
          <p className="type-meta mt-1 text-slate-400">
            Administra los catálogos y configuraciones del sistema
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <Input
            value={settingsSearch}
            onChange={(e) => setSettingsSearch(e.target.value)}
            placeholder="Buscar ajuste..."
            className="h-9 rounded-lg border-white/[0.08] bg-white/[0.03] pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
            aria-label="Buscar ajuste de configuración"
          />
        </div>
      </header>

      {/* Navegación lateral + contenido */}
      <Tabs defaultValue={DEFAULT_SETTINGS_TAB} value={activeTab} onValueChange={setActiveTab}>
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <aside className="min-w-0 lg:col-span-3">
            <nav
              aria-label="Secciones de configuración"
              className="space-y-4 rounded-2xl border border-white/[0.06] bg-[#131722] p-3 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto"
            >
              {groupedTabs.map(({ group, tabs: groupTabs }) => (
                <div key={group} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab(groupTabs[0].value)}
                    title={`Ir a ${groupTabs[0].label}`}
                    className={cn(
                      "block w-full rounded px-2 pb-1 text-left text-[11px] font-semibold uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30",
                      groupTabs.some((tab) => tab.value === activeTab)
                        ? "text-indigo-300"
                        : "text-slate-500 hover:text-slate-300",
                    )}
                  >
                    {group}
                  </button>
                  <div className="space-y-1">
                    {groupTabs.map((tab) => {
                      const Icon = tab.icon;
                      const active = activeTab === tab.value;
                      return (
                        <button
                          key={tab.value}
                          type="button"
                          onClick={() => setActiveTab(tab.value)}
                          title={tab.hint ?? tab.label}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm transition-colors",
                            active
                              ? "border-indigo-500/30 bg-indigo-500/[0.12] text-indigo-200"
                              : "border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200",
                          )}
                        >
                          <Icon
                            className={cn(
                              "h-4 w-4 shrink-0",
                              active ? "text-indigo-300" : "text-slate-500",
                            )}
                          />
                          <span className="truncate">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {settingsSearch.trim() !== "" && filteredTabs.length === 0 && (
                <p className="px-2 py-4 text-xs text-slate-400">
                  Sin resultados para “{settingsSearch}”. Prueba con “checklist”, “email” o
                  “usuarios”.
                </p>
              )}
            </nav>
          </aside>

          <section className="min-w-0 lg:col-span-9">
            <div className="min-w-0 rounded-2xl border border-white/[0.06] bg-[#131722] p-6">
              {isAdmin && (
                <TabsContent value="platform-identity" className="mt-0">
                  <PlatformIdentitySettings />
                </TabsContent>
              )}

              {/* Módulos del sistema - solo admin/owner (RLS: public.is_admin()) */}
              {isAdmin && (
                <TabsContent value="modules" className="mt-0">
                  <ModulesSettings />
                </TabsContent>
              )}

              {/* Correos de tickets - solo admin/owner (RLS: public.is_admin()) */}
              {isAdmin && (
                <TabsContent value="ticket-emails" className="mt-0">
                  <TicketEmailSettings />
                </TabsContent>
              )}

              {/* Equipment Types Tab */}
              <TabsContent value="equipment" className="mt-0">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Monitor className="h-5 w-5 text-muted-foreground" />
                  Tipos de Equipo
                </CardTitle>
                <CardDescription>
                  Gestiona los tipos de equipos disponibles en el sistema
                </CardDescription>
              </div>
              <Dialog>
                <DialogTrigger asChild>
                  <Button size="sm" className="gap-1.5 bg-indigo-600 text-white hover:bg-indigo-500">
                    <Plus className="h-4 w-4" />
                    Nuevo
                  </Button>
                </DialogTrigger>
                <DialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
                  <DialogHeader>
                    <DialogTitle>Nuevo Tipo de Equipo</DialogTitle>
                    <DialogDescription>
                      Agrega un nuevo tipo de equipo al catálogo
                    </DialogDescription>
                  </DialogHeader>
                  <Form {...equipmentForm}>
                    <form
                      onSubmit={equipmentForm.handleSubmit(onSubmitEquipment)}
                      className="space-y-4"
                    >
                      <FormField
                        control={equipmentForm.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Nombre</FormLabel>
                            <FormControl>
                              <Input placeholder="Ej: Laptop, Monitor, Impresora..." {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <DialogFooter>
                        <DialogClose asChild>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleReset("equipment")}
                          >
                            Cancelar
                          </Button>
                        </DialogClose>
                        <Button type="submit" className={PRIMARY_BUTTON_CLASS} disabled={createEquipmentMutation.isPending}>
                          {createEquipmentMutation.isPending ? "Creando..." : "Crear"}
                        </Button>
                      </DialogFooter>
                    </form>
                  </Form>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              {isLoadingEquipment ? (
                <TableSkeleton columns={2} rows={4} />
              ) : (
                <div className="rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nombre</TableHead>
                        <TableHead className="w-[100px] text-right">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {equipmentTypes.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={2} className="h-24 text-center text-muted-foreground">
                            No hay tipos de equipo registrados
                          </TableCell>
                        </TableRow>
                      ) : (
                        equipmentTypes.map((item: any) => (
                          <TableRow key={item.id}>
                            <TableCell className="font-medium">{item.name}</TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1">
                                <TooltipProvider>
                                  <Dialog>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <DialogTrigger asChild>
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8"
                                            onClick={() => handleEditItem(item, "equipment")}
                                          >
                                            <Edit className="h-4 w-4" />
                                          </Button>
                                        </DialogTrigger>
                                      </TooltipTrigger>
                                      <TooltipContent className="ki-portal rounded-lg border-white/10 bg-[#171C2A] text-slate-100 shadow-xl">Editar</TooltipContent>
                                    </Tooltip>
                                    <DialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
                                      <DialogHeader>
                                        <DialogTitle>Editar Tipo de Equipo</DialogTitle>
                                        <DialogDescription>
                                          Modifica el tipo de equipo
                                        </DialogDescription>
                                      </DialogHeader>
                                      <Form {...equipmentForm}>
                                        <form
                                          onSubmit={equipmentForm.handleSubmit(onSubmitEquipment)}
                                          className="space-y-4"
                                        >
                                          <FormField
                                            control={equipmentForm.control}
                                            name="name"
                                            render={({ field }) => (
                                              <FormItem>
                                                <FormLabel>Nombre</FormLabel>
                                                <FormControl>
                                                  <Input {...field} />
                                                </FormControl>
                                                <FormMessage />
                                              </FormItem>
                                            )}
                                          />
                                          <DialogFooter>
                                            <DialogClose asChild>
                                              <Button
                                                type="button"
                                                variant="outline"
                                                onClick={() => handleReset("equipment")}
                                              >
                                                Cancelar
                                              </Button>
                                            </DialogClose>
                                            <Button
                                              type="submit"
                                              disabled={updateEquipmentMutation.isPending}
                                            >
                                              {updateEquipmentMutation.isPending
                                                ? "Guardando..."
                                                : "Guardar"}
                                            </Button>
                                          </DialogFooter>
                                        </form>
                                      </Form>
                                    </DialogContent>
                                  </Dialog>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8 text-destructive hover:text-destructive"
                                        onClick={() => handleDeleteItem(item.id, "equipment")}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent className="ki-portal rounded-lg border-white/10 bg-[#171C2A] text-slate-100 shadow-xl">Eliminar</TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Business Units Tab */}
        <TabsContent value="business" className="mt-0">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Building2 className="h-5 w-5 text-muted-foreground" />
                  Unidades de Negocio
                </CardTitle>
                <CardDescription>
                  Gestiona las unidades de negocio de la organización
                </CardDescription>
              </div>
              <Dialog>
                <DialogTrigger asChild>
                  <Button size="sm" className="gap-1.5 bg-indigo-600 text-white hover:bg-indigo-500">
                    <Plus className="h-4 w-4" />
                    Nueva
                  </Button>
                </DialogTrigger>
                <DialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
                  <DialogHeader>
                    <DialogTitle>Nueva Unidad de Negocio</DialogTitle>
                    <DialogDescription>Agrega una nueva unidad de negocio</DialogDescription>
                  </DialogHeader>
                  <Form {...businessForm}>
                    <form
                      onSubmit={businessForm.handleSubmit(onSubmitBusiness)}
                      className="space-y-4"
                    >
                      <FormField
                        control={businessForm.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Nombre</FormLabel>
                            <FormControl>
                              <Input placeholder="Ej: Ventas, Operaciones, TI..." {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <DialogFooter>
                        <DialogClose asChild>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleReset("business")}
                          >
                            Cancelar
                          </Button>
                        </DialogClose>
                        <Button type="submit" className={PRIMARY_BUTTON_CLASS} disabled={createBusinessUnitMutation.isPending}>
                          {createBusinessUnitMutation.isPending ? "Creando..." : "Crear"}
                        </Button>
                      </DialogFooter>
                    </form>
                  </Form>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              {isLoadingBusiness ? (
                <TableSkeleton columns={2} rows={4} />
              ) : (
                <div className="rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nombre</TableHead>
                        <TableHead className="w-[100px] text-right">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {businessUnits.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={2} className="h-24 text-center text-muted-foreground">
                            No hay unidades de negocio registradas
                          </TableCell>
                        </TableRow>
                      ) : (
                        businessUnits.map((item: any) => (
                          <TableRow key={item.id}>
                            <TableCell className="font-medium">{item.name}</TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1">
                                <TooltipProvider>
                                  <Dialog>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <DialogTrigger asChild>
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8"
                                            onClick={() => handleEditItem(item, "business")}
                                          >
                                            <Edit className="h-4 w-4" />
                                          </Button>
                                        </DialogTrigger>
                                      </TooltipTrigger>
                                      <TooltipContent className="ki-portal rounded-lg border-white/10 bg-[#171C2A] text-slate-100 shadow-xl">Editar</TooltipContent>
                                    </Tooltip>
                                    <DialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
                                      <DialogHeader>
                                        <DialogTitle>Editar Unidad de Negocio</DialogTitle>
                                        <DialogDescription>
                                          Modifica la unidad de negocio
                                        </DialogDescription>
                                      </DialogHeader>
                                      <Form {...businessForm}>
                                        <form
                                          onSubmit={businessForm.handleSubmit(onSubmitBusiness)}
                                          className="space-y-4"
                                        >
                                          <FormField
                                            control={businessForm.control}
                                            name="name"
                                            render={({ field }) => (
                                              <FormItem>
                                                <FormLabel>Nombre</FormLabel>
                                                <FormControl>
                                                  <Input {...field} />
                                                </FormControl>
                                                <FormMessage />
                                              </FormItem>
                                            )}
                                          />
                                          <DialogFooter>
                                            <DialogClose asChild>
                                              <Button
                                                type="button"
                                                variant="outline"
                                                onClick={() => handleReset("business")}
                                              >
                                                Cancelar
                                              </Button>
                                            </DialogClose>
                                            <Button
                                              type="submit"
                                              disabled={updateBusinessUnitMutation.isPending}
                                            >
                                              {updateBusinessUnitMutation.isPending
                                                ? "Guardando..."
                                                : "Guardar"}
                                            </Button>
                                          </DialogFooter>
                                        </form>
                                      </Form>
                                    </DialogContent>
                                  </Dialog>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8 text-destructive hover:text-destructive"
                                        onClick={() => handleDeleteItem(item.id, "business")}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent className="ki-portal rounded-lg border-white/10 bg-[#171C2A] text-slate-100 shadow-xl">Eliminar</TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Suppliers Tab */}
        <TabsContent value="supplier" className="mt-0">
          <SupplierSettings />
        </TabsContent>

        {/* Maintenance Tab - Admin Only */}
        {isAdmin && (
          <TabsContent value="maintenance" className="mt-0">
            <Card>
              <CardHeader className="pb-4">
                <div className="space-y-1">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Wrench className="h-5 w-5 text-muted-foreground" />
                    Plantillas de Mantenimiento
                  </CardTitle>
                  <CardDescription>
                    Configura las plantillas y checklists para mantenimientos
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <MaintenanceChecklistSettings />
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* Activity Reports Tab - Admin Only */}
        {isAdmin && (
          <TabsContent value="activity-reports" className="mt-0">
            <Card>
              <CardHeader className="pb-4">
                <div className="space-y-1">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <ClipboardList className="h-5 w-5 text-muted-foreground" />
                    Plantillas diarias
                  </CardTitle>
                  <CardDescription>
                    Checklist que los técnicos completan en el reporte diario — distinto del resumen
                    automático por email
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <ActivityReportChecklistSettings />
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* Users Tab */}
        <TabsContent value="users" className="mt-0">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Users className="h-5 w-5 text-muted-foreground" />
                  Usuarios
                </CardTitle>
                <CardDescription>Gestiona los usuarios del sistema</CardDescription>
              </div>
              {canManageUsers && (
                <Dialog open={registerUserOpen} onOpenChange={setRegisterUserOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="gap-1.5 bg-indigo-600 text-white hover:bg-indigo-500">
                      <UserPlus className="h-4 w-4" />
                      Nuevo
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
                    <DialogHeader>
                      <DialogTitle>Registrar Usuario</DialogTitle>
                      <DialogDescription>Crea una nueva cuenta de usuario</DialogDescription>
                    </DialogHeader>
                    <Form {...registerUserForm}>
                      <form
                        onSubmit={registerUserForm.handleSubmit(onSubmitRegisterUser)}
                        className="space-y-4"
                      >
                        <FormField
                          control={registerUserForm.control}
                          name="email"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Correo Electrónico</FormLabel>
                              <FormControl>
                                <Input type="email" placeholder="correo@ejemplo.com" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={registerUserForm.control}
                          name="password"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Contraseña (opcional)</FormLabel>
                              <FormControl>
                                <Input
                                  type="password"
                                  placeholder="El usuario entrará por código de correo"
                                  {...field}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={registerUserForm.control}
                          name="full_name"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Nombre Completo</FormLabel>
                              <FormControl>
                                <Input placeholder="Nombre Apellido" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={registerUserForm.control}
                          name="role"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Rol</FormLabel>
                              <Select defaultValue={field.value} onValueChange={field.onChange}>
                                <FormControl>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Selecciona un rol" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
                                  <SelectItem value="admin">Administrador</SelectItem>
                                  <SelectItem value="tecnico">Técnico</SelectItem>
                                  <SelectItem value="read_only">Usuario</SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <DialogFooter>
                          <DialogClose asChild>
                            <Button type="button" variant="outline">
                              Cancelar
                            </Button>
                          </DialogClose>
                          <Button type="submit" className={PRIMARY_BUTTON_CLASS} disabled={registerUserMutation.isPending}>
                            {registerUserMutation.isPending ? "Registrando..." : "Registrar"}
                          </Button>
                        </DialogFooter>
                      </form>
                    </Form>
                  </DialogContent>
                </Dialog>
              )}
            </CardHeader>
            <CardContent>
              {isLoadingUsers ? (
                <TableSkeleton columns={5} rows={4} />
              ) : (
                <div className="rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nombre</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Rol</TableHead>
                        <TableHead>Estado</TableHead>
                        {canManageUsers && (
                          <TableHead className="w-[100px] text-right">Acciones</TableHead>
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {users.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={canManageUsers ? 5 : 4}
                            className="h-24 text-center text-muted-foreground"
                          >
                            No hay usuarios registrados
                          </TableCell>
                        </TableRow>
                      ) : (
                        users.map((user: any) => (
                          <TableRow key={user.id}>
                            <TableCell className="font-medium">
                              {user.full_name || "Sin nombre"}
                            </TableCell>
                            <TableCell className="text-muted-foreground">{user.username}</TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={getRoleBadgeClass(user.role || "user")}
                              >
                                {getUserRoleText(user.role || "user")}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1.5">
                                {user.is_active ? (
                                  <>
                                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                                    <span className="text-sm text-emerald-600">Activo</span>
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="h-4 w-4 text-destructive" />
                                    <span className="text-sm text-destructive">Inactivo</span>
                                  </>
                                )}
                              </div>
                            </TableCell>
                            {canManageUsers && (
                              <TableCell className="text-right">
                                <div className="flex justify-end gap-1">
                                  <TooltipProvider>
                                    <Dialog>
                                      <Tooltip>
                                        <TooltipTrigger asChild>
                                          <DialogTrigger asChild>
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              className="h-8 w-8"
                                              onClick={() => handleEditItem(user, "user")}
                                            >
                                              <Edit className="h-4 w-4" />
                                            </Button>
                                          </DialogTrigger>
                                        </TooltipTrigger>
                                        <TooltipContent className="ki-portal rounded-lg border-white/10 bg-[#171C2A] text-slate-100 shadow-xl">Editar</TooltipContent>
                                      </Tooltip>
                                      <DialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
                                        <DialogHeader>
                                          <DialogTitle>Editar Usuario</DialogTitle>
                                          <DialogDescription>
                                            Modifica el email, rol y estado del usuario
                                          </DialogDescription>
                                        </DialogHeader>
                                        <Form {...userForm}>
                                          <form
                                            onSubmit={userForm.handleSubmit(onSubmitUser)}
                                            className="space-y-4"
                                          >
                                            <div className="rounded-lg border bg-muted/50 p-3">
                                              <p className="font-medium">
                                                {user.full_name || "Sin nombre"}
                                              </p>
                                              <p className="type-meta">
                                                {user.username}
                                              </p>
                                            </div>
                                            <FormField
                                              control={userForm.control}
                                              name="username"
                                              render={({ field }) => (
                                                <FormItem>
                                                  <FormLabel>Email / Nombre de Usuario</FormLabel>
                                                  <FormControl>
                                                    <Input
                                                      type="email"
                                                      placeholder="correo@ejemplo.com"
                                                      disabled={!canManageUsers}
                                                      {...field}
                                                    />
                                                  </FormControl>
                                                  {!canManageUsers && (
                                                    <FormDescription>
                                                      Solo un administrador o owner puede cambiar el
                                                      email de un usuario.
                                                    </FormDescription>
                                                  )}
                                                  <FormMessage />
                                                </FormItem>
                                              )}
                                            />
                                            <FormField
                                              control={userForm.control}
                                              name="role"
                                              render={({ field }) => (
                                                <FormItem>
                                                  <FormLabel>Rol</FormLabel>
                                                  <Select
                                                    defaultValue={field.value}
                                                    onValueChange={field.onChange}
                                                  >
                                                    <FormControl>
                                                      <SelectTrigger
                                                        disabled={
                                                          authUser?.id === user.id ||
                                                          (!isOwner && user.role === "owner")
                                                        }
                                                      >
                                                        <SelectValue placeholder="Selecciona un rol" />
                                                      </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
                                                      <SelectItem value="admin">
                                                        Administrador
                                                      </SelectItem>
                                                      {/* Solo un owner distinto al usuario
                                                          editado puede asignar el rol owner.
                                                          El backend (trigger
                                                          profiles_role_guard) es la
                                                          validación definitiva. */}
                                                      {isOwner && authUser?.id !== user.id && (
                                                        <SelectItem value="owner">
                                                          Propietario
                                                        </SelectItem>
                                                      )}
                                                      <SelectItem value="tecnico">
                                                        Técnico
                                                      </SelectItem>
                                                      <SelectItem value="read_only">
                                                        Usuario
                                                      </SelectItem>
                                                    </SelectContent>
                                                  </Select>
                                                  {authUser?.id === user.id ? (
                                                    <FormDescription>
                                                      No puedes cambiar tu propio rol. Solicita el
                                                      cambio a otro owner o administrador.
                                                    </FormDescription>
                                                  ) : !isOwner && user.role === "owner" ? (
                                                    <FormDescription>
                                                      Solo un owner puede cambiar el rol de un
                                                      propietario.
                                                    </FormDescription>
                                                  ) : null}
                                                  <FormMessage />
                                                </FormItem>
                                              )}
                                            />
                                            <FormField
                                              control={userForm.control}
                                              name="is_active"
                                              render={({ field }) => (
                                                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                                                  <div className="space-y-0.5">
                                                    <FormLabel>Estado</FormLabel>
                                                    <FormDescription>
                                                      {field.value
                                                        ? "Usuario activo"
                                                        : "Usuario inactivo"}
                                                    </FormDescription>
                                                  </div>
                                                  <FormControl>
                                                    <Switch
                                                      checked={field.value}
                                                      onCheckedChange={field.onChange}
                                                      className={INDIGO_SWITCH_CLASS}
                                                    />
                                                  </FormControl>
                                                </FormItem>
                                              )}
                                            />
                                            <DialogFooter>
                                              <DialogClose asChild>
                                                <Button
                                                  type="button"
                                                  variant="outline"
                                                  onClick={() => handleReset("user")}
                                                >
                                                  Cancelar
                                                </Button>
                                              </DialogClose>
                                              <Button
                                                type="submit"
                                                disabled={updateUserMutation.isPending}
                                              >
                                                {updateUserMutation.isPending
                                                  ? "Guardando..."
                                                  : "Guardar"}
                                              </Button>
                                            </DialogFooter>
                                          </form>
                                        </Form>
                                      </DialogContent>
                                    </Dialog>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="h-8 w-8"
                                          onClick={() => handlePasswordChange(user)}
                                        >
                                          <Key className="h-4 w-4" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent className="ki-portal rounded-lg border-white/10 bg-[#171C2A] text-slate-100 shadow-xl">Cambiar contraseña</TooltipContent>
                                    </Tooltip>
                                  </TooltipProvider>
                                </div>
                              </TableCell>
                            )}
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Help Desk Tab */}
        <TabsContent value="helpdesk" className="mt-0">
          <Card>
            <CardHeader className="pb-4">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Headset className="h-5 w-5 text-muted-foreground" />
                  Configuración de Help Desk
                </CardTitle>
                <CardDescription>
                  Gestiona categorías, cuentas, sucursales, pólizas, contactos y clientes del sistema de tickets
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="categories" className="space-y-4">
                <TabsList className="flex h-auto w-fit max-w-full flex-nowrap gap-1 overflow-x-auto overflow-y-hidden p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <TabsTrigger value="categories" className="whitespace-nowrap shrink-0">Categorías</TabsTrigger>
                  <TabsTrigger value="accounts" className="whitespace-nowrap shrink-0">Cuentas</TabsTrigger>
                  <TabsTrigger value="branches" className="whitespace-nowrap shrink-0">Sucursales</TabsTrigger>
                  <TabsTrigger value="policies" className="whitespace-nowrap shrink-0">Pólizas</TabsTrigger>
                  <TabsTrigger value="policy-plans" className="whitespace-nowrap shrink-0">Planes de Póliza</TabsTrigger>
                  <TabsTrigger value="contacts" className="whitespace-nowrap shrink-0">Contactos</TabsTrigger>
                  <TabsTrigger value="clients" className="whitespace-nowrap shrink-0">Clientes (Legacy)</TabsTrigger>
                </TabsList>
                <TabsContent value="categories">
                  <TicketCategoriesSettings />
                </TabsContent>
                <TabsContent value="accounts">
                  <AccountsManagement />
                </TabsContent>
                <TabsContent value="branches">
                  <BranchesManagement />
                </TabsContent>
                <TabsContent value="policies">
                  <PoliciesManagement />
                </TabsContent>
                <TabsContent value="policy-plans">
                  <PolicyPlansManagement />
                </TabsContent>
                <TabsContent value="contacts">
                  <ContactsManagement />
                </TabsContent>
                <TabsContent value="clients">
                  <HelpdeskClientsSettings />
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Facturas Email Recipients Tab - Admin Only */}
        {isAdmin && (
          <TabsContent value="portal-analytics" className="mt-0">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <LifeBuoy className="h-5 w-5 text-muted-foreground" />
                  Analítica del Portal de Soporte
                </CardTitle>
                <CardDescription>
                  Uso del autoservicio: consultas al asistente IA, artículos del centro de ayuda,
                  resoluciones confirmadas y conversión a tickets.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild className={PRIMARY_BUTTON_CLASS}>
                  <Link to="/portal/analitica">
                    <BarChart3 className="h-4 w-4 mr-2" />
                    Abrir analítica completa
                  </Link>
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        )}
        {isAdmin && (
          <TabsContent value="facturas" className="mt-0">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                <div className="space-y-1">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Mail className="h-5 w-5 text-muted-foreground" />
                    Destinatarios de Facturas
                  </CardTitle>
                  <CardDescription>
                    Administra los destinatarios que recibirán notificaciones de facturas
                  </CardDescription>
                </div>
                <Dialog>
                  <DialogTrigger asChild>
                    <Button size="sm" className="gap-1.5 bg-indigo-600 text-white hover:bg-indigo-500">
                      <Plus className="h-4 w-4" />
                      Agregar
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
                    <DialogHeader>
                      <DialogTitle>Agregar Destinatario</DialogTitle>
                      <DialogDescription>
                        Agrega un nuevo destinatario para notificaciones de facturas
                      </DialogDescription>
                    </DialogHeader>
                    <Form {...addForm}>
                      <form
                        onSubmit={addForm.handleSubmit(handleAddDestinatario)}
                        className="space-y-4"
                      >
                        <FormField
                          control={addForm.control}
                          name="email"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Email</FormLabel>
                              <FormControl>
                                <Input placeholder="email@ejemplo.com" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={addForm.control}
                          name="nombre"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Nombre</FormLabel>
                              <FormControl>
                                <Input placeholder="Nombre del destinatario" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <DialogFooter>
                          <DialogClose asChild>
                            <Button type="button" variant="outline">
                              Cancelar
                            </Button>
                          </DialogClose>
                          <Button type="submit" className={PRIMARY_BUTTON_CLASS} disabled={isAddingDestinatario}>
                            {isAddingDestinatario ? (
                              <>
                                <RefreshCw className="h-4 w-4 animate-spin" /> Agregando...
                              </>
                            ) : (
                              <>
                                <Plus className="h-4 w-4" /> Agregar
                              </>
                            )}
                          </Button>
                        </DialogFooter>
                      </form>
                    </Form>
                  </DialogContent>
                </Dialog>
              </CardHeader>
              <CardContent>
                {isLoadingDestinatarios ? (
                  <TableSkeleton columns={4} rows={5} />
                ) : destinatarios.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Mail className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>No hay destinatarios configurados</p>
                    <p className="type-body">
                      Agrega destinatarios para recibir notificaciones de facturas
                    </p>
                  </div>
                ) : (
                  <div className="rounded-lg border">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/50">
                          <TableHead>Email</TableHead>
                          <TableHead>Nombre</TableHead>
                          <TableHead>Estado</TableHead>
                          <TableHead className="text-right">Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {destinatarios.map((dest: any) => (
                          <TableRow key={dest.id}>
                            <TableCell className="font-medium">{dest.email}</TableCell>
                            <TableCell>{dest.nombre}</TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={
                                  dest.activo
                                    ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
                                    : "border-white/10 bg-white/[0.04] text-slate-400"
                                }
                              >
                                {dest.activo ? "Activo" : "Inactivo"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-2">
                                <TooltipProvider>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => handleToggleActivo(dest)}
                                        disabled={isToggling[dest.id]}
                                      >
                                        {dest.activo ? (
                                          <XCircle className="h-4 w-4 text-amber-500" />
                                        ) : (
                                          <CheckCircle2 className="h-4 w-4 text-green-500" />
                                        )}
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent className="ki-portal rounded-lg border-white/10 bg-[#171C2A] text-slate-100 shadow-xl">
                                      {dest.activo ? "Desactivar" : "Activar"}
                                    </TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                                <TooltipProvider>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="text-destructive"
                                        onClick={() => handleDeleteDestinatario(dest.id)}
                                        disabled={isDeleting[dest.id]}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent className="ki-portal rounded-lg border-white/10 bg-[#171C2A] text-slate-100 shadow-xl">Eliminar</TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* Proveedores IA (OpenAI/Anthropic/OpenRouter) - Admin Only */}
        {isAdmin && (
          <TabsContent value="ai-providers" className="mt-0">
            <AiProvidersSettings />
          </TabsContent>
        )}

        {/* AI Classification Metrics Tab - Admin Only */}
        {isAdmin && (
          <TabsContent value="ai-classification" className="mt-0">
            <CategoryAccuracyDashboard />
          </TabsContent>
        )}

        {/* Login History Tab - Admin Only */}
        {isAdmin && (
          <TabsContent value="login-history" className="mt-0">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                <div className="space-y-1">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Shield className="h-5 w-5 text-muted-foreground" />
                    Historial de Acceso
                  </CardTitle>
                  <CardDescription>
                    Registro de los últimos 100 intentos de acceso al sistema
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => queryClient.invalidateQueries({ queryKey: ["loginHistory"] })}
                >
                  <RefreshCw className="h-4 w-4" />
                  Actualizar
                </Button>
              </CardHeader>
              <CardContent>
                {isLoadingLoginHistory ? (
                  <TableSkeleton columns={5} rows={6} />
                ) : (
                  <div className="rounded-lg border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Usuario</TableHead>
                          <TableHead>Fecha y Hora</TableHead>
                          <TableHead>Estado</TableHead>
                          <TableHead>IP</TableHead>
                          <TableHead>Navegador</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {loginHistory.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={5}
                              className="h-24 text-center text-muted-foreground"
                            >
                              No hay registros de acceso
                            </TableCell>
                          </TableRow>
                        ) : (
                          loginHistory.map((entry: any) => (
                            <TableRow key={entry.id}>
                              <TableCell className="font-medium">{entry.email}</TableCell>
                              <TableCell className="text-muted-foreground">
                                {format(new Date(entry.login_time), "dd/MM/yyyy HH:mm", {
                                  locale: es,
                                })}
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1.5">
                                  {entry.success ? (
                                    <>
                                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                                      <span className="text-sm text-emerald-600">Exitoso</span>
                                    </>
                                  ) : (
                                    <>
                                      <XCircle className="h-4 w-4 text-destructive" />
                                      <span className="text-sm text-destructive">Fallido</span>
                                    </>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {entry.ip_address || "-"}
                              </TableCell>
                              <TableCell className="max-w-[150px] truncate text-sm text-muted-foreground">
                                {entry.user_agent ? entry.user_agent.split(" ")[0] : "-"}
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* Audit Tab - Admin y Auditor */}
        {canViewAudit && (
          <TabsContent value="audit" className="mt-0">
            <AuditSettingsView />
          </TabsContent>
        )}

              {/* Weekly Summary Tab - Admin Only */}
              {isAdmin && (
                <TabsContent value="weekly-summary" className="mt-0">
                  <WeeklySummarySettings />
                </TabsContent>
              )}
            </div>
          </section>
        </div>
      </Tabs>

      {/* Password Change Dialog */}
      <Dialog open={changePasswordOpen} onOpenChange={setChangePasswordOpen}>
        <DialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <DialogHeader>
            <DialogTitle>Cambiar Contraseña</DialogTitle>
            <DialogDescription>Establece una nueva contraseña para el usuario</DialogDescription>
          </DialogHeader>
          <Form {...changePasswordForm}>
            <form
              onSubmit={changePasswordForm.handleSubmit(onSubmitChangePassword)}
              className="space-y-4"
            >
              {selectedUserForPasswordChange && (
                <div className="rounded-lg border bg-muted/50 p-3">
                  <p className="font-medium">
                    {selectedUserForPasswordChange.full_name || "Sin nombre"}
                  </p>
                  <p className="type-meta">
                    {selectedUserForPasswordChange.username}
                  </p>
                </div>
              )}
              <FormField
                control={changePasswordForm.control}
                name="newPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nueva Contraseña</FormLabel>
                    <FormControl>
                      <Input type="password" placeholder="••••••••" {...field} />
                    </FormControl>
                    <FormDescription className="text-xs">
                      Mínimo 8 caracteres, incluir mayúsculas, minúsculas, números y caracteres
                      especiales
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={changePasswordForm.control}
                name="confirmPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Confirmar Contraseña</FormLabel>
                    <FormControl>
                      <Input type="password" placeholder="••••••••" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <DialogClose asChild>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setChangePasswordOpen(false);
                      setSelectedUserForPasswordChange(null);
                      changePasswordForm.reset({ newPassword: "", confirmPassword: "" });
                    }}
                  >
                    Cancelar
                  </Button>
                </DialogClose>
                <Button type="submit" className={PRIMARY_BUTTON_CLASS} disabled={changeUserPasswordMutation.isPending}>
                  {changeUserPasswordMutation.isPending ? "Cambiando..." : "Cambiar Contraseña"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Settings;
