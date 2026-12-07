import { Bell, BellOff, Send, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { Badge } from "@/components/ui/badge";

export function PushNotificationSection() {
  const {
    isSupported,
    isSubscribed,
    isLoading,
    permission,
    pushError,
    subscribe,
    unsubscribe,
    testNotification,
  } = usePushNotifications();

  if (!isSupported) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5" />
            Notificaciones Push
          </CardTitle>
          <CardDescription>Tu navegador no soporta notificaciones push</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Para recibir notificaciones push, utiliza un navegador moderno como Chrome, Firefox,
            Edge o Safari (iOS 16.4+).
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bell className="h-5 w-5" />
          Notificaciones Push
          {isSubscribed ? (
            <Badge variant="default" className="ml-2">
              Activo
            </Badge>
          ) : (
            <Badge variant="secondary" className="ml-2">
              Inactivo
            </Badge>
          )}
        </CardTitle>
        <CardDescription>
          Recibe notificaciones instantáneas en tu dispositivo cuando hay actualizaciones en tus
          tickets
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Smartphone className="h-4 w-4" />
          <span>
            Estado del permiso:{" "}
            <Badge
              variant={
                permission === "granted"
                  ? "default"
                  : permission === "denied"
                    ? "destructive"
                    : "secondary"
              }
            >
              {permission === "granted"
                ? "Permitido"
                : permission === "denied"
                  ? "Denegado"
                  : "Sin solicitar"}
            </Badge>
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {isSubscribed ? (
            <>
              <Button variant="outline" onClick={unsubscribe} disabled={isLoading}>
                <BellOff className="h-4 w-4 mr-2" />
                Desactivar notificaciones
              </Button>
              <Button variant="secondary" onClick={testNotification} disabled={isLoading}>
                <Send className="h-4 w-4 mr-2" />
                Enviar prueba
              </Button>
            </>
          ) : (
            <Button onClick={subscribe} disabled={isLoading || permission === "denied"}>
              <Bell className="h-4 w-4 mr-2" />
              Activar notificaciones
            </Button>
          )}
        </div>

        {permission === "denied" && (
          <p className="text-sm text-destructive">
            Has bloqueado las notificaciones. Para activarlas, debes cambiar la configuración de tu
            navegador.
          </p>
        )}

        {/* El fallo de activación queda visible, no solo en un aviso efímero:
            sin esto el botón se queda apagado sin explicar por qué. */}
        {pushError && !isSubscribed && (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
          >
            <p className="font-medium text-destructive">{pushError.message}</p>
            {pushError.hint && <p className="mt-1 text-muted-foreground">{pushError.hint}</p>}
          </div>
        )}

        <div className="text-xs text-muted-foreground space-y-1">
          <p>• Recibirás notificaciones cuando se cree, asigne o actualice un ticket</p>
          <p>• Las notificaciones funcionan incluso con el navegador cerrado</p>
          <p>• Disponible en Windows, macOS, Android y iOS (Safari 16.4+)</p>
        </div>
      </CardContent>
    </Card>
  );
}
