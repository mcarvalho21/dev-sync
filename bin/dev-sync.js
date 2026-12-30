#!/usr/bin/env node
import fs from 'node:fs/promises';
import { hydrationPlan, scanStructure } from '../src/dev-sync.js';

function printDryRun(plan, remote) {
  const sources = new Map(remote.map(entry => [entry.path, entry]));
  const groups = new Map();
  for (const step of plan) {
    if (!groups.has(step.op)) groups.set(step.op, []);
    groups.get(step.op).push(step);
  }

  console.log('Dry run: no files will be changed.');
  if (!plan.length) console.log('No changes.');
  for (const [op, steps] of groups) {
    console.log(`${op} (${steps.length})`);
    for (const step of steps) {
      const source = sources.get(step.path);
      const details = [step.path];
      if (op === 'replace') details.push(`(${step.fromType} -> ${step.toType})`);
      if (source?.size != null) details.push(`size=${source.size}`);
      if (source?.sha256) details.push(`sha256=${source.sha256}`);
      console.log('  ' + details.join(' '));
    }
  }
}

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const [localDir = '.', remoteManifestPath] = args.filter(arg => arg !== '--dry-run');
if (dryRun && !remoteManifestPath) {
  console.error('Usage: dev-sync <local> <manifest> --dry-run');
  process.exit(1);
}

const local = await scanStructure(localDir);
if (!remoteManifestPath) console.log(JSON.stringify(local, null, 2));
else {
  const remote = JSON.parse(await fs.readFile(remoteManifestPath, 'utf8'));
  const plan = hydrationPlan(local, remote);
  if (dryRun) printDryRun(plan, remote);
  else console.log(JSON.stringify(plan, null, 2));
}
