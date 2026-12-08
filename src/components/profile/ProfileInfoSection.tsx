import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { ProfileService } from "@/services/profileService";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const ProfileInfoSection: React.FC = () => {
  const { user, profile } = useAuth();
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const isAdmin = profile?.role === "admin" || profile?.role === "owner";

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || "");
      setUsername(profile.username || "");
      setEmail(user?.email || "");
    }
  }, [profile, user?.email]);

  const handleSave = async () => {
    if (!user?.id) {
      toast.error("Usuario no autenticado");
      return;
    }

    // Validaciones básicas
    if (!fullName.trim()) {
      toast.error("El nombre completo es requerido");
      return;
    }

    if (!username.trim()) {
      toast.error("El nombre de usuario es requerido");
      return;
    }

    // Validar email si el usuario es admin y lo está cambiando
    if (isAdmin && email.trim() && email !== user?.email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        toast.error("El formato del correo electrónico no es válido");
        return;
      }
    }

    setIsLoading(true);
    try {
      console.log("Saving profile data:", {
        full_name: fullName.trim(),
        username: username.trim(),
        email: email.trim(),
      });

      // Actualizar perfil (nombre y username)
      const success = await ProfileService.updateProfile(user.id, {
        full_name: fullName.trim(),
        username: username.trim(),
      });

      if (!success) {
        throw new Error("No se pudo actualizar la información del perfil");
      }

      // Si es admin y cambió el email, actualizar en Supabase Auth
      if (isAdmin && email.trim() && email !== user?.email) {
        const { error: authError } = await supabase.auth.updateUser({
          email: email.trim(),
        });

        if (authError) {
          console.error("Error updating auth email:", authError);
          toast.error("Perfil actualizado, pero error al cambiar el correo: " + authError.message);
          setIsLoading(false);
          return;
        }
      }

      toast.success("Información actualizada correctamente");
      // Opcional: recargar después de un delay para ver los cambios
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (error: any) {
      console.error("Error updating profile:", error);
      toast.error("Error al actualizar la información: " + (error.message || "Error desconocido"));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="fullName">Nombre Completo</Label>
          <Input
            id="fullName"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Ingresa tu nombre completo"
            maxLength={100}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="username">Nombre de Usuario</Label>
          <Input
            id="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Ingresa tu nombre de usuario"
            maxLength={50}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="email">Correo Electrónico</Label>
        <Input
          id="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Ingresa tu correo electrónico"
          disabled={!isAdmin}
          className={isAdmin ? "" : "bg-muted"}
          maxLength={100}
        />
        <p className="text-sm text-muted-foreground">
          {isAdmin
            ? "Los administradores pueden cambiar su correo electrónico"
            : "El correo electrónico no se puede cambiar (solo administradores)"}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="role">Rol de Usuario</Label>
        <Input
          id="role"
          value={
            profile?.role === "admin"
              ? "Administrador"
              : profile?.role === "owner"
                ? "Propietario"
              : profile?.role === "tecnico"
                ? "Técnico"
                : "Usuario"
          }
          disabled
          className="bg-muted"
        />
        <p className="text-sm text-muted-foreground">
          El rol es asignado por el administrador del sistema
        </p>
      </div>

      <Button onClick={handleSave} disabled={isLoading} className="w-full md:w-auto">
        {isLoading ? "Guardando..." : "Guardar Cambios"}
      </Button>
    </div>
  );
};

export default ProfileInfoSection;
