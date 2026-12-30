import React, { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Shield, User, MessageSquareHeart } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  initializeUserback,
  isUserbackEnabled,
  openUserbackFeedback,
} from "@/services/userbackService";
import { toast } from "sonner";

const UserProfile: React.FC = () => {
  const { user, profile, signOut, isAdmin, isTechnician, isAuditor, isOwner } = useAuth();
  const navigate = useNavigate();
  const [feedbackLoading, setFeedbackLoading] = useState(false);

  const getInitials = (name: string) => {
    return name
      ? name
          .split(" ")
          .map((n) => n[0])
          .join("")
          .toUpperCase()
          .substring(0, 2)
      : "U";
  };

  const displayName = profile?.full_name || user?.email;
  const initials = profile?.full_name
    ? getInitials(profile.full_name)
    : user?.email?.substring(0, 2).toUpperCase();

  // Determinamos el rol a mostrar
  const userRole = isOwner
    ? "Propietario"
    : isAdmin
      ? "Administrador"
      : isAuditor
        ? "Auditor"
        : isTechnician
          ? "Técnico"
          : "Usuario";

  // Icono de rol
  const RoleIcon = isAdmin ? Shield : User;

  const handleSignOut = () => {
    signOut();
  };

  const handleProfileClick = () => {
    navigate("/perfil");
  };

  const handleSettingsClick = () => {
    navigate("/configuracion");
  };

  const handleFeedbackClick = async () => {
    if (!user) return;
    if (!isUserbackEnabled()) {
      toast.error("El módulo de feedback no está configurado.");
      return;
    }
    setFeedbackLoading(true);
    try {
      const userData = {
        id: user.id,
        info: {
          name: profile?.full_name || user.email || "Usuario",
          email: user.email || "",
          ...(profile?.role ? { role: profile.role } : {}),
        },
      };
      await initializeUserback(userData);
      await openUserbackFeedback();
    } catch (error) {
      toast.error("No fue posible abrir el formulario de feedback.");
    } finally {
      setFeedbackLoading(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full">
          <Avatar className="h-8 w-8">
            <AvatarImage src={profile?.avatar_url} />
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-medium leading-none">{displayName}</p>
            <p className="type-meta leading-none">{user?.email}</p>
            <div className="flex items-center text-xs text-muted-foreground mt-1">
              <RoleIcon className="h-3 w-3 mr-1" />
              <span>Rol: {userRole}</span>
            </div>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleProfileClick}>Perfil</DropdownMenuItem>
        <DropdownMenuItem onClick={handleSettingsClick}>Configuración</DropdownMenuItem>
        {isAdmin && (
          <>
            <DropdownMenuItem
              onClick={handleFeedbackClick}
              disabled={feedbackLoading}
              className="text-accent focus:text-accent"
            >
              <MessageSquareHeart className="mr-2 h-4 w-4" />
              <span>Feedback</span>
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleSignOut}>Cerrar sesión</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default UserProfile;
