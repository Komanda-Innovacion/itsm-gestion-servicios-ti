import * as z from "zod";

export const assetFormSchema = z.object({
  equipmentType: z.string().min(1, { message: "El tipo de equipo es requerido" }),
  description: z.string().min(2, { message: "La descripción es requerida" }),
  brand: z.string().min(1, { message: "La marca es requerida" }),
  model: z.string().min(1, { message: "El modelo es requerido" }),
  serialNumber: z.string().min(1, { message: "El número de serie es requerido" }),
  status: z.string().min(1, { message: "El estado es requerido" }),
  location: z.string().min(1, { message: "La ubicación es requerida" }),
  businessUnit: z.string().min(1, { message: "La unidad de negocio es requerida" }),
  isTransferable: z.boolean().optional(),
});

export type AssetFormValues = z.infer<typeof assetFormSchema>;
