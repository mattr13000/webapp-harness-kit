// Shared fixtures for the kit tests: disposable directories, script runners and snapshots.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export { KIT, install } from '../install.mjs';

export const GIT_IDENTITY = ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid'];

// A fresh directory removed after the test.
export function temporaryDirectory(t) {
  const directory = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'harness-test-')));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

// Run a Node.js script and assert the expected outcome. Returns stdout on success, stderr on failure.
export function runNode(cwd, script, args = [], { ok = true, env } = {}) {
  const result = spawnSync(process.execPath, [script, ...args.map(String)], {
    cwd, encoding: 'utf8', env: env ?? process.env,
  });
  assert.equal(result.status === 0, ok, `${script} ${args.join(' ')}\n${result.stdout}\n${result.stderr}`);
  return ok ? result.stdout : result.stderr;
}

export function git(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

// Every path under root mapped to its bytes, or null for a directory.
export function snapshot(root) {
  const entries = {};
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      const relative = path.relative(root, file).split(path.sep).join('/');
      if (entry.isDirectory()) {
        entries[relative] = null;
        walk(file);
      } else {
        entries[relative] = fs.readFileSync(file).toString('base64');
      }
    }
  };
  walk(root);
  return entries;
}

export function read(file) {
  return fs.readFileSync(file, 'utf8');
}

export function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
