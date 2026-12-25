import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, migrate } from '../server/db.js';
import { createApp } from '../server/app.js';
import { createMailer } from '../server/lib/mailer.js';

async function startInstance(db) {
  const app = createApp({ db, mailer: createMailer(db, { delayMs: 25 }) });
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

test('concurrent submissions with the same submission_id create one lead and send one email', async () => {
  const db = openDb(':memory:');
  migrate(db);
  const instanceA = await startInstance(db);
  const instanceB = await startInstance(db);

  try {
    const payload = {
      name: 'Riya Sharma',
      email: 'riya@mail.example',
      message: 'Please call me back.',
      team: 'sales',
      submission_id: 'sub-12345',
    };

    const [resA, resB] = await Promise.all([
      instanceA.request('/api/leads', { method: 'POST', body: payload }),
      instanceB.request('/api/leads', { method: 'POST', body: payload }),
    ]);

    assert.ok(resA.status === 200 || resA.status === 201, `Unexpected status from instanceA: ${resA.status}`);
    assert.ok(resB.status === 200 || resB.status === 201, `Unexpected status from instanceB: ${resB.status}`);

    const leadCount = db.prepare('SELECT COUNT(*) AS n FROM leads').get().n;
    const emailCount = db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n;

    assert.equal(leadCount, 1, `Expected 1 lead, found ${leadCount}`);
    assert.equal(emailCount, 1, `Expected 1 thank-you email, found ${emailCount}`);
    assert.equal(resA.body.id, resB.body.id);
  } finally {
    await instanceA.close();
    await instanceB.close();
  }
});
