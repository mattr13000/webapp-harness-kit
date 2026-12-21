// Exercise the local installer from outside the kit using disposable projects.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { KIT, git, read, runNode, snapshot, temporaryDirectory, write } from './helpers.mjs';

const INSTALLER = path.join(KIT, 'install.mjs');

test('preview, apply, verify and repeat for every profile', (t) => {
  const workspace = temporaryDirectory(t);
  for (const profile of ['generic', 'npm', 'dlp-deck']) {
    const root = path.join(workspace, `test app ${profile}`);
    write(path.join(root, 'index.html'), 'original');
    const args = [path.basename(root), '--profile', profile];
    const installer = (extra, options) => runNode(workspace, INSTALLER, [...args, ...extra], options);
    const before = snapshot(root);
    assert.ok(installer([]).includes('Preview only'));
    assert.ok(installer(['--verify'], { ok: false }).includes('Missing'));
    installer(['--apply', '--verify'], { ok: false });
    installer(['--app'], { ok: false });
    assert.deepEqual(snapshot(root), before);
    installer(['--apply']);
    assert.equal(read(path.join(root, 'index.html')), 'original');
    const config = JSON.parse(read(path.join(root, '.harness/project.json')));
    const expected = JSON.parse(read(path.join(KIT, 'profiles', `${profile}.json`)));
    assert.deepEqual(config.checks, expected.checks);
    assert.deepEqual(config.default_checks, expected.default_checks);
    assert.equal(fs.existsSync(path.join(root, '.harness/pilot.md')), profile === 'dlp-deck');
    for (const entry of ['AGENTS.md', 'CLAUDE.md']) {
      assert.ok(read(path.join(root, entry)).includes('.harness/WORKFLOW.md'));
    }
    for (const client of ['claude', 'codex']) {
      runNode(workspace, path.join(root, '.harness/context.mjs'), ['web-adopt', '--client', client]);
    }
    write(path.join(root, '.harness/local/test.txt'), 'local state');
    const installed = snapshot(root);
    assert.ok(installer(['--verify']).includes('Verified'));
    assert.ok(installer(['--apply']).includes('Applied 0 new files'));
    assert.deepEqual(snapshot(root), installed);
  }
});

test('custom instructions block writes and both conflicts are listed', (t) => {
  const workspace = temporaryDirectory(t);
  for (const name of ['AGENTS.md', 'CLAUDE.md']) {
    write(path.join(workspace, name), 'project instructions');
  }
  const before = snapshot(workspace);
  for (const flags of [[], ['--apply'], ['--verify']]) {
    const error = runNode(workspace, INSTALLER, ['.', ...flags], { ok: false });
    assert.ok(error.includes('AGENTS.md'));
    assert.ok(error.includes('CLAUDE.md'));
    assert.deepEqual(snapshot(workspace), before);
  }
});

test('verify reports missing and modified files without repairs', (t) => {
  const workspace = temporaryDirectory(t);
  runNode(workspace, INSTALLER, ['.', '--apply']);
  fs.unlinkSync(path.join(workspace, 'AGENTS.md'));
  write(path.join(workspace, 'CLAUDE.md'), 'custom');
  const before = snapshot(workspace);
  const error = runNode(workspace, INSTALLER, ['.', '--verify'], { ok: false });
  assert.ok(error.includes('AGENTS.md'));
  assert.ok(error.includes('CLAUDE.md'));
  assert.deepEqual(snapshot(workspace), before);
});

test('verify accepts CRLF and rejects a different profile', (t) => {
  const workspace = temporaryDirectory(t);
  runNode(workspace, INSTALLER, ['.', '--apply']);
  const entry = path.join(workspace, 'AGENTS.md');
  write(entry, read(entry).replaceAll('\r\n', '\n').replaceAll('\n', '\r\n'));
  const before = snapshot(workspace);
  runNode(workspace, INSTALLER, ['.', '--verify']);
  assert.ok(runNode(workspace, INSTALLER, ['.', '--profile', 'npm', '--verify'], { ok: false }).includes('project.json'));
  assert.deepEqual(snapshot(workspace), before);
});

test('the installer refuses the kit itself and unknown profiles', (t) => {
  const workspace = temporaryDirectory(t);
  runNode(workspace, INSTALLER, [KIT], { ok: false });
  runNode(workspace, INSTALLER, [path.join(KIT, 'template')], { ok: false });
  runNode(workspace, INSTALLER, ['.', '--profile', 'missing'], { ok: false });
  runNode(workspace, INSTALLER, ['does-not-exist'], { ok: false });
  assert.deepEqual(fs.readdirSync(workspace), []);
});

test('the installer accepts a project folder under the Git-ignored trials folder', (t) => {
  const project = path.join(KIT, 'trials', `installer-test-${process.pid}`);
  fs.mkdirSync(project, { recursive: true });
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  assert.match(runNode(KIT, INSTALLER, [project, '--apply']), /Applied \d+ new files/);
  assert.ok(fs.existsSync(path.join(project, '.harness/run.mjs')));
  git(KIT, 'check-ignore', '-q', project);
});
