import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Save,
  X,
  Package,
  Tag,
  Hash,
  Monitor,
  Building2,
  MapPin,
  FileText,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import {
  prepareOptimistic,
  prependListItem,
  removeListItem,
  restoreQueries,
} from "@/lib/optimisticUpdate";

const ASSETS_QUERY_KEY = ["assets"];

type AssetRecord = { id: string } & Record<string, unknown>;

const fetchEquipmentTypes = async () => {
  const { data, error } = await supabase.from("equipment_types").select("*").order("name");

  if (error) throw error;
  return data;
};

const fetchLocations = async () => {
  const { data, error } = await supabase.from("locations").select("*").order("name");

  if (error) throw error;
  return data;
};

const fetchBusinessUnits = async () => {
  const { data, error } = await supabase.from("business_units").select("*").order("name");

  if (error) throw error;
  return data;
};

const assetFormSchema = z.object({
  equipmentType: z.string().min(1, { message: "El tipo de equipo es requerido" }),
  description: z.string().min(2, { message: "La descripción es requerida" }),
  brand: z.string().min(1, { message: "La marca es requerida" }),
  model: z.string().min(1, { message: "El modelo es requerido" }),
  serialNumber: z.string().min(1, { message: "El número de serie es requerido" }),
  status: z.string().min(1, { message: "El estado es requerido" }),
  location: z.string().min(1, { message: "La ubicación es requerida" }),
  businessUnit: z.string().min(1, { message: "La unidad de negocio es requerida" }),
  notes: z.string().optional(),
});

type AssetFormValues = z.infer<typeof assetFormSchema>;

const states = ["Activo", "Inactivo"];

const AssetForm: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: equipmentTypes = [], isLoading: loadingTypes } = useQuery({
    queryKey: ["equipmentTypes"],
    queryFn: fetchEquipmentTypes,
    staleTime: 3600000, // 1 hour - datos estáticos de catálogo
  });

  const { data: locations = [] } = useQuery({
    queryKey: ["locations"],
    queryFn: fetchLocations,
  });

  const { data: businessUnits = [], isLoading: loadingUnits } = useQuery({
    queryKey: ["businessUnits"],
    queryFn: fetchBusinessUnits,
    staleTime: 3600000, // 1 hour - datos estáticos de catálogo
  });

  const defaultValues: Partial<AssetFormValues> = {
    equipmentType: "",
    description: "",
    brand: "",
    model: "",
    serialNumber: "",
    status: "Activo",
    location: "",
    businessUnit: "",
    notes: "",
  };

  const form = useForm<AssetFormValues>({
    resolver: zodResolver(assetFormSchema),
    defaultValues,
  });

  const createMutation = useMutation({
    mutationFn: async (data: AssetFormValues) => {
      let locationId;
      const locationText = data.location.trim();

      const { data: existingLocation, error: findError } = await supabase
        .from("locations")
        .select("id")
        .eq("name", locationText)
        .maybeSingle();

      if (findError) throw findError;

      if (existingLocation) {
        locationId = existingLocation.id;
      } else {
        const { data: newLocation, error: insertError } = await supabase
          .from("locations")
          .insert([{ name: locationText }])
          .select("id")
          .single();

        if (insertError) throw insertError;
        locationId = newLocation.id;
      }

      const { data: inserted, error } = await supabase
        .from("assets")
        .insert([
          {
            equipment_type_id: data.equipmentType,
            description: data.description,
            brand: data.brand,
            model: data.model,
            serial_number: data.serialNumber,
            status: data.status,
            location_id: locationId,
            business_unit_id: data.businessUnit,
            tiempo_garantia: "",
            is_transferable: true,
          },
        ])
        .select()
        .single();

      if (error) throw error;

      return inserted as AssetRecord;
    },
    onMutate: async (data) => {
      const snapshot = await prepareOptimistic(queryClient, ASSETS_QUERY_KEY);
      const tempId = `optimistic-${Date.now()}`;

      const typeName = equipmentTypes.find((type: any) => type.id === data.equipmentType)?.name;
      const unitName = businessUnits.find((unit: any) => unit.id === data.businessUnit)?.name;

      prependListItem<AssetRecord>(queryClient, ASSETS_QUERY_KEY, {
        id: tempId,
        equipment_type_id: data.equipmentType,
        ...(typeName ? { equipment_types: { name: typeName } } : {}),
        description: data.description,
        brand: data.brand,
        model: data.model,
        serial_number: data.serialNumber,
        status: data.status,
        locations: { name: data.location.trim() },
        business_unit_id: data.businessUnit,
        ...(unitName ? { business_units: { name: unitName } } : {}),
        tiempo_garantia: "",
        is_transferable: true,
        created_at: new Date().toISOString(),
      });

      return { snapshot, tempId };
    },
    onError: (error: any, _data, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast({
        title: "Error",
        description: `No se pudo registrar el activo: ${error.message}`,
        variant: "destructive",
      });
    },
    onSuccess: (inserted, _data, context) => {
      if (context?.tempId) {
        removeListItem<AssetRecord>(queryClient, ASSETS_QUERY_KEY, context.tempId);
      }
      if (inserted?.id) {
        prependListItem<AssetRecord>(queryClient, ASSETS_QUERY_KEY, inserted);
      }
      toast({
        title: "Activo registrado",
        description: "El activo ha sido registrado exitosamente.",
      });
      form.reset(defaultValues);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ASSETS_QUERY_KEY });
    },
  });

  const onSubmit = (data: AssetFormValues) => {
    createMutation.mutate(data);
  };

  const isLoading = loadingTypes || loadingUnits;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-12 w-12 rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-72" />
          </div>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-[400px] rounded-lg" />
          <Skeleton className="h-[400px] rounded-lg" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header mejorado */}
      <div className="flex items-center gap-4">
        <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
          <Package className="h-6 w-6 text-primary" />
        </div>
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Alta de Activo</h2>
          <p className="text-muted-foreground">Registra un nuevo equipo en el inventario</p>
        </div>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Card de Identificación */}
            <Card className="border-0 shadow-md bg-card/50 backdrop-blur-sm">
              <CardHeader className="pb-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
                    <Monitor className="h-5 w-5 text-blue-500" />
                  </div>
                  <div>
                    <CardTitle className="text-lg">Identificación del Equipo</CardTitle>
                    <CardDescription>Información básica del activo</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="equipmentType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-2">
                        <Tag className="h-4 w-4 text-muted-foreground" />
                        Tipo de Equipo
                      </FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger className="h-11 bg-background">
                            <SelectValue placeholder="Selecciona un tipo" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {equipmentTypes.map((type: any) => (
                            <SelectItem key={type.id} value={type.id}>
                              {type.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                        Descripción
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Descripción del equipo"
                          className="h-11 bg-background"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="brand"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="flex items-center gap-2">
                          <Tag className="h-4 w-4 text-muted-foreground" />
                          Marca
                        </FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Ej: Dell, HP"
                            className="h-11 bg-background"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="model"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="flex items-center gap-2">
                          <Monitor className="h-4 w-4 text-muted-foreground" />
                          Modelo
                        </FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Modelo del equipo"
                            className="h-11 bg-background"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="serialNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-2">
                        <Hash className="h-4 w-4 text-muted-foreground" />
                        Número de Serie
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="S/N del equipo"
                          className="h-11 bg-background font-mono"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            {/* Card de Ubicación y Estado */}
            <Card className="border-0 shadow-md bg-card/50 backdrop-blur-sm">
              <CardHeader className="pb-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                    <Building2 className="h-5 w-5 text-emerald-500" />
                  </div>
                  <div>
                    <CardTitle className="text-lg">Ubicación y Estado</CardTitle>
                    <CardDescription>Asignación y estado actual</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="businessUnit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-muted-foreground" />
                        Unidad de Negocio
                      </FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger className="h-11 bg-background">
                            <SelectValue placeholder="Selecciona una unidad" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {businessUnits.map((unit: any) => (
                            <SelectItem key={unit.id} value={unit.id}>
                              {unit.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="location"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-muted-foreground" />
                        Ubicación
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Ej: Oficina Central, Piso 2"
                          className="h-11 bg-background"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
                        Estado
                      </FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger className="h-11 bg-background">
                            <SelectValue placeholder="Estado del equipo" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {states.map((state) => (
                            <SelectItem key={state} value={state}>
                              {state}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                        Notas Adicionales
                      </FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Información adicional del equipo..."
                          className="min-h-[100px] bg-background resize-none"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>
          </div>

          {/* Botones de acción */}
          <div className="flex justify-end gap-3 pt-4">
            <Button
              variant="outline"
              type="button"
              onClick={() => form.reset(defaultValues)}
              className="gap-2"
            >
              <X className="h-4 w-4" />
              Limpiar
            </Button>
            <Button
              type="submit"
              className="gap-2 min-w-[140px]"
              disabled={createMutation.isPending}
            >
              <Save className="h-4 w-4" />
              {createMutation.isPending ? "Guardando..." : "Guardar Activo"}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
};

export default AssetForm;
