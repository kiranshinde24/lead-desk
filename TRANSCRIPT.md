## Prompts:

### Overview / Exploration
1. Read the README and code. Explain how the app works and which files relate to each of the 6 reported problems. Don't change any files yet. 1."Leads that come in late at night are missing from the next
morning's summary."
2 "The Leads today counter sometimes drops back to zero on the
live site. It works fine on the developer's laptop."
3 "The leads list takes several seconds to load now that we have a
few hundred leads."
4 "A sales manager says she can see leads that belong to the
Accounts team."
5 "After the latest database migration, the notes on every lead
show up empty."
6 "Some people get our thank-you message twice, and their lead
shows up twice in the list."

### Problem 1: Late-night leads missing from the morning summary
2. work on problem 1 late night leads are missing from the morning summary. production is aws lambda so assume the server clock is UTC but the day is IST, expain the cause, then write the failing test with timezone UTC inside the test. cover the start and end of previous IST day,including 12 am dont change code yer stop after the result
3. fix it with the smallest change in digest.js so it works in any server time zone. correct the wrong comment too. don't touch other problems. run all tests with TZ=UTC and TZ=Asia Kolkata behaviour covered. show the diff and explain it simply. don't commit

### Problem 2: Leads today counter drops to zero
4. now work on problem 2, the leads today counter sometimes drops to zero on the live site.explain the cause. write a failing test using two app instances sharing one database.
count by the IST day, in any server time zone. don't change app code and  stop after showing the test result
5. fix it with the change, count today's leads from the database using the IST day.it must work in any server time zone. remove the in-memory counter.don't touch other problems. run all tests, show the diff and explain it simply and don't commit

### Problem 3: Slow leads list
6. work only on problem 3 the leads list takes several seconds to load each database query costs about 10 ms in production.explain the cause, then write a failing test that counts database queries.don't change codeand stop after showing the test result
7. Fix the slow leads list change only app.js get get owner name and notes count in one query and add an index on notes lead_id  if needed.keep the output and access the same,run tests and show the diff.don't commit.

### Problem 4: Sales manager can see Accounts team leads
8. A sales manager can see Accounts team leads. Check server/lib/access.js and the lead routes in app.js, explain the cause with line numbers, then write a failing test for listing, viewing and adding notes to another team's lead. A blocked note must not be saved, and admin and member access should stay as intended. Don't change app code or commit. Show the test result and stop.
9. Fix it with the secure change for listing, viewing and adding notes. don't touch other problems or commit. run all tests, show the diff and explain it in simple words.

### Problem 5: Empty notes after migration
10. Notes on every lead show empty after the latest database migration find the cause, then write a failing test that creates notes before migration 3, runs the migrations and expects the old notes to still be readable also check whether seed.js creates notes that would appear empty don't edit migrations 1 to 3, don't change code yet, and don't commit. show the test result and stop
11. Add a new migration 4 that copies body into content only where content is NULL. Update seed.js so new sample notes also have content. Don't edit other migrations, dont touch other problems or commit run all tests, show the diff and explain it in simple words

### Problem 6: Duplicate leads and duplicate thank-you emails
12. Some people get the thank-you message twice and their lead appears twice. find the cause, then write a failing test that sends the same submission ID at the same time to two app instances sharing one database. Also check for existing duplicates, which could stop a unique index from being created. Don't change app code or add migrations yet, and don't commit. Exaplin the cause and why it happens in simple language
13. don't change any code yet. suggest two or three ways to fix problem . For each, explain in simple words how it works, its risks, how it handles existing duplicates and what happens if the email fails. recommend the smallest secure option and wait for my choice.
14. Fix the duplicate leads and duplicate thank-you emails using the option you recommended. Add a new migration that keeps all old leads, clears the repeated submission id on extra copies, then makes the ID unique. Save the lead first and send the email only if it is new. Disable Send while submitting. Don't change other code run tests and show the changes
15. Replace insert or ignore  with a normal insert ending in on conflict(submission_id) WHERE submission_id is not null do nothing. change nothing else. run all tests and show the diff
