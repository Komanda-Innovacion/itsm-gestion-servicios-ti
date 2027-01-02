import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ProfileInfoSection from "@/components/profile/ProfileInfoSection";
import PasswordSection from "@/components/profile/PasswordSection";
import AvatarSection from "@/components/profile/AvatarSection";
import ThemeSection from "@/components/profile/ThemeSection";
import { PushNotificationSection } from "@/components/profile/PushNotificationSection";

const TAB_TRIGGER_CLASS =
  "text-xs text-slate-400 transition-colors data-[state=active]:bg-indigo-500/10 data-[state=active]:text-slate-100 data-[state=active]:shadow-none focus-visible:ring-indigo-500/30 focus-visible:ring-offset-0 sm:text-sm";

const TAB_CONTENT_CLASS = "focus-visible:ring-indigo-500/30 focus-visible:ring-offset-0";

const Profile: React.FC = () => {
  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <div className="mb-6">
        <h1 className="type-page-title">Perfil de usuario</h1>
        <p className="type-meta mt-2">
          Gestiona tu información personal y configuraciones de cuenta
        </p>
      </div>

      <Tabs defaultValue="personal" className="space-y-6">
        <TabsList className="grid h-auto w-full grid-cols-2 border border-white/10 bg-white/[0.03] p-1 md:grid-cols-4">
          <TabsTrigger value="personal" className={TAB_TRIGGER_CLASS}>
            Info Personal
          </TabsTrigger>
          <TabsTrigger value="avatar" className={TAB_TRIGGER_CLASS}>
            Avatar
          </TabsTrigger>
          <TabsTrigger value="password" className={TAB_TRIGGER_CLASS}>
            Contraseña
          </TabsTrigger>
          <TabsTrigger value="preferences" className={TAB_TRIGGER_CLASS}>
            Preferencias
          </TabsTrigger>
        </TabsList>

        <TabsContent value="personal" className={TAB_CONTENT_CLASS}>
          <Card>
            <CardHeader>
              <CardTitle>Información Personal</CardTitle>
              <CardDescription>Actualiza tu nombre completo y nombre de usuario</CardDescription>
            </CardHeader>
            <CardContent>
              <ProfileInfoSection />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="avatar" className={TAB_CONTENT_CLASS}>
          <Card>
            <CardHeader>
              <CardTitle>Foto de Perfil</CardTitle>
              <CardDescription>Cambia tu foto de perfil o avatar</CardDescription>
            </CardHeader>
            <CardContent>
              <AvatarSection />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="password" className={TAB_CONTENT_CLASS}>
          <Card>
            <CardHeader>
              <CardTitle>Cambiar Contraseña</CardTitle>
              <CardDescription>
                Actualiza tu contraseña para mantener tu cuenta segura
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PasswordSection />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preferences" className={`space-y-6 ${TAB_CONTENT_CLASS}`}>
          <Card>
            <CardHeader>
              <CardTitle>Preferencias</CardTitle>
              <CardDescription>
                Configura la apariencia y comportamiento de la aplicación
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ThemeSection />
            </CardContent>
          </Card>

          <PushNotificationSection />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Profile;
