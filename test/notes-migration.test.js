import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, migrate } from '../server/db.js';
import { createApp } from '../server/app.js';
import { createMailer } from '../server/lib/mailer.js';

const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'server', 'migrations');

test('notes created before migration 003 remain readable after running all migrations', async () => {
  const pre003Dir = mkdtempSync(join(tmpdir(), 'lead-desk-pre003-'));
  const db = openDb(':memory:');
  let server;

  try {
    // Apply only migrations 001 and 002 to simulate the database before migration 003.
    copyFileSync(join(MIGRATIONS_DIR, '001_init.sql'), join(pre003Dir, '001_init.sql'));
    copyFileSync(join(MIGRATIONS_DIR, '002_notes.sql'), join(pre003Dir, '002_notes.sql'));
    assert.deepEqual(migrate(db, pre003Dir), ['001_init.sql', '002_notes.sql']);

    db.prepare('INSERT INTO users (id, name, email, role, team) VALUES (?, ?, ?, ?, ?)').run(
      1,
      'Asha Rao',
      'asha@leaddesk.example',
      'admin',
      'sales',
    );
    const leadId = Number(
      db
        .prepare('INSERT INTO leads (name, email, message, team) VALUES (?, ?, ?, ?)')
        .run('Priya', 'priya@mail.example', 'Need a quote', 'sales').lastInsertRowid,
    );
    db.prepare('INSERT INTO notes (lead_id, author_id, body, created_at) VALUES (?, ?, ?, ?)').run(
      leadId,
      1,
      'Called customer, asked for proposal.',
      '2026-12-24T10:00:00.000Z',
    );
    db.prepare('INSERT INTO notes (lead_id, author_id, body, created_at) VALUES (?, ?, ?, ?)').run(
      leadId,
      1,
      'Sent updated pricing sheet.',
      '2026-12-24T11:00:00.000Z',
    );

    // Run all remaining migrations (003 and any newer backfill migration).
    migrate(db, MIGRATIONS_DIR);

    const app = createApp({ db, mailer: createMailer(db, { delayMs: 5 }) });
    server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const res = await fetch(`${base}/api/leads/${leadId}`, {
      headers: { 'x-user-id': '1' },
    });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.deepEqual(
      body.notes.map((n) => n.text),
      ['Called customer, asked for proposal.', 'Sent updated pricing sheet.'],
    );
  } finally {
    if (server) await new Promise((r) => server.close(r));
    rmSync(pre003Dir, { recursive: true, force: true });
  }
});
