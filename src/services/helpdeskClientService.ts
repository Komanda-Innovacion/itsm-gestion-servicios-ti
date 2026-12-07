import { helpdeskClientRepository } from "@/repositories/HelpdeskClientRepository";
import { HelpdeskClient } from "@/types/helpdesk";

export const helpdeskClientService = {
  async fetchClients() {
    return helpdeskClientRepository.fetchAllWithRelations();
  },

  async fetchClientById(clientId: string) {
    return helpdeskClientRepository.fetchByIdWithRelations(clientId);
  },

  async createClient(clientData: Partial<HelpdeskClient>) {
    return helpdeskClientRepository.create(clientData);
  },

  async updateClient(clientId: string, updates: Partial<HelpdeskClient>) {
    return helpdeskClientRepository.update(clientId, updates);
  },

  async deleteClient(clientId: string) {
    return helpdeskClientRepository.delete(clientId);
  },

  async searchClients(query: string) {
    return helpdeskClientRepository.search(query);
  },
};

export type { HelpdeskClient };
