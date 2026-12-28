// Offline pre-install checks. No customer database or credential file is opened.
import { access, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';

async function checkStorage(directory) {
  let parent = directory;
  for (;;) {
    let entry;
    try {
      entry = await stat(parent);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      parent = dirname(parent);
      continue;
    }
    if (!entry.isDirectory()) throw Error('The state path or one of its parents is a file.');
    await access(parent, constants.W_OK | constants.X_OK);
    break;
  }
}

async function checkPort(host, port) {
  const probe = createServer(socket => socket.destroy());
  await new Promise((resolve, reject) => {
    probe.once('error', reject);
    probe.listen({host, port, exclusive:true}, () => probe.close(resolve));
  });
}

let step = 'Node.js';
try {
  if (Number(process.versions.node.split('.')[0]) < 24) throw Error('Install Node 24 or later.');
  step = 'SQLite';
  const { DatabaseSync, backup } = await import('node:sqlite');
  if (typeof backup !== 'function') throw Error('This Node build lacks the SQLite backup API.');
  const sqlite = new DatabaseSync(':memory:');
  try { sqlite.prepare('SELECT 1').get(); } finally { sqlite.close(); }
  step = 'State directory';
  await checkStorage(resolve(process.env.RETAINR_STATE || 'state'));
  step = 'Listening port';
  const port = Number(process.env.PORT || 8184);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Set PORT to an integer from 1 to 65535.');
  await checkPort(process.env.HOST || '127.0.0.1', port);
  console.log('Ready: Node, SQLite, state directory access and listening port passed.');
} catch (error) {
  // System error messages can contain private paths or hostnames.
  console.error(step + ': ' + (error.code || error.message));
  process.exitCode = 1;
}
