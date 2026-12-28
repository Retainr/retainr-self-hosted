import { DatabaseSync, backup } from 'node:sqlite';
import { chmodSync, linkSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

process.umask(0o077);
const [mode, source, destination] = process.argv.slice(2);
if (!source || !destination || !['backup', 'restore'].includes(mode)) {
  throw Error('Use backup STATE SNAPSHOT or restore SNAPSHOT NEW_STATE');
}

function verifySnapshot(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') {
      throw Error('SQLite integrity check failed');
    }
    if (db.prepare('PRAGMA foreign_key_check').get()) {
      throw Error('Snapshot contains broken record references');
    }
    // These tables are shared by the first release and later versions.
    for (const query of [
      'SELECT id,title,scope,client,accepted FROM engagements',
      'SELECT id,engagement,text,status,cents FROM requests',
      'SELECT id,engagement,kind,title,body,created FROM notes',
      'SELECT id,engagement,actor,action,created FROM history',
    ]) {
      db.prepare(query + ' LIMIT 0').all();
    }
  } finally {
    db.close();
  }
}

async function copySnapshot(sourceFile, targetFile) {
  const db = new DatabaseSync(sourceFile, { readOnly: true });
  try {
    await backup(db, targetFile);
  } finally {
    db.close();
  }
  chmodSync(targetFile, 0o600);
  verifySnapshot(targetFile);
}

if (mode === 'backup') {
  const temp = mkdtempSync(join(dirname(resolve(destination)), '.snapshot-'));
  try {
    const snapshot = join(temp, 'snapshot');
    await copySnapshot(join(source, 'portal.sqlite'), snapshot);
    linkSync(snapshot, destination);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
} else {
  mkdirSync(destination, { mode: 0o700 });
  try {
    await copySnapshot(source, join(destination, 'portal.sqlite'));
  } catch (error) {
    rmSync(destination, { recursive: true, force: true });
    throw error;
  }
}
