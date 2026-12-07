-- Update the newsletter open_count based on actual recipient data
UPDATE newsletters n
SET open_count = (
  SELECT COUNT(*) 
  FROM newsletter_recipients nr 
  WHERE nr.newsletter_id = n.id 
  AND nr.opened_at IS NOT NULL
)
WHERE n.id = '54880a8f-45f6-409f-b175-2f5c6cc2abdd';