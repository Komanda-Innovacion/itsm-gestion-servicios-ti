-- Eliminar los tickets duplicados creados desde notificaciones del sistema
DELETE FROM ticket_notifications WHERE ticket_id IN ('0979179a-4013-4689-a3e7-733fb9d9bccc', '4ce5a9e4-0efb-4c61-8049-1734c54f46d9');
DELETE FROM ticket_comments WHERE ticket_id IN ('0979179a-4013-4689-a3e7-733fb9d9bccc', '4ce5a9e4-0efb-4c61-8049-1734c54f46d9');
DELETE FROM ticket_attachments WHERE ticket_id IN ('0979179a-4013-4689-a3e7-733fb9d9bccc', '4ce5a9e4-0efb-4c61-8049-1734c54f46d9');
DELETE FROM tickets WHERE id IN ('0979179a-4013-4689-a3e7-733fb9d9bccc', '4ce5a9e4-0efb-4c61-8049-1734c54f46d9');