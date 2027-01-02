import React, { Suspense } from "react";
import { Outlet } from "react-router-dom";
import { RouteFallback } from "@/components/common/RouteFallback";
import { SidebarProvider } from "@/components/ui/sidebar";
import AppSidebar from "./AppSidebar";
import Header from "./Header";
import AppFooter from "@/components/common/AppFooter";
import ModuleAccessGuard from "@/components/auth/ModuleAccessGuard";
import { LocationProvider } from "@/contexts/LocationContext";

const AppLayout: React.FC = () => {
  return (
    <SidebarProvider>
      <LocationProvider>
        <div className="min-h-screen flex w-full bg-background" data-app-shell>
          <AppSidebar />
          <div className="flex-1 flex flex-col min-w-0">
            <Header />
            <main className="flex-1 overflow-y-auto p-4 md:p-6">
              <ModuleAccessGuard>
                <Suspense
                  fallback={
                    <RouteFallback className="min-h-[calc(100vh-8rem)] rounded-xl" />
                  }
                >
                  <Outlet />
                </Suspense>
              </ModuleAccessGuard>
            </main>
            <AppFooter variant="app" />
          </div>
        </div>
      </LocationProvider>
    </SidebarProvider>
  );
};

export default AppLayout;
