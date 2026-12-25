# Incidents

## Setup issue: tests did not run
`node --test test/` failed on Node 24, so I changed the script to `node --test`.

## 1. Late-night leads missing from summary
**How I found it:** A test with the server in UTC missed leads from 12:00 to 5:29 AM IST.
**Cause:** The start time had no time zone, so a UTC server read it as 5:30 AM IST. The README says Lambda uses IST, but its default is UTC.
**Fix:** Added the +05:30 offset to the start time.
**Test:** test/digest.test.js

## 2. Leads today counter drops to zero
**How I found it:** The README says Lambda runs several copies. I tested two app copies on one database.
**Cause:** Each copy kept its own count in memory and used the server's date.
**Fix:** Counted today's leads (IST day) from the database.
**Test:** test/stats.test.js
Note: this fix was committed together with problem 3 (commit 8424a50).

## 3. Slow leads list
**How I found it:** A test showed 85 database queries for 50 leads.
**Cause:** Owner name and notes count were queried separately for each lead.
**Fix:** Fetched everything in one query.
**Test:** test/leads-perf.test.js

## 4. Users could access other leads
**How I found it:** Ravi (sales manager) could see accounts leads. Tests also showed a member could open a colleague's lead.
**Cause:** Managers had admin access. Viewing and adding notes did not check access.
**Fix:** Limited managers to their team and applied the access rule to list, view and add note.
**Test:** test/access.test.js

## 5. Notes empty after migration
**How I found it:** A test created notes before migration 003, and their text came back empty.
**Cause:** Migration 003 used IS NOT NULL instead of IS NULL, so it copied nothing. seed.js also did not fill content.
**Fix:** Added migration 004 to copy the old text and updated seed.js.
**Test:** test/notes-migration.test.js