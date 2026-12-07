import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TicketCategoriesSettings } from "@/components/helpdesk/settings/TicketCategoriesSettings";
import { HelpdeskClientsSettings } from "@/components/helpdesk/settings/HelpdeskClientsSettings";

export default function HelpdeskSettings() {
  return (
    <div className="space-y-4 md:space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Configuración del Help Desk</h1>
        <p className="text-sm md:text-base text-muted-foreground">
          Administra categorías, clientes y configuraciones generales
        </p>
      </div>

      <Tabs defaultValue="categories" className="space-y-4 md:space-y-6">
        <TabsList className="w-full grid grid-cols-2 sm:w-auto sm:inline-flex">
          <TabsTrigger value="categories">Categorías</TabsTrigger>
          <TabsTrigger value="clients">Clientes</TabsTrigger>
        </TabsList>

        <TabsContent value="categories" className="space-y-4">
          <TicketCategoriesSettings />
        </TabsContent>

        <TabsContent value="clients" className="space-y-4">
          <HelpdeskClientsSettings />
        </TabsContent>
      </Tabs>
    </div>
  );
}
