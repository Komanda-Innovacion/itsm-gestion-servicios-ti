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
import {
  LogOut,
  MessageSquareHeart,
  Settings,
  Shield,
  User,
  UserRound,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  initializeUserback,
  isUserbackEnabled,
  openUserbackFeedback,
} from "@/services/userbackService";
import { toast } from "sonner";

const menuItemClass =
  "cursor-pointer gap-2 rounded-lg text-slate-300 transition-colors focus:bg-white/[0.06] focus:text-slate-100 data-[highlighted]:bg-white/[0.06] data-[highlighted]:text-slate-100";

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

  const RoleIcon = isOwner ? Shield : User;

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
    } catch {
      toast.error("No fue posible abrir el formulario de feedback.");
    } finally {
      setFeedbackLoading(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 rounded-full p-0 hover:bg-transparent hover:ring-2 hover:ring-white/20 transition-all focus-visible:ring-2 focus-visible:ring-indigo-500/40"
        >
          <Avatar className="h-8 w-8">
            <AvatarImage src={profile?.avatar_url} />
            <AvatarFallback className="bg-white/[0.06] text-xs text-slate-200">
              {initials}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-60 rounded-xl border border-white/10 bg-[#131722] p-1.5 text-slate-200 shadow-2xl shadow-black/80"
      >
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1.5 px-1.5 py-1">
            <p className="truncate text-sm font-medium leading-none text-slate-100">
              {displayName}
            </p>
            <p className="truncate text-xs leading-none text-slate-500">{user?.email}</p>
            <div className="pt-1">
              <span className="inline-flex items-center gap-1 rounded-full border border-indigo-500/20 bg-indigo-500/10 px-2 py-0.5 text-[11px] text-indigo-400">
                <RoleIcon className="h-3 w-3" />
                {userRole}
              </span>
            </div>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-white/[0.08]" />
        <DropdownMenuItem className={menuItemClass} onClick={handleProfileClick}>
          <UserRound className="h-4 w-4 text-slate-400" />
          <span>Perfil</span>
        </DropdownMenuItem>
        <DropdownMenuItem className={menuItemClass} onClick={handleSettingsClick}>
          <Settings className="h-4 w-4 text-slate-400" />
          <span>Configuración</span>
        </DropdownMenuItem>
        {isAdmin && (
          <DropdownMenuItem
            onClick={handleFeedbackClick}
            disabled={feedbackLoading}
            className={menuItemClass}
          >
            <MessageSquareHeart className="h-4 w-4 text-slate-400" />
            <span>Feedback</span>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator className="bg-white/[0.08]" />
        <DropdownMenuItem className={menuItemClass} onClick={handleSignOut}>
          <LogOut className="h-4 w-4 text-slate-400" />
          <span>Cerrar sesión</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default UserProfile;
