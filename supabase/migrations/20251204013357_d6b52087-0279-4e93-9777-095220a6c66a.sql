-- Delete all test tickets (cleanup)
DELETE FROM ticket_comments WHERE ticket_id IN (SELECT id FROM tickets WHERE title LIKE '%test%' OR title LIKE 'Re:%');
DELETE FROM ticket_attachments WHERE ticket_id IN (SELECT id FROM tickets WHERE title LIKE '%test%' OR title LIKE 'Re:%');
DELETE FROM ticket_notifications WHERE ticket_id IN (SELECT id FROM tickets WHERE title LIKE '%test%' OR title LIKE 'Re:%');
DELETE FROM tickets WHERE title LIKE '%test%' OR title LIKE 'Re:%';