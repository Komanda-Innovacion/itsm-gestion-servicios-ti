import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TicketCategoriesSettings } from "@/components/helpdesk/settings/TicketCategoriesSettings";
import { HelpdeskClientsSettings } from "@/components/helpdesk/settings/HelpdeskClientsSettings";
import {
  AccountsManagement,
  BranchesManagement,
  PoliciesManagement,
  ContactsManagement,
} from "@/components/helpdesk/settings/b2b";

export default function HelpdeskSettings() {
  return (
    <div className="space-y-4 md:space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Configuración del Help Desk</h1>
        <p className="text-sm md:text-base text-muted-foreground">
          Administra categorías, cuentas, sucursales, pólizas, contactos y configuraciones generales
        </p>
      </div>

      <Tabs defaultValue="categories" className="space-y-4 md:space-y-6">
        <TabsList className="w-full grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 sm:w-auto sm:inline-flex">
          <TabsTrigger value="categories">Categorías</TabsTrigger>
          <TabsTrigger value="accounts">Cuentas</TabsTrigger>
          <TabsTrigger value="branches">Sucursales</TabsTrigger>
          <TabsTrigger value="policies">Pólizas</TabsTrigger>
          <TabsTrigger value="contacts">Contactos</TabsTrigger>
          <TabsTrigger value="clients">Clientes (Legacy)</TabsTrigger>
        </TabsList>

        <TabsContent value="categories" className="space-y-4">
          <TicketCategoriesSettings />
        </TabsContent>

        <TabsContent value="accounts" className="space-y-4">
          <AccountsManagement />
        </TabsContent>

        <TabsContent value="branches" className="space-y-4">
          <BranchesManagement />
        </TabsContent>

        <TabsContent value="policies" className="space-y-4">
          <PoliciesManagement />
        </TabsContent>

        <TabsContent value="contacts" className="space-y-4">
          <ContactsManagement />
        </TabsContent>

        <TabsContent value="clients" className="space-y-4">
          <HelpdeskClientsSettings />
        </TabsContent>
      </Tabs>
    </div>
  );
}
