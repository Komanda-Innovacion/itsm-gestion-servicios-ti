import { z } from "zod";

export const RFC_REGEX = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;

export interface Supplier {
  id: string;
  name: string;
  // Columnas legado (tabla real en Supabase)
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  rfc: string | null;
  razon_social: string | null;
  direccion: string | null;
  ciudad: string | null;
  estado: string | null;
  codigo_postal: string | null;
  telefono_empresa: string | null;
  email_general: string | null;
  horario_atencion: string | null;
  condiciones_pago: string | null;
  notas_soporte: string | null;
  sitio_web: string | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

export interface SupplierContact {
  id: string;
  supplier_id: string;
  nombre: string;
  puesto: string | null;
  email: string | null;
  telefono: string | null;
  extension: string | null;
  es_principal: boolean;
  notas: string | null;
  created_at: string;
  updated_at: string;
}

export interface SupplierWithContacts extends Supplier {
  contacts: SupplierContact[];
  principalContact: SupplierContact | null;
  purchasesCount?: number;
}

export const supplierSchema = z.object({
  name: z.string().min(1, { message: "El nombre es requerido" }).max(255),
  contact_person: z.string().max(255).optional().or(z.literal("")),
  phone: z.string().max(30).optional().or(z.literal("")),
  email: z.string().email({ message: "Email inválido" }).optional().or(z.literal("")),
  address: z.string().max(1000).optional().or(z.literal("")),
  rfc: z
    .string()
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || RFC_REGEX.test(v.toUpperCase().trim()), {
      message: "RFC inválido (ej. ABC123456XYZ)",
    }),
  razon_social: z.string().max(255).optional().or(z.literal("")),
  direccion: z.string().max(1000).optional().or(z.literal("")),
  ciudad: z.string().max(100).optional().or(z.literal("")),
  estado: z.string().max(100).optional().or(z.literal("")),
  codigo_postal: z.string().max(10).optional().or(z.literal("")),
  telefono_empresa: z.string().max(30).optional().or(z.literal("")),
  email_general: z.string().email({ message: "Email inválido" }).optional().or(z.literal("")),
  horario_atencion: z.string().max(255).optional().or(z.literal("")),
  condiciones_pago: z.string().max(255).optional().or(z.literal("")),
  notas_soporte: z.string().max(2000).optional().or(z.literal("")),
  sitio_web: z.string().max(255).optional().or(z.literal("")),
  activo: z.boolean().default(true),
});

export type SupplierFormValues = z.infer<typeof supplierSchema>;

export const supplierContactSchema = z
  .object({
    nombre: z.string().min(1, { message: "El nombre es requerido" }).max(255),
    puesto: z.string().max(150).optional().or(z.literal("")),
    email: z.string().email({ message: "Email inválido" }).optional().or(z.literal("")),
    telefono: z.string().max(30).optional().or(z.literal("")),
    extension: z.string().max(10).optional().or(z.literal("")),
    es_principal: z.boolean().default(false),
    notas: z.string().max(1000).optional().or(z.literal("")),
  })
  .refine((v) => v.email || v.telefono, {
    message: "Capture al menos email o teléfono",
    path: ["email"],
  });

export type SupplierContactFormValues = z.infer<typeof supplierContactSchema>;

export const emptySupplierDefaults: SupplierFormValues = {
  name: "",
  contact_person: "",
  phone: "",
  email: "",
  address: "",
  rfc: "",
  razon_social: "",
  direccion: "",
  ciudad: "",
  estado: "",
  codigo_postal: "",
  telefono_empresa: "",
  email_general: "",
  horario_atencion: "",
  condiciones_pago: "",
  notas_soporte: "",
  sitio_web: "",
  activo: true,
};

export function normalizeSupplierPayload(data: SupplierFormValues) {
  const emptyToNull = (v?: string) => {
    const t = (v ?? "").trim();
    return t === "" ? null : t;
  };
  return {
    name: data.name.trim(),
    contact_person: emptyToNull(data.contact_person),
    phone: emptyToNull(data.phone),
    email: emptyToNull(data.email),
    address: emptyToNull(data.address),
    rfc: data.rfc ? data.rfc.toUpperCase().trim() || null : null,
    razon_social: emptyToNull(data.razon_social),
    direccion: emptyToNull(data.direccion),
    ciudad: emptyToNull(data.ciudad),
    estado: emptyToNull(data.estado),
    codigo_postal: emptyToNull(data.codigo_postal),
    telefono_empresa: emptyToNull(data.telefono_empresa),
    email_general: emptyToNull(data.email_general),
    horario_atencion: emptyToNull(data.horario_atencion),
    condiciones_pago: emptyToNull(data.condiciones_pago),
    notas_soporte: emptyToNull(data.notas_soporte),
    sitio_web: emptyToNull(data.sitio_web),
    activo: data.activo,
  };
}
