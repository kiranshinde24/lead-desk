# Incidents

## 1. Late-Night Leads Missing from Summary

**How I found it:**
I tested the daily summary with the server timezone set to UTC. Leads received at 12:00 AM, 1:30 AM, and 5:29 AM IST were missing from the summary.

**Cause:**
The start time did not include the IST timezone, while the end time did. The app assumed AWS Lambda runs in IST, but it actually runs in UTC. This skipped the first 5 hours and 30 minutes of each IST day.

**Fix:**
Added the `+05:30` timezone to the start time in `server/lib/digest.js` and fixed the misleading comment.

**Test:** `test/digest.test.js`

The tests passed in both `UTC` and `Asia/Kolkata` timezones.

## 2. Today's Leads Counter Drops to Zero

**How I found it:**
I tested two app copies connected to the same database. When I added a lead through one copy, that copy showed `1` while the other still showed `0`.

I also tested at 2:00 AM IST, where both copies showed `0` instead of `2`.

**Cause:**
The `leadsToday` counter was kept in memory. Each Lambda copy had its own separate count, and lost it whenever it restarted.

The app also used the server's local date instead of the IST date.

**Fix:**
Removed the in-memory counter from `server/app.js`.

`/api/stats` now counts today's leads directly from the database using the IST date.

**Test:** `test/stats.test.js`


## 3. Slow Leads List

**How I found it:**
I tested the leads API with 50 leads and counted the database queries.

It ran 85 queries. Since each query takes about 10 ms in production, 400 leads would take over 6.5 seconds to load.

**Cause:**
The app ran separate queries for each lead's owner name and note count, so more leads meant many more queries.

**Fix:**
Updated `/api/leads` in `server/app.js` to fetch leads, owner names, and note counts together in one query using `LEFT JOIN` and `GROUP BY`.

This reduced the total queries from 85 down to 2 for 50 leads.

**Test:** `test/leads-perf.test.js`

## 4. Users Could Access Other Users' Leads

**How I found it:**
I tested the app with admin, sales manager, and sales member accounts.

The sales manager could see leads from another team. A sales member could also open a colleague's lead using its ID.

**Cause:**
In `server/lib/access.js`, managers were given the same full access as admins.

In `server/app.js`, the view-lead and add-note routes did not check permissions at all.

**Fix:**
Restricted managers to their own team's leads in `server/lib/access.js`.

Added the same permission check to both the view-lead and add-note routes in `server/app.js`. Blocked requests now return `404` and do not save any note.

**Test:** `test/access.test.js`

## 5. Notes Were Empty After Migration

**How I found it:**
I created a test database with only migrations `1` and `2`, added two notes, and then ran the remaining migrations.

After migrating, the old notes showed up empty.

**Cause:**
Migration `3` added the new `content` column, then ran `WHERE content IS NOT NULL` instead of `WHERE content IS NULL`, so none of the old notes were copied over.

`server/seed.js` also only saved text in `body`, leaving `content` empty on sample notes.

**Fix:**
Added migration `004_backfill_notes_content.sql` to copy `body` into `content` wherever `content` is `NULL`.

Updated `server/seed.js` to save text in both columns for new sample notes.

Migration `003` was not changed because it already ran in production.

**Test:** `test/notes-migration.test.js`

## 6. Duplicate Leads and Duplicate Thank-You Emails

**How I found it:**
I tested sending the same form submission ID at the same time to two app copies sharing one database. Both requests went through, creating 2 leads and sending 2 thank-you emails.

I also checked the local database for existing duplicate submission IDs and found none (`0` out of 400 leads).

**Cause:**
- The form in `web/src/EnquiryForm.jsx` did not disable the Send button while submitting, so double-taps sent the same submission twice.
- The `submission_id` column had no unique rule in the database, so duplicate rows were allowed.
- `POST /api/leads` in `server/app.js` sent the thank-you email before saving the lead and never checked for duplicates.

**Fix:**
Added migration `005_unique_submission_id.sql` to keep all old leads, clear repeated submission IDs on extra copies, and make non-null submission IDs unique.

Updated `POST /api/leads` in `server/app.js` to save the lead first using `ON CONFLICT (submission_id) WHERE submission_id IS NOT NULL DO NOTHING`, and send the thank-you email only when a new lead is inserted.

Disabled the Send button in `web/src/EnquiryForm.jsx` while a submission is sending.

**Test:** `test/duplicate-leads.test.js`
