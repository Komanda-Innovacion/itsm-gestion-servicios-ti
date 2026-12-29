-- Agrega el tema "Sistema" como opción predeterminada para la plataforma de identidad.
-- Hace que "system" sea una opción válida en tema_predeterminado y el valor por defecto.

ALTER TABLE "public"."platform_identity" DROP CONSTRAINT IF EXISTS "platform_identity_tema_predeterminado_check";

ALTER TABLE "public"."platform_identity" ALTER COLUMN "tema_predeterminado" SET DEFAULT 'system';
ALTER TABLE "public"."platform_identity" ALTER COLUMN "tema_predeterminado" SET NOT NULL;

ALTER TABLE "public"."platform_identity" ADD CONSTRAINT "platform_identity_tema_predeterminado_check" CHECK (tema_predeterminado IN ('light', 'dark', 'system'));
