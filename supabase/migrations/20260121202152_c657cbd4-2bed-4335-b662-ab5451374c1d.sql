-- Reset the failed recipient to pending status for retry
UPDATE newsletter_recipients 
SET status = 'pending', sent_at = NULL 
WHERE newsletter_id = '2c900fd8-66a2-4a29-adeb-2d9710cc5b28';

-- Reset newsletter status to draft
UPDATE newsletters 
SET status = 'draft' 
WHERE id = '2c900fd8-66a2-4a29-adeb-2d9710cc5b28';