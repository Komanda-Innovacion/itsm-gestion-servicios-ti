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
  const [activeTab, setActiveTab] = useState("equipment");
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

  const getRoleBadgeVariant = (role: string) => {
    switch (role) {
      case "admin":
      case "owner":
        return "default";
      case "tecnico":
        return "secondary";
      case "read_only":
        return "outline";
      default:
        return "secondary";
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

  // Si la pestaña activa no está visible con el rol actual (p. ej. owner solo
  // ve "Usuarios"), caer a la primera pestaña disponible.
  useEffect(() => {
    if (!visibleTabs.some((tab) => tab.value === activeTab)) {
      setActiveTab(visibleTabs[0]?.value ?? activeTab);
    }
  }, [activeTab, visibleTabs]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
              <SettingsIcon className="h-6 w-6 text-primary" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="type-page-title">Configuración</h1>
                <Badge variant="secondary" className="tabular-nums">
                  {visibleTabs.length} secciones
                </Badge>
              </div>
              <p className="type-meta mt-1">
                Administra los catálogos y configuraciones del sistema
              </p>
            </div>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={settingsSearch}
              onChange={(e) => setSettingsSearch(e.target.value)}
              placeholder="Buscar ajuste… (ej. checklist, email)"
              className="pl-9"
              aria-label="Buscar ajuste de configuración"
            />
          </div>
        </div>
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="equipment" value={activeTab} onValueChange={setActiveTab}>
        <div className="sticky top-0 z-10 -mx-1 bg-background/95 px-1 py-2 backdrop-blur">
          <TabsList className="inline-flex h-auto w-full justify-start gap-1 overflow-x-auto bg-muted/60 p-1">
            {filteredTabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <TooltipProvider key={tab.value}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <TabsTrigger
                        value={tab.value}
                        className="shrink-0 gap-2 whitespace-nowrap px-3 py-2 text-xs sm:text-sm data-[state=active]:bg-background data-[state=active]:shadow-sm"
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{tab.label}</span>
                      </TabsTrigger>
                    </TooltipTrigger>
                    <TooltipContent>{tab.hint ?? tab.label}</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              );
            })}
          </TabsList>
          {settingsSearch.trim() !== "" && filteredTabs.length === 0 && (
            <p className="type-meta px-1 pt-2">
              Sin resultados para “{settingsSearch}”. Prueba con “checklist”, “email” o “usuarios”.
            </p>
          )}
        </div>

        {isAdmin && (
          <TabsContent value="platform-identity" className="mt-6">
            <PlatformIdentitySettings />
          </TabsContent>
        )}

        {/* Módulos del sistema - solo admin/owner (RLS: public.is_admin()) */}
        {isAdmin && (
          <TabsContent value="modules" className="mt-6">
            <ModulesSettings />
          </TabsContent>
        )}

        {/* Correos de tickets - solo admin/owner (RLS: public.is_admin()) */}
        {isAdmin && (
          <TabsContent value="ticket-emails" className="mt-6">
            <TicketEmailSettings />
          </TabsContent>
        )}

        {/* Equipment Types Tab */}
        <TabsContent value="equipment" className="mt-6">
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
                  <Button size="sm" className="gap-1.5">
                    <Plus className="h-4 w-4" />
                    Nuevo
                  </Button>
                </DialogTrigger>
                <DialogContent>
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
                        <Button type="submit" disabled={createEquipmentMutation.isPending}>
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
                                      <TooltipContent>Editar</TooltipContent>
                                    </Tooltip>
                                    <DialogContent>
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
                                    <TooltipContent>Eliminar</TooltipContent>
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
        <TabsContent value="business" className="mt-6">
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
                  <Button size="sm" className="gap-1.5">
                    <Plus className="h-4 w-4" />
                    Nueva
                  </Button>
                </DialogTrigger>
                <DialogContent>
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
                        <Button type="submit" disabled={createBusinessUnitMutation.isPending}>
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
                                      <TooltipContent>Editar</TooltipContent>
                                    </Tooltip>
                                    <DialogContent>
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
                                    <TooltipContent>Eliminar</TooltipContent>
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
        <TabsContent value="supplier" className="mt-6">
          <SupplierSettings />
        </TabsContent>

        {/* Maintenance Tab - Admin Only */}
        {isAdmin && (
          <TabsContent value="maintenance" className="mt-6">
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
          <TabsContent value="activity-reports" className="mt-6">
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
        <TabsContent value="users" className="mt-6">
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
                    <Button size="sm" className="gap-1.5">
                      <UserPlus className="h-4 w-4" />
                      Nuevo
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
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
                                <SelectContent>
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
                          <Button type="submit" disabled={registerUserMutation.isPending}>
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
                              <Badge variant={getRoleBadgeVariant(user.role || "user")}>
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
                                        <TooltipContent>Editar</TooltipContent>
                                      </Tooltip>
                                      <DialogContent>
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
                                                    <SelectContent>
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
                                      <TooltipContent>Cambiar contraseña</TooltipContent>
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
        <TabsContent value="helpdesk" className="mt-6">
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
                <TabsList className="flex w-full gap-2 overflow-x-auto pb-2 flex-nowrap">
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
          <TabsContent value="portal-analytics" className="mt-6">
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
                <Button asChild>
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
          <TabsContent value="facturas" className="mt-6">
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
                    <Button size="sm" className="gap-1.5">
                      <Plus className="h-4 w-4" />
                      Agregar
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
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
                          <Button type="submit" disabled={isAddingDestinatario}>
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
                              <Badge variant={dest.activo ? "default" : "secondary"}>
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
                                    <TooltipContent>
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
                                    <TooltipContent>Eliminar</TooltipContent>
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
          <TabsContent value="ai-providers" className="mt-6">
            <AiProvidersSettings />
          </TabsContent>
        )}

        {/* AI Classification Metrics Tab - Admin Only */}
        {isAdmin && (
          <TabsContent value="ai-classification" className="mt-6">
            <CategoryAccuracyDashboard />
          </TabsContent>
        )}

        {/* Login History Tab - Admin Only */}
        {isAdmin && (
          <TabsContent value="login-history" className="mt-6">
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
          <TabsContent value="audit" className="mt-6">
            <AuditSettingsView />
          </TabsContent>
        )}

        {/* Weekly Summary Tab - Admin Only */}
        {isAdmin && (
          <TabsContent value="weekly-summary" className="mt-6">
            <WeeklySummarySettings />
          </TabsContent>
        )}
      </Tabs>

      {/* Password Change Dialog */}
      <Dialog open={changePasswordOpen} onOpenChange={setChangePasswordOpen}>
        <DialogContent>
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
                <Button type="submit" disabled={changeUserPasswordMutation.isPending}>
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
