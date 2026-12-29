import React from "react";
import { Outlet } from "react-router-dom";
import { SidebarProvider, useSidebar } from "@/components/ui/sidebar";
import AppSidebar from "./AppSidebar";
import Header from "./Header";
import AppFooter from "@/components/common/AppFooter";
import ModuleAccessGuard from "@/components/auth/ModuleAccessGuard";
import { Button } from "@/components/ui/button";
import { Menu, X } from "lucide-react";

// Botón flotante para abrir/cerrar sidebar en móvil
const MobileSidebarToggle = () => {
  const { isMobile, openMobile, setOpenMobile } = useSidebar();

  if (!isMobile) return null;

  return (
    <>
      {/* Overlay oscuro cuando el sidebar está abierto */}
      {openMobile && (
        <div
          className="fixed inset-0 bg-black/50 z-40 transition-opacity duration-300"
          onClick={() => setOpenMobile(false)}
        />
      )}

      {/* Botón flotante */}
      <Button
        variant="default"
        size="icon"
        className={`fixed z-50 rounded-full shadow-lg transition-[left,opacity,background-color] duration-300 ease-out-expo ${
          openMobile
            ? "left-[calc(var(--sidebar-width)-12px)] top-4 bg-destructive hover:bg-destructive/90"
            : "left-4 bottom-20 md:bottom-4 bg-primary hover:bg-primary/90"
        }`}
        onClick={() => setOpenMobile(!openMobile)}
      >
        {openMobile ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </Button>
    </>
  );
};

// Botón para colapsar sidebar en desktop
const DesktopSidebarToggle = () => {
  const { isMobile, state, toggleSidebar } = useSidebar();

  if (isMobile || state !== "collapsed") return null;

  return (
    <Button
      variant="outline"
      size="icon"
      className="fixed left-4 top-20 z-40 rounded-full shadow-md bg-background hover:bg-accent"
      onClick={toggleSidebar}
    >
      <Menu className="h-5 w-5" />
    </Button>
  );
};

const AppLayout: React.FC = () => {
  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background" data-app-shell>
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <Header />
          <main className="flex-1 overflow-y-auto p-4 md:p-6">
            <ModuleAccessGuard>
              <Outlet />
            </ModuleAccessGuard>
          </main>
          <AppFooter variant="app" />
        </div>
        <MobileSidebarToggle />
        <DesktopSidebarToggle />
      </div>
    </SidebarProvider>
  );
};

export default AppLayout;
