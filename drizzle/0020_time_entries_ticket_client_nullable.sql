-- Generic time tracking (tweaks queue item #2): no-ticket entries (on-site
-- hours, KLD-internal hours) need no ticket; client-scoped no-ticket
-- entries pick their client. Ticket entries still denormalize client_id
-- from the ticket at entry time.
ALTER TABLE "time_entries" ALTER COLUMN "ticket_id" DROP NOT NULL;
ALTER TABLE "time_entries" ALTER COLUMN "client_id" DROP NOT NULL;
