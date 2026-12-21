// Rehearse the dev/main flow and the read-only release proposal in disposable repositories.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { GIT_IDENTITY, git, install, read, runNode, temporaryDirectory, write } from './helpers.mjs';

// An installed project with hooks enabled, an initial commit on main and dev created from it.
function releaseRepository(t) {
  const root = temporaryDirectory(t);
  install(root, 'generic', { apply: true });
  git(root, 'init', '-q', '-b', 'main');
  const run = (args, options) => runNode(root, '.harness/run.mjs', args, options);
  const commit = (...args) => spawnSync('git', [...GIT_IDENTITY, 'commit', '-q', ...args], { cwd: root, encoding: 'utf8' });
  const commitAll = (message) => {
    git(root, 'add', '-A');
    const result = commit('-m', message);
    assert.equal(result.status, 0, result.stderr);
  };
  // A devlog entry staged with its feat commit, as commit-check requires.
  const feature = (id, title, subject) => {
    const devlog = path.join(root, 'production/devlog.md');
    const [heading, ...rest] = read(devlog).split('\n\n');
    write(devlog, [heading, `## ${id} (${title})\n- What: ${title}\n- Why: test\n- Next: none`, ...rest].join('\n\n'));
    commitAll(`${subject}\n\nTask: ${id}`);
  };
  write(path.join(root, '.gitignore'), '.harness/local/\n');
  run(['hooks', '--enable']);
  commitAll('chore: initial import');
  git(root, 'switch', '-q', '-c', 'dev');
  return { root, run, commit, commitAll, feature };
}

function fillReleaseSheet(root) {
  const sheet = path.join(root, 'production/release.md');
  write(sheet, read(sheet).replace(/not set/g, 'set for the test'));
}

test('a full release rehearsal keeps commits, moves main by fast-forward and proposes versions', (t) => {
  const { root, run, commit, commitAll, feature } = releaseRepository(t);

  let output = run(['release']);
  assert.match(output, /Last release: none/);
  assert.match(output, /Proposed version: 0\.1\.0 \(first release\)/);
  assert.match(output, /production\/release\.md is not filled in/);

  // A feature branch merged with a regular merge keeps its intermediate commits.
  git(root, 'switch', '-q', '-c', 'feat/search');
  feature('APP-1', 'Search', 'feat: add search');
  write(path.join(root, 'src/search.js'), 'export const search = 1;\n');
  commitAll('fix: search ignores case');
  git(root, 'switch', '-q', 'dev');
  git(root, ...GIT_IDENTITY, 'merge', '--no-ff', '-q', 'feat/search', '-m', "Merge branch 'feat/search' into dev");
  const subjects = git(root, 'log', '--format=%s', 'dev');
  assert.ok(subjects.includes('feat: add search') && subjects.includes('fix: search ignores case'));
  assert.equal(git(root, 'log', '-1', '--format=%P', 'dev').trim().split(' ').length, 2);

  fillReleaseSheet(root);
  commitAll('docs: fill in the release sheet');
  output = run(['release']);
  assert.match(output, /Proposed version: 0\.1\.0/);
  assert.match(output, /feat: add search \(APP-1\)/);
  assert.match(output, /## APP-1 \(Search\)/);
  assert.doesNotMatch(output, /not filled in/);

  // Steps 6 and 7: release commit on dev, main fast-forwarded, annotated tag on main.
  write(path.join(root, 'CHANGELOG.md'), '## 0.1.0 — 2026-12-21\n- Search the catalog.\n');
  commitAll('chore: release v0.1.0');
  git(root, 'switch', '-q', 'main');
  git(root, 'merge', '--ff-only', '-q', 'dev');
  git(root, ...GIT_IDENTITY, 'tag', '-a', 'v0.1.0', '-m', 'v0.1.0: search');
  assert.equal(git(root, 'rev-parse', 'main'), git(root, 'rev-parse', 'dev'));
  const direct = commit('--allow-empty', '-m', 'docs: direct');
  assert.notEqual(direct.status, 0);
  assert.match(direct.stderr, /Direct commits on main are not allowed/);
  git(root, 'switch', '-q', 'dev');

  assert.match(run(['release'], { ok: false }), /Nothing new since v0\.1\.0/);
  write(path.join(root, 'src/search.js'), 'export const search = 2;\n');
  commitAll('fix: search trims spaces');
  output = run(['release']);
  assert.match(output, /Last release: v0\.1\.0/);
  assert.match(output, /Proposed version: 0\.1\.1 \(patch: no feat commit\)/);
  assert.doesNotMatch(output, /## APP-1/);

  feature('APP-2', 'Filters', 'feat!: replace the search filters');
  output = run(['release']);
  assert.match(output, /Proposed version: 0\.2\.0 \(minor: 1 feat commit\(s\)\)/);
  assert.match(output, /Breaking changes found/);
  assert.match(output, /## APP-2 \(Filters\)/);
  assert.doesNotMatch(output, /## APP-1/);
  assert.match(run(['release', '--version', '1.0.0']), /Proposed version: 1\.0\.0 \(named by the user\)/);
  assert.match(run(['release', '--version', '0.1.0'], { ok: false }), /0\.1\.0 is not newer than v0\.1\.0/);
  run(['release', '--version', 'next'], { ok: false });
});

test('the release proposal reports every stop condition and warning', (t) => {
  const { root, run, commitAll } = releaseRepository(t);
  fillReleaseSheet(root);
  write(path.join(root, 'package.json'), JSON.stringify({ name: 'app', version: '0.0.9' }));
  commitAll('chore: add the package manifest');
  git(root, ...GIT_IDENTITY, 'tag', '-a', 'v0.1.0', '-m', 'v0.1.0');
  write(path.join(root, 'src/app.js'), '');
  commitAll('fix: start');
  assert.match(run(['release']), /package\.json says 0\.0\.9, the last tag is v0\.1\.0/);

  // A tag for the proposed version outside dev, uncommitted work and a commit on main not on dev.
  git(root, 'switch', '-q', '-c', 'side');
  git(root, ...GIT_IDENTITY, 'commit', '-q', '--allow-empty', '-m', 'docs: side');
  git(root, ...GIT_IDENTITY, 'tag', '-a', 'v0.1.1', '-m', 'side');
  git(root, 'switch', '-q', 'main');
  run(['hooks', '--disable']);
  git(root, ...GIT_IDENTITY, 'commit', '-q', '--allow-empty', '-m', 'docs: hotfix on main');
  git(root, 'switch', '-q', 'dev');
  write(path.join(root, 'src/app.js'), 'changed');
  let output = run(['release'], { ok: false });
  assert.match(output, /Release stopped:/);
  assert.match(output, /working tree is not clean/);
  assert.match(output, /main has commits that are not on dev/);
  assert.match(output, /The tag v0\.1\.1 already exists/);
  git(root, 'switch', '-q', 'side');
  assert.match(run(['release'], { ok: false }), /Switch to dev/);
  git(root, 'switch', '-q', 'dev');
  git(root, 'checkout', '-q', '--', 'src/app.js');

  // dev behind its upstream.
  const remote = path.join(temporaryDirectory(t), 'remote.git');
  git(root, 'init', '-q', '--bare', remote);
  git(root, 'remote', 'add', 'origin', remote);
  git(root, 'push', '-q', '-u', 'origin', 'dev');
  const other = path.join(temporaryDirectory(t), 'other');
  git(root, 'clone', '-q', '-b', 'dev', remote, other);
  git(other, ...GIT_IDENTITY, 'commit', '-q', '--allow-empty', '-m', 'fix: from another machine');
  git(other, 'push', '-q', 'origin', 'dev');
  git(root, 'fetch', '-q', 'origin');
  output = run(['release'], { ok: false });
  assert.match(output, /dev is behind origin\/dev by 1 commit/);
});

test('the release command needs Git with a dev branch', (t) => {
  const root = temporaryDirectory(t);
  install(root, 'generic', { apply: true });
  assert.match(runNode(root, '.harness/run.mjs', ['release'], { ok: false }), /needs a Git repository with a dev branch/);
  assert.ok(fs.existsSync(path.join(root, 'production/release.md')));
});
