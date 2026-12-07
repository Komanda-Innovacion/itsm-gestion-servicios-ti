import { z } from "zod";
import { TRANSFER_TYPE_LABELS, TransferType, UrgencyLevel } from "@/types/transfers";

export const transferSchema = z.object({
  asset_id: z.string().uuid("Selecciona un activo válido"),
  to_business_unit_id: z.string().uuid("Selecciona la unidad de destino"),
  to_location: z.string().min(2, "Indica la ubicación de destino"),
  to_custodian_id: z.string().uuid("Selecciona un custodio válido").optional().nullable(),
  transfer_type: z.enum(Object.keys(TRANSFER_TYPE_LABELS) as [TransferType, ...TransferType[]], {
    errorMap: () => ({ message: "Selecciona el tipo de transferencia" }),
  }),
  reason: z
    .string()
    .min(50, "La justificación debe tener al menos 50 caracteres")
    .max(4000, "La justificación no puede exceder 4000 caracteres"),
  urgency_level: z.enum(["NORMAL", "ALTA", "CRITICA"] as [UrgencyLevel, ...UrgencyLevel[]], {
    errorMap: () => ({ message: "Selecciona el nivel de urgencia" }),
  }),
  expected_return_date: z.string().optional().nullable(),
  additional_notes: z.string().max(2000, "Notas demasiado largas").optional().nullable(),
});

export type TransferFormValues = z.infer<typeof transferSchema>;
