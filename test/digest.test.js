import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';

function insertLeadAt(db, { name, email, createdAt }) {
  db.prepare('INSERT INTO leads (name, email, message, team, created_at) VALUES (?, ?, ?, ?, ?)').run(
    name,
    email,
    'Enquiry message',
    'sales',
    createdAt,
  );
}

for (const { tz, expectedOffset } of [
  { tz: 'UTC', expectedOffset: 0 },
  { tz: 'Asia/Kolkata', expectedOffset: -330 },
]) {
  test(`morning digest covers the full previous IST day (12:00 AM to 11:59:59.999 PM IST) when server timezone is ${tz}`, async () => {
    const previousTz = process.env.TZ;
    process.env.TZ = tz;

    let t;
    try {
      assert.equal(new Date('2026-12-24T00:00:00').getTimezoneOffset(), expectedOffset);

      // Scheduler fires at 9:00 AM IST on 2026-12-25 (03:30:00Z).
      const now = new Date('2026-12-25T09:00:00+05:30');
      t = await startTestServer({ clock: () => now });

      // Previous IST day is 2026-12-24:
      //   Start: 2026-12-24T00:00:00.000+05:30 === 2026-12-23T18:30:00.000Z
      //   End:   2026-12-24T23:59:59.999+05:30 === 2026-12-24T18:29:59.999Z
      const leads = [
        { name: 'Before Start', email: 'before@mail.example', createdAt: '2026-12-23T18:29:59.999Z', expected: false }, // 2026-12-23 23:59:59.999 IST
        { name: 'Exact Midnight Start', email: 'start@mail.example', createdAt: '2026-12-23T18:30:00.000Z', expected: true }, // 2026-12-24 00:00:00.000 IST
        { name: 'Late Night 1:30 AM IST', email: 'late@mail.example', createdAt: '2026-12-23T20:00:00.000Z', expected: true }, // 2026-12-24 01:30:00.000 IST
        { name: 'Just Before 5:30 AM IST', email: 'preutc@mail.example', createdAt: '2026-12-23T23:59:59.999Z', expected: true }, // 2026-12-24 05:29:59.999 IST
        { name: 'Midday IST', email: 'midday@mail.example', createdAt: '2026-12-24T06:30:00.000Z', expected: true }, // 2026-12-24 12:00:00.000 IST
        { name: 'End Of Day IST', email: 'end@mail.example', createdAt: '2026-12-24T18:29:59.999Z', expected: true }, // 2026-12-24 23:59:59.999 IST
        { name: 'Next Midnight Start', email: 'next@mail.example', createdAt: '2026-12-24T18:30:00.000Z', expected: false }, // 2026-12-25 00:00:00.000 IST
      ];

      for (const lead of leads) insertLeadAt(t.db, lead);

      const res = await t.request('/api/internal/digest', { method: 'POST' });
      assert.equal(res.status, 200);
      assert.equal(res.body.date, '2026-12-24');

      const expectedNames = leads.filter((l) => l.expected).map((l) => l.name);
      const actualNames = res.body.leads.map((l) => l.name);

      assert.deepEqual(actualNames, expectedNames);
      assert.equal(res.body.count, expectedNames.length);
    } finally {
      if (t) await t.close();
      if (previousTz === undefined) delete process.env.TZ;
      else process.env.TZ = previousTz;
    }
  });
}
