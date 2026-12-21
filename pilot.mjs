// Test the DLP Deck adapter in a disposable copy of tracked working files.
// The source checkout is only read. Uses only Node.js built-in modules.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { install } from './install.mjs';

const USAGE = 'Usage: node pilot.mjs DLP_DECK_CHECKOUT [--python INTERPRETER]';

// The checkout's own virtual environment, since untracked files are not copied.
function defaultPython(source) {
  const candidates = ['.venv/Scripts/python.exe', '.venv/bin/python'].map((name) => path.join(source, name));
  const found = candidates.find((candidate) => fs.existsSync(candidate));
  if (!found) {
    throw new Error('No .venv interpreter found in the checkout. Pass --python.');
  }
  return found;
}

function copyTrackedFiles(source, destination) {
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: source }).toString('utf8').split('\0');
  for (const name of tracked.filter(Boolean)) {
    const file = path.join(source, name);
    const stats = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!stats?.isFile() || stats.isSymbolicLink()) {
      continue;
    }
    const relative = path.relative(source, fs.realpathSync(file));
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      continue;
    }
    fs.mkdirSync(path.dirname(path.join(destination, name)), { recursive: true });
    fs.copyFileSync(file, path.join(destination, name));
  }
}

function pilot(source, python) {
  if (!fs.existsSync(path.join(source, 'dlp_deck/main.py'))) {
    throw new Error('Expected a DLP Deck checkout.');
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'webapp-pilot-'));
  try {
    copyTrackedFiles(source, root);
    install(root, 'dlp-deck', { apply: true });
    const env = { ...process.env, DLP_DECK_DATA_DIR: path.join(root, 'data'), PYTHONPATH: '', HARNESS_PYTHON: python };
    for (const action of ['resume', 'check']) {
      const result = spawnSync(process.execPath, ['.harness/run.mjs', action], { cwd: root, env, stdio: 'inherit' });
      if (result.status !== 0) {
        throw new Error(`Pilot step failed: ${action}`);
      }
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

try {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    strict: true,
    options: { python: { type: 'string' } },
  });
  if (positionals.length !== 1) {
    throw new Error(USAGE);
  }
  const source = fs.realpathSync(positionals[0]);
  pilot(source, values.python ? path.resolve(values.python) : defaultPython(source));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
