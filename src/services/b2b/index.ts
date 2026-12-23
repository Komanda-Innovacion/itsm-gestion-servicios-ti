// B2B Services - Cuentas, Sucursales, Pólizas, Contactos
export { accountService } from "../accountService";
export { branchService } from "../branchService";
export { policyPlanService } from "../policyPlanService";
export { servicePolicyService } from "../servicePolicyService";
export { contactService } from "../contactService";
export { ticketPriorityService } from "../ticketPriorityService";

export type {
  Account,
  Branch,
  PolicyPlan,
  ServicePolicy,
  Contact,
  ContactBranch,
  AccessibleBranch,
  TicketPriorityCalculation,
  IncidentSeverity,
  CalculatedPriority,
} from "@/types/helpdesk";