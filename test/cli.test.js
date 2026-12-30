import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hydrationPlan, scanStructure } from '../src/dev-sync.js';

const cli = fileURLToPath(new URL('../bin/dev-sync.js', import.meta.url));
const run = (...args) => execFileSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

test('dry-run groups planned changes without touching the local tree', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dev-sync-cli-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const local = path.join(root, 'local');
  const manifest = path.join(root, 'remote.json');
  await fs.mkdir(local);
  await fs.mkdir(path.join(local, 'was-dir'));
  await fs.writeFile(path.join(local, 'changed'), 'old');
  await fs.writeFile(path.join(local, 'local-only'), 'keep');
  const remote = [
    { type: 'dir', path: 'src' },
    { type: 'file', path: 'src/app.js', size: 2, sha256: 'app' },
    { type: 'file', path: 'changed', size: 3, sha256: 'new' },
    { type: 'file', path: 'empty', size: 0, sha256: 'zero' },
    { type: 'file', path: 'was-dir', size: 4, sha256: 'file' },
  ];
  await fs.writeFile(manifest, JSON.stringify(remote));
  const before = await scanStructure(local);
  const output = run(local, manifest, '--dry-run');
  assert.deepEqual(await scanStructure(local), before);
  assert.match(output, /mkdir \(1\)\n  src/);
  assert.match(output, /hydrate \(2\)\n  src\/app.js size=2 sha256=app\n  empty size=0 sha256=zero/);
  assert.match(output, /refresh \(1\)\n  changed size=3 sha256=new/);
  assert.match(output, /replace \(1\)\n  was-dir \(dir -> file\) size=4 sha256=file/);
  assert.doesNotMatch(output, /local-only/);
  assert.deepEqual(JSON.parse(run(local, manifest)), hydrationPlan(before, remote));
  assert.deepEqual(JSON.parse(run(local)), before);
  await fs.writeFile(manifest, JSON.stringify(before));
  assert.match(run('--dry-run', local, manifest), /No changes/);
});
