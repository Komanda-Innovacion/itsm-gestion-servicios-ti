import React from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import UserProfile from "./UserProfile";
import { useAuth } from "@/contexts/AuthContext";
import { Link, useLocation } from "react-router-dom";
import { NotificationBell } from "./NotificationBell";
import { obtenerMigasRuta } from "./breadcrumbs";

const Header: React.FC = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const migas = obtenerMigasRuta(pathname);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b border-border/70 bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 md:px-6">
      <nav aria-label="Ruta de navegación" className="flex min-w-0 flex-1 items-center">
        <ol className="flex min-w-0 items-center gap-1.5 text-[13px]">
          {migas.map((miga, indice) => {
            const esUltima = indice === migas.length - 1;
            return (
              <li
                key={`${miga}-${indice}`}
                className="flex min-w-0 items-center gap-1.5"
              >
                {indice > 0 && (
                  <span aria-hidden="true" className="select-none text-muted-foreground/40">
                    /
                  </span>
                )}
                {esUltima ? (
                  <span
                    aria-current="page"
                    className="truncate font-medium text-foreground"
                  >
                    {miga}
                  </span>
                ) : (
                  <span className="truncate text-muted-foreground">{miga}</span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <div className="hidden md:flex md:w-64">
          <Input
            placeholder="Buscar..."
            className="h-9 rounded-full border-muted bg-muted/50"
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
    </header>
  );
};
export default Header;
