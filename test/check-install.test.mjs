import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('preflight detects an occupied port and invalid storage without creating state', async t => {
  const root = mkdtempSync(join(tmpdir(), 'retainr-preflight-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const listener = createServer();
  await new Promise((resolve, reject) => listener.once('error', reject).listen(0, '127.0.0.1', resolve));
  const state = join(root, 'new', 'state');
  const env = { ...process.env, HOST:'127.0.0.1', PORT:String(listener.address().port), RETAINR_STATE:state };
  const check = () => spawnSync(process.execPath, ['scripts/check-install.mjs'], { env, encoding:'utf8' });
  try {
    const busy = check();
    assert.equal(busy.status, 1);
    assert.match(busy.stderr, /EADDRINUSE/);
  } finally {
    await new Promise(resolve => listener.close(resolve));
  }
  assert.equal(check().status, 0);
  assert.equal(existsSync(state), false);
  writeFileSync(join(root, 'new'), 'fixture');
  const invalid = check();
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /State directory/);
  assert.equal(invalid.stderr.includes(root), false);
});
