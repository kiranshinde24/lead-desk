-- Backfill notes.content from notes.body where migration 003 missed NULL rows.
UPDATE notes SET content = body WHERE content IS NULL;
