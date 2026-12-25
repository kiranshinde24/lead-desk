import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

test('GET /api/leads avoids N+1 queries and returns owner_name and notes_count', async () => {
  const t = await startTestServer();
  try {
    addUser(t.db, { id: 1, role: 'admin', team: 'sales' });
    addUser(t.db, { id: 2, role: 'member', team: 'sales' });

    const insertLead = t.db.prepare(
      'INSERT INTO leads (name, email, message, team, owner_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    );
    const insertNote = t.db.prepare(
      'INSERT INTO notes (lead_id, author_id, body, content, created_at) VALUES (?, ?, ?, ?, ?)',
    );

    const leadCount = 50;
    const baseTime = Date.parse('2026-12-25T10:00:00.000Z');
    for (let i = 0; i < leadCount; i++) {
      const ownerId = i % 3 === 0 ? null : 2;
      const createdAt = new Date(baseTime + i * 1000).toISOString();
      const { lastInsertRowid } = insertLead.run(`Lead ${i}`, `lead${i}@mail.example`, 'Hello', 'sales', ownerId, createdAt);
      for (let n = 0; n < i % 3; n++) {
        insertNote.run(lastInsertRowid, 2, `Note ${n + 1}`, `Note ${n + 1}`, createdAt);
      }
    }

    const originalPrepare = t.db.prepare.bind(t.db);
    let queryCount = 0;
    t.db.prepare = (sql) => {
      queryCount += 1;
      return originalPrepare(sql);
    };

    let res;
    try {
      res = await t.request('/api/leads', { userId: 1 });
    } finally {
      t.db.prepare = originalPrepare;
    }

    assert.equal(res.status, 200);
    assert.equal(res.body.length, leadCount);
    // Most recent lead is i = 49: owner_id = 2, 49 % 3 = 1 note.
    assert.equal(res.body[0].name, 'Lead 49');
    assert.equal(res.body[0].owner_name, 'User 2');
    assert.equal(res.body[0].notes_count, 1);
    // Lead 48: owner_id = null, 48 % 3 = 0 notes.
    assert.equal(res.body[1].name, 'Lead 48');
    assert.equal(res.body[1].owner_name, null);
    assert.equal(res.body[1].notes_count, 0);

    // 1 query for requireUser + 1 query for the leads list with owner name and note count.
    assert.ok(
      queryCount <= 2,
      `Expected at most 2 database queries for GET /api/leads (${leadCount} leads), but ran ${queryCount}`,
    );
  } finally {
    await t.close();
  }
});
