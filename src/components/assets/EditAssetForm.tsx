import React from "react";
import { Save, ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { DialogFooter } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { assetFormSchema, type AssetFormValues } from "@/schemas/assetSchema";
import { fetchEquipmentTypes, fetchBusinessUnits } from "@/services/assetService";
import {
  prepareOptimistic,
  restoreQueries,
  updateListItem,
} from "@/lib/optimisticUpdate";

const ASSETS_QUERY_KEY = ["assets"];

type AssetRecord = { id: string } & Record<string, unknown>;

interface EditAssetFormProps {
  asset: any;
  onClose: () => void;
}

const EditAssetForm = ({ asset, onClose }: EditAssetFormProps) => {
  const queryClient = useQueryClient();
  const { data: equipmentTypes = [] } = useQuery({
    queryKey: ["equipmentTypes"],
    queryFn: fetchEquipmentTypes,
    staleTime: 3600000, // 1 hour - datos estáticos de catálogo
  });

  const { data: businessUnits = [] } = useQuery({
    queryKey: ["businessUnits"],
    queryFn: fetchBusinessUnits,
    staleTime: 3600000, // 1 hour - datos estáticos de catálogo
  });

  const form = useForm<AssetFormValues>({
    resolver: zodResolver(assetFormSchema),
    defaultValues: {
      equipmentType: asset.equipment_type_id || "",
      description: asset.description || "",
      brand: asset.brand || "",
      model: asset.model || "",
      serialNumber: asset.serial_number || "",
      status: asset.status || "Activo",
      location: asset.locations?.name || "",
      businessUnit: asset.business_unit_id || "",
      isTransferable: asset.is_transferable ?? true,
    },
  });

  const updateMutation = useMutation({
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

      const { error } = await supabase
        .from("assets")
        .update({
          equipment_type_id: data.equipmentType,
          description: data.description,
          brand: data.brand,
          model: data.model,
          serial_number: data.serialNumber,
          status: data.status,
          location_id: locationId,
          business_unit_id: data.businessUnit,
          is_transferable: data.isTransferable ?? true,
        })
        .eq("id", asset.id);

      if (error) throw error;

      return true;
    },
    onMutate: async (data) => {
      const snapshot = await prepareOptimistic(queryClient, ASSETS_QUERY_KEY);

      const typeName = equipmentTypes.find((type: any) => type.id === data.equipmentType)?.name;
      const unitName = businessUnits.find((unit: any) => unit.id === data.businessUnit)?.name;

      updateListItem<AssetRecord>(queryClient, ASSETS_QUERY_KEY, asset.id, {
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
        is_transferable: data.isTransferable ?? true,
      });

      return { snapshot };
    },
    onError: (error: any, _data, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast({
        title: "Error",
        description: `No se pudo actualizar el activo: ${error.message}`,
        variant: "destructive",
      });
    },
    onSuccess: () => {
      toast({
        title: "Activo actualizado",
        description: "El activo ha sido actualizado exitosamente.",
      });
      onClose();
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ASSETS_QUERY_KEY });
    },
  });

  const onSubmit = (data: AssetFormValues) => {
    updateMutation.mutate(data);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="equipmentType"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tipo de Equipo</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger>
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
                <FormLabel>Descripción</FormLabel>
                <FormControl>
                  <Input placeholder="Descripción del equipo" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="brand"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Marca</FormLabel>
                <FormControl>
                  <Input placeholder="Marca del equipo" {...field} />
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
                <FormLabel>Modelo</FormLabel>
                <FormControl>
                  <Input placeholder="Modelo del equipo" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="serialNumber"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Número de Serie</FormLabel>
                <FormControl>
                  <Input placeholder="Número de serie" {...field} />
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
                <FormLabel>Estado</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Estado del equipo" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {["Activo", "Inactivo"].map((state) => (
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
            name="location"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Ubicación</FormLabel>
                <FormControl>
                  <Input placeholder="Ingrese la ubicación" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="businessUnit"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Unidad de Negocio</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Unidad de negocio" />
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
        </div>

        <FormField
          control={form.control}
          name="isTransferable"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center gap-3 rounded-xl border border-border/60 px-4 py-3">
                <ArrowLeftRight className="h-5 w-5 text-primary" />
                <div className="flex-1">
                  <FormLabel className="block">Transferible</FormLabel>
                  <p className="text-xs text-muted-foreground">
                    Permite reasignar este activo a otra unidad de negocio
                  </p>
                </div>
                <FormControl>
                  <Switch checked={field.value ?? true} onCheckedChange={field.onChange} />
                </FormControl>
              </div>
            </FormItem>
          )}
        />

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={updateMutation.isPending}>
            <Save className="mr-2 h-4 w-4" />
            {updateMutation.isPending ? "Guardando..." : "Guardar Cambios"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};

export default EditAssetForm;
