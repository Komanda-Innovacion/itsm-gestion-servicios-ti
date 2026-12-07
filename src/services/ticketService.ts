/**
 * Ticket Service - Re-export for backward compatibility
 *
 * This module has been refactored into separate services following SRP:
 * - ticketCrudService: CRUD operations, stats, merge
 * - ticketCommentService: Comment management
 * - ticketAttachmentService: Attachment management
 *
 * Import individual services for better tree-shaking:
 * import { ticketCrudService } from '@/services/ticketCrudService';
 * import { ticketCommentService } from '@/services/ticketCommentService';
 * import { ticketAttachmentService } from '@/services/ticketAttachmentService';
 */

export { ticketCrudService } from "./ticketCrudService";
export { ticketCommentService } from "./ticketCommentService";
export { ticketAttachmentService } from "./ticketAttachmentService";
export { ticketHistoryService } from "./ticketHistoryService";

export * from "./ticketCrudService";
export * from "./ticketCommentService";
export * from "./ticketAttachmentService";
export * from "./ticketHistoryService";

import { ticketCrudService } from "./ticketCrudService";
import { ticketCommentService } from "./ticketCommentService";
import { ticketAttachmentService } from "./ticketAttachmentService";
import { ticketHistoryService } from "./ticketHistoryService";
import { TicketFilters, PaginatedTickets, TicketStats } from "./ticketCrudService";

export const ticketService = {
  ...ticketCrudService,
  ...ticketCommentService,
  ...ticketAttachmentService,
  ...ticketHistoryService,
};

export type { TicketFilters, PaginatedTickets, TicketStats };
