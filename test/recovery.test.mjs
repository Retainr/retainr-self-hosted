import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { initialize } from '../app.mjs';

test('recovery rejects unrelated databases and preserves existing destinations', t => {
  const root = mkdtempSync(join(tmpdir(), 'retainr-recovery-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const state = join(root, 'state');
  initialize(state).store.db.close();
  const snapshot = join(root, 'snapshot.sqlite');
  const run = (...args) => spawnSync(process.execPath, ['recovery.mjs', ...args]).status;

  writeFileSync(snapshot, 'keep');
  assert.notEqual(run('backup', state, snapshot), 0);
  assert.equal(readFileSync(snapshot, 'utf8'), 'keep');

  const foreign = join(root, 'unrelated.sqlite');
  const db = new DatabaseSync(foreign);
  db.exec('CREATE TABLE engagements(id INTEGER PRIMARY KEY,title TEXT)');
  db.close();
  const restored = join(root, 'restored');
  assert.notEqual(run('restore', foreign, restored), 0);
  assert.equal(existsSync(restored), false);
  const keyFile = join(state, 'owner.key');
  const originalKey = readFileSync(keyFile, 'utf8');
  assert.notEqual(run('restore', foreign, state), 0);
  assert.equal(readFileSync(keyFile, 'utf8'), originalKey);
});
