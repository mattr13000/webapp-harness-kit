// Check the opt-in Git hooks with real commits in disposable repositories.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { GIT_IDENTITY, git, install, read, runNode, temporaryDirectory, write } from './helpers.mjs';

function repository(t, { profile = 'generic', branch = 'main', root } = {}) {
  const project = root ?? temporaryDirectory(t);
  install(project, profile, { apply: true });
  git(project, 'init', '-q', '-b', branch);
  const run = (args, options) => runNode(project, '.harness/run.mjs', args, options);
  // Commit through Git so the hooks run. Returns the Git result without asserting.
  const commit = (...args) => spawnSync('git', [...GIT_IDENTITY, 'commit', '-q', ...args], { cwd: project, encoding: 'utf8' });
  return { root: project, run, commit };
}

function hooksPath(root) {
  return spawnSync('git', ['config', '--local', '--get', 'core.hooksPath'], { cwd: root, encoding: 'utf8' }).stdout.trim();
}

test('hooks need Git and stay off until enabled', (t) => {
  const root = temporaryDirectory(t);
  install(root, 'generic', { apply: true });
  assert.match(runNode(root, '.harness/run.mjs', ['hooks', '--enable'], { ok: false }), /Not a Git repository/);
  git(root, 'init', '-q', '-b', 'main');
  assert.match(runNode(root, '.harness/run.mjs', ['hooks']), /disabled/);
  assert.equal(hooksPath(root), '');
  runNode(root, '.harness/run.mjs', ['hooks', '--enable', '--disable'], { ok: false });
});

test('enabled hooks allow the first commit on main and refuse later ones', (t) => {
  const { root, run, commit } = repository(t);
  assert.match(run(['hooks', '--enable']), /enabled/);
  assert.equal(hooksPath(root), '.harness/git-hooks');
  assert.match(run(['hooks']), /enabled: commit-msg, pre-commit/);
  assert.match(run(['hooks', '--enable']), /already enabled/);

  git(root, 'add', '-A');
  assert.equal(commit('-m', 'chore: initial import').status, 0);
  const onMain = commit('--allow-empty', '-m', 'docs: direct');
  assert.notEqual(onMain.status, 0);
  assert.match(onMain.stderr, /Direct commits on main are not allowed/);

  git(root, 'switch', '-q', '-c', 'dev');
  assert.equal(commit('--allow-empty', '-m', 'docs: on dev').status, 0);
  // A quick fix commits without a ticket. A feature still needs one.
  const quickFix = commit('--allow-empty', '-m', 'fix(ui): move the save button');
  assert.equal(quickFix.status, 0, quickFix.stderr);
  const featureWithoutTask = commit('--allow-empty', '-m', 'feat(queue): resume');
  assert.notEqual(featureWithoutTask.status, 0);
  assert.match(featureWithoutTask.stderr, /Missing Task: APP-<number>/);

  // `commit -a` uses a temporary index. The devlog check must still see the entry.
  write(path.join(root, 'production/devlog.md'), '## APP-3 (Resume)\n- What: resume\n- Why: interrupted\n- Next: none\n');
  const withEntry = commit('-a', '-m', 'fix(queue): resume', '-m', 'Task: APP-3');
  assert.equal(withEntry.status, 0, withEntry.stderr);

  assert.match(run(['hooks', '--disable']), /disabled/);
  assert.equal(hooksPath(root), '');
  git(root, 'switch', '-q', 'main');
  assert.equal(commit('--allow-empty', '-m', 'docs: hooks off').status, 0);
  assert.match(run(['hooks', '--disable']), /not enabled/);
});

test('enabling never replaces other hooks', (t) => {
  const { root, run } = repository(t);
  git(root, 'config', '--local', 'core.hooksPath', '.husky/_');
  assert.match(run(['hooks', '--enable'], { ok: false }), /already \.husky\/_.*branch-check/s);
  assert.equal(hooksPath(root), '.husky/_');
  run(['hooks', '--disable']);
  assert.equal(hooksPath(root), '.husky/_');

  git(root, 'config', '--local', '--unset', 'core.hooksPath');
  write(path.join(root, '.git/hooks/pre-commit'), '#!/bin/sh\nexit 0\n');
  assert.match(run(['hooks', '--enable'], { ok: false }), /Existing hooks would stop running: pre-commit/);
  assert.equal(hooksPath(root), '');
});

test('protected branches come from project settings', (t) => {
  const { root, run, commit } = repository(t, { branch: 'master' });
  const settings = path.join(root, '.harness/project.json');
  write(settings, JSON.stringify({ ...JSON.parse(read(settings)), protected_branches: ['master'] }));
  run(['hooks', '--enable']);
  git(root, 'add', '-A');
  assert.equal(commit('-m', 'chore: initial import').status, 0);
  assert.match(commit('--allow-empty', '-m', 'docs: direct').stderr, /Direct commits on master/);
  git(root, 'switch', '-q', '-c', 'main');
  assert.equal(commit('--allow-empty', '-m', 'docs: main is not protected here').status, 0);
  write(settings, JSON.stringify({ ...JSON.parse(read(settings)), protected_branches: 'main' }));
  assert.match(run(['branch-check'], { ok: false }), /must be a list/);
});

test('hooks refuse a project nested inside another repository', (t) => {
  const outer = temporaryDirectory(t);
  git(outer, 'init', '-q', '-b', 'main');
  const nested = path.join(outer, 'app');
  fs.mkdirSync(nested);
  install(nested, 'generic', { apply: true });
  assert.match(runNode(nested, '.harness/run.mjs', ['hooks', '--enable'], { ok: false }), /project root to be the Git root/);
  assert.equal(hooksPath(outer), '');
});

test('installed hooks keep LF line endings', (t) => {
  const { root } = repository(t);
  for (const name of ['commit-msg', 'pre-commit']) {
    const hook = fs.readFileSync(path.join(root, '.harness/git-hooks', name));
    assert.ok(hook.toString('utf8').startsWith('#!/bin/sh\n'), name);
    assert.ok(!hook.includes(0x0d), `${name} contains CR`);
  }
  const attributes = spawnSync('git', ['check-attr', 'eol', '--', '.harness/git-hooks/pre-commit'], { cwd: root, encoding: 'utf8' });
  assert.match(attributes.stdout, /eol: lf/);
});
