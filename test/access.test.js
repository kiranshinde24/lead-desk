import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

function seedAccessScenario(db) {
  addUser(db, { id: 1, role: 'admin', team: 'sales' });
  addUser(db, { id: 2, role: 'manager', team: 'sales' });
  addUser(db, { id: 3, role: 'manager', team: 'accounts' });
  addUser(db, { id: 4, role: 'member', team: 'sales' });
  addUser(db, { id: 5, role: 'member', team: 'sales' });

  const insertLead = db.prepare(
    'INSERT INTO leads (name, email, message, team, owner_id) VALUES (?, ?, ?, ?, ?)',
  );
  const salesMine = Number(insertLead.run('Sales Mine', 'sm@mail.example', 'Hi', 'sales', 4).lastInsertRowid);
  const salesOther = Number(insertLead.run('Sales Other', 'so@mail.example', 'Hi', 'sales', 5).lastInsertRowid);
  const salesUnassigned = Number(insertLead.run('Sales Unassigned', 'su@mail.example', 'Hi', 'sales', null).lastInsertRowid);
  const accountsLead = Number(insertLead.run('Accounts Lead', 'ac@mail.example', 'Hi', 'accounts', 3).lastInsertRowid);

  return { salesMine, salesOther, salesUnassigned, accountsLead };
}

test('sales manager can only list, view, and comment on sales team leads', async () => {
  const t = await startTestServer();
  try {
    const { salesMine, salesOther, salesUnassigned, accountsLead } = seedAccessScenario(t.db);

    const listRes = await t.request('/api/leads', { userId: 2 });
    assert.equal(listRes.status, 200);
    assert.deepEqual(
      listRes.body.map((l) => l.id).sort((a, b) => a - b),
      [salesMine, salesOther, salesUnassigned],
    );

    const viewOwnRes = await t.request(`/api/leads/${salesOther}`, { userId: 2 });
    assert.equal(viewOwnRes.status, 200);

    const viewAccountsRes = await t.request(`/api/leads/${accountsLead}`, { userId: 2 });
    assert.ok(
      viewAccountsRes.status === 403 || viewAccountsRes.status === 404,
      `Expected 403 or 404 when sales manager views Accounts lead, got ${viewAccountsRes.status}`,
    );

    const noteAccountsRes = await t.request(`/api/leads/${accountsLead}/notes`, {
      method: 'POST',
      userId: 2,
      body: { text: 'Should not be saved' },
    });
    assert.ok(
      noteAccountsRes.status === 403 || noteAccountsRes.status === 404,
      `Expected 403 or 404 when sales manager adds note to Accounts lead, got ${noteAccountsRes.status}`,
    );
    assert.equal(
      t.db.prepare('SELECT COUNT(*) AS n FROM notes WHERE lead_id = ?').get(accountsLead).n,
      0,
    );
  } finally {
    await t.close();
  }
});

test('admin can list, view, and add notes to leads on every team', async () => {
  const t = await startTestServer();
  try {
    const { salesMine, salesOther, salesUnassigned, accountsLead } = seedAccessScenario(t.db);

    const listRes = await t.request('/api/leads', { userId: 1 });
    assert.equal(listRes.status, 200);
    assert.deepEqual(
      listRes.body.map((l) => l.id).sort((a, b) => a - b),
      [salesMine, salesOther, salesUnassigned, accountsLead],
    );

    const viewAccountsRes = await t.request(`/api/leads/${accountsLead}`, { userId: 1 });
    assert.equal(viewAccountsRes.status, 200);

    const noteRes = await t.request(`/api/leads/${accountsLead}/notes`, {
      method: 'POST',
      userId: 1,
      body: { text: 'Admin note' },
    });
    assert.equal(noteRes.status, 201);
  } finally {
    await t.close();
  }
});

test('member can only list, view, and add notes to assigned or unassigned leads in their team', async () => {
  const t = await startTestServer();
  try {
    const { salesMine, salesOther, salesUnassigned, accountsLead } = seedAccessScenario(t.db);

    const listRes = await t.request('/api/leads', { userId: 4 });
    assert.equal(listRes.status, 200);
    assert.deepEqual(
      listRes.body.map((l) => l.id).sort((a, b) => a - b),
      [salesMine, salesUnassigned],
    );

    assert.equal((await t.request(`/api/leads/${salesMine}`, { userId: 4 })).status, 200);
    assert.equal((await t.request(`/api/leads/${salesUnassigned}`, { userId: 4 })).status, 200);

    const viewOtherRes = await t.request(`/api/leads/${salesOther}`, { userId: 4 });
    assert.ok(
      viewOtherRes.status === 403 || viewOtherRes.status === 404,
      `Expected 403 or 404 when member views another member's lead, got ${viewOtherRes.status}`,
    );

    const viewAccountsRes = await t.request(`/api/leads/${accountsLead}`, { userId: 4 });
    assert.ok(
      viewAccountsRes.status === 403 || viewAccountsRes.status === 404,
      `Expected 403 or 404 when member views Accounts lead, got ${viewAccountsRes.status}`,
    );

    const noteAccountsRes = await t.request(`/api/leads/${accountsLead}/notes`, {
      method: 'POST',
      userId: 4,
      body: { text: 'Member blocked note' },
    });
    assert.ok(
      noteAccountsRes.status === 403 || noteAccountsRes.status === 404,
      `Expected 403 or 404 when member adds note to Accounts lead, got ${noteAccountsRes.status}`,
    );
    assert.equal(
      t.db.prepare('SELECT COUNT(*) AS n FROM notes WHERE lead_id = ?').get(accountsLead).n,
      0,
    );

    const noteOtherRes = await t.request(`/api/leads/${salesOther}/notes`, {
      method: 'POST',
      userId: 4,
      body: { text: 'Member blocked note on colleague lead' },
    });
    assert.ok(
      noteOtherRes.status === 403 || noteOtherRes.status === 404,
      `Expected 403 or 404 when member adds note to another member's lead, got ${noteOtherRes.status}`,
    );
    assert.equal(
      t.db.prepare('SELECT COUNT(*) AS n FROM notes WHERE lead_id = ?').get(salesOther).n,
      0,
    );

    const noteMineRes = await t.request(`/api/leads/${salesMine}/notes`, {
      method: 'POST',
      userId: 4,
      body: { text: 'Allowed note' },
    });
    assert.equal(noteMineRes.status, 201);
  } finally {
    await t.close();
  }
});
