import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ProfileInfoSection from "@/components/profile/ProfileInfoSection";
import PasswordSection from "@/components/profile/PasswordSection";
import AvatarSection from "@/components/profile/AvatarSection";
import ThemeSection from "@/components/profile/ThemeSection";
import { PushNotificationSection } from "@/components/profile/PushNotificationSection";

const Profile: React.FC = () => {
  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Perfil de Usuario</h1>
        <p className="text-muted-foreground mt-2">
          Gestiona tu información personal y configuraciones de cuenta
        </p>
      </div>

      <Tabs defaultValue="personal" className="space-y-6">
        <TabsList className="grid w-full grid-cols-2 md:grid-cols-4 h-auto">
          <TabsTrigger value="personal" className="text-xs sm:text-sm">
            Info Personal
          </TabsTrigger>
          <TabsTrigger value="avatar" className="text-xs sm:text-sm">
            Avatar
          </TabsTrigger>
          <TabsTrigger value="password" className="text-xs sm:text-sm">
            Contraseña
          </TabsTrigger>
          <TabsTrigger value="preferences" className="text-xs sm:text-sm">
            Preferencias
          </TabsTrigger>
        </TabsList>

        <TabsContent value="personal">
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

        <TabsContent value="avatar">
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

        <TabsContent value="password">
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

        <TabsContent value="preferences" className="space-y-6">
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
