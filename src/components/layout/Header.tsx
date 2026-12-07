import React from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import UserProfile from "./UserProfile";
import { useAuth } from "@/contexts/AuthContext";
import { Link } from "react-router-dom";
import { NotificationBell } from "./NotificationBell";
import { usePlatformIdentity } from "@/hooks/usePlatformIdentity";
const Header: React.FC = () => {
  const { user } = useAuth();
  const { data: identidad } = usePlatformIdentity();
  const organizacion = identidad?.nombre_organizacion?.trim();
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b bg-background px-4 md:px-6">
      <div className="flex flex-1 items-center justify-between">
        <div className="hidden md:block">
          <h1 className="mx-[29px] text-lg font-semibold">{organizacion || "Gestión tecnológica"}</h1>
        </div>

        <div className="md:hidden">
          <h1 className="text-lg font-semibold">{organizacion || "Gestión tecnológica"}</h1>
        </div>

        <div className="ml-auto flex items-center gap-2 sm:gap-4">
          <div className="hidden md:flex md:w-64">
            <Input
              placeholder="Buscar..."
              className="bg-muted/50 border-muted rounded-full"
              aria-label="Buscar en el sistema"
            />
          </div>

          <NotificationBell />

          {user ? (
            <UserProfile />
          ) : (
            <Button asChild variant="ghost" size="sm">
              <Link to="/auth">Iniciar Sesión</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
};
export default Header;
