import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AuditDashboard from "@/pages/AuditDashboard";
import AuditSettings from "@/pages/AuditSettings";
import { AuditImapPanel } from "@/components/audit/AuditImapPanel";

export default function AuditSettingsView() {
  return (
    <Tabs defaultValue="registro" className="space-y-4">
      <TabsList className="w-fit max-w-full overflow-x-auto overflow-y-hidden">
        <TabsTrigger value="registro">Registro de auditoría</TabsTrigger>
        <TabsTrigger value="imap">Correo IMAP</TabsTrigger>
        <TabsTrigger value="configuracion">Configuración</TabsTrigger>
      </TabsList>
      <TabsContent value="registro">
        <AuditDashboard />
      </TabsContent>
      <TabsContent value="imap">
        <AuditImapPanel />
      </TabsContent>
      <TabsContent value="configuracion">
        <AuditSettings />
      </TabsContent>
    </Tabs>
  );
}
