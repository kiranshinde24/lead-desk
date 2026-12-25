import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, migrate } from '../server/db.js';
import { createApp } from '../server/app.js';
import { createMailer } from '../server/lib/mailer.js';

async function startInstance(db, { clock } = {}) {
  const app = createApp({ db, mailer: createMailer(db, { delayMs: 5 }), clock });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  async function request(path, { method = 'GET', body } = {}) {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  }

  return { request, close: () => new Promise((r) => server.close(r)) };
}

function insertLeadAt(db, { name, email, createdAt }) {
  db.prepare('INSERT INTO leads (name, email, message, team, created_at) VALUES (?, ?, ?, ?, ?)').run(
    name,
    email,
    'Enquiry message',
    'sales',
    createdAt,
  );
}

test('leadsToday is shared across two app instances using the same database', async () => {
  const db = openDb(':memory:');
  migrate(db);
  const instanceA = await startInstance(db);
  const instanceB = await startInstance(db);

  try {
    const createRes = await instanceA.request('/api/leads', {
      method: 'POST',
      body: { name: 'Shared Lead', email: 'shared@mail.example', message: 'Hello' },
    });
    assert.equal(createRes.status, 201);

    const statsA = await instanceA.request('/api/stats');
    const statsB = await instanceB.request('/api/stats');

    assert.equal(statsA.status, 200);
    assert.equal(statsB.status, 200);
    assert.deepEqual(statsA.body, { leadsToday: 1 });
    assert.deepEqual(statsB.body, { leadsToday: 1 });
  } finally {
    await instanceA.close();
    await instanceB.close();
  }
});

for (const { tz, expectedOffset } of [
  { tz: 'UTC', expectedOffset: 0 },
  { tz: 'Asia/Kolkata', expectedOffset: -330 },
]) {
  test(`leadsToday counts leads for the current IST day across instances when server timezone is ${tz}`, async () => {
    const previousTz = process.env.TZ;
    process.env.TZ = tz;

    const db = openDb(':memory:');
    migrate(db);
    // 2026-12-25 02:00:00 IST === 2026-12-24 20:30:00.000Z
    // (In UTC the calendar date is still 2026-12-24, while in IST it is 2026-12-25.)
    const now = new Date('2026-12-25T02:00:00+05:30');
    const instanceA = await startInstance(db, { clock: () => now });
    const instanceB = await startInstance(db, { clock: () => now });

    try {
      assert.equal(new Date('2026-12-25T00:00:00').getTimezoneOffset(), expectedOffset);

      insertLeadAt(db, { name: 'Yesterday End IST', email: 'yend@mail.example', createdAt: '2026-12-24T18:29:59.999Z' }); // 2026-12-24 23:59:59.999 IST (exclude)
      insertLeadAt(db, { name: 'Today Start IST', email: 'tstart@mail.example', createdAt: '2026-12-24T18:30:00.000Z' }); // 2026-12-25 00:00:00.000 IST (include)
      insertLeadAt(db, { name: 'Today 1:30 AM IST', email: 'tlate@mail.example', createdAt: '2026-12-24T20:00:00.000Z' }); // 2026-12-25 01:30:00.000 IST (include)
      insertLeadAt(db, { name: 'Tomorrow Start IST', email: 'next@mail.example', createdAt: '2026-12-25T18:30:00.000Z' }); // 2026-12-26 00:00:00.000 IST (exclude)

      const statsA = await instanceA.request('/api/stats');
      const statsB = await instanceB.request('/api/stats');

      assert.equal(statsA.status, 200);
      assert.equal(statsB.status, 200);
      assert.deepEqual(statsA.body, { leadsToday: 2 });
      assert.deepEqual(statsB.body, { leadsToday: 2 });
    } finally {
      await instanceA.close();
      await instanceB.close();
      if (previousTz === undefined) delete process.env.TZ;
      else process.env.TZ = previousTz;
    }
  });
}
