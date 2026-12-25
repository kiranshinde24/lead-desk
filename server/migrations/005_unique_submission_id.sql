-- Preserve all existing leads, clear repeated submission_id on extra copies (keeping the earliest id),
-- then enforce uniqueness for non-null submission_id values.
UPDATE leads
SET submission_id = NULL
WHERE submission_id IS NOT NULL
  AND id NOT IN (
    SELECT MIN(id)
    FROM leads
    WHERE submission_id IS NOT NULL
    GROUP BY submission_id
  );

CREATE UNIQUE INDEX idx_leads_submission_id
ON leads (submission_id)
WHERE submission_id IS NOT NULL;
