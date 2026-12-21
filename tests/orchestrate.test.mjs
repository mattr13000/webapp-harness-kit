// Check the orchestration helpers: saved worker settings, worker batches and the scope of a worker branch.
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import { GIT_IDENTITY, git, install, read, runNode, temporaryDirectory, write } from './helpers.mjs';

function repository(t) {
  const root = temporaryDirectory(t);
  install(root, 'generic', { apply: true });
  git(root, 'init', '-q', '-b', 'dev');
  write(path.join(root, '.gitignore'), '.harness/local/\n');
  git(root, 'add', '-A');
  git(root, ...GIT_IDENTITY, 'commit', '-q', '-m', 'chore: initial import');
  const run = (args, options) => runNode(root, '.harness/run.mjs', args, options);
  const plan = (id) => path.join(root, '.git/harness/tickets', `${id}.md`);
  // A ticket a worker can take: affected files and one acceptance box.
  const ready = (title, files, { checklist = true } = {}) => {
    const id = run(['ticket', 'new', title]).match(/Created (APP-\d+)/)[1];
    let text = read(plan(id)).replace('## Affected files\n', `## Affected files\n\n${files.map((file) => `- \`${file}\``).join('\n')}\n`);
    if (checklist) {
      text = text.replace(/^- \[ \]$/m, `- [ ] ${title} works.`);
    }
    write(plan(id), text);
    return id;
  };
  return { root, run, plan, ready };
}

test('orchestration settings start empty and keep the user answer', (t) => {
  const { root, run } = repository(t);
  assert.deepEqual(JSON.parse(read(path.join(root, '.harness/project.json'))).orchestration, {});
  assert.match(run(['orchestration']), /Orchestration: not set\. On the first web-orchestrate run, ask the user/);
  const saved = run(['orchestration', '--worker', 'codex sol 6.2', '--max', '2']);
  assert.match(saved, /Worker: codex sol 6\.2\nReviewer: auto\nWorkers at once: 2/);
  run(['orchestration', '--reviewer', 'claude opus']);
  const config = JSON.parse(read(path.join(root, '.harness/project.json')));
  assert.deepEqual(config.orchestration, { worker: 'codex sol 6.2', max_parallel: 2, reviewer: 'claude opus' });
  assert.equal(config.prefix, 'APP');
  run(['orchestration', '--max', '0'], { ok: false });
  run(['orchestration', '--worker', ' '], { ok: false });
  run(['orchestration', 'extra'], { ok: false });
});

test('the parallel view groups ready tickets into batches without shared files', (t) => {
  const { run, ready } = repository(t);
  run(['orchestration', '--worker', 'auto', '--max', '2']);
  ready('Search', ['src/search/']);
  ready('Profile', ['src/profile/']);
  ready('Search filters', ['src/search/filters.ts']);
  ready('Footer', ['src/footer.ts']);
  ready('No checklist', ['src/about/'], { checklist: false });
  run(['ticket', 'new', 'No files']);
  const busy = ready('Settings', ['src/settings/']);
  ready('Settings theme', ['src/settings/theme.ts']);
  run(['ticket', 'start', busy]);
  const view = run(['tickets', '--parallel']);
  assert.match(view, /Batches for workers \(no shared files, at most 2 each\):\n {2}1\. APP-1, APP-2\n {2}2\. APP-3, APP-4\n/);
  assert.match(view, /Brief first:\n {2}APP-5 needs acceptance checklist\n {2}APP-6 needs affected files and acceptance checklist/);
  assert.match(view, /After work in progress:\n {2}APP-8 shares files with APP-7/);
});

test('ticket scope flags files a worker branch changed outside the ticket', (t) => {
  const { root, run, ready } = repository(t);
  const id = ready('Search', ['src/search/', 'src/api/products.ts']);
  git(root, 'switch', '-q', '-c', `work/${id}`);
  write(path.join(root, 'src/search/index.ts'), '');
  write(path.join(root, 'src/api/products.ts'), '');
  write(path.join(root, 'production/devlog.md'), '# Developer log\n\n## APP-1 (Search)\n');
  git(root, 'add', '-A');
  git(root, ...GIT_IDENTITY, 'commit', '-q', '-m', 'feat: search');
  let report = run(['ticket', 'scope', id, `work/${id}`]);
  assert.match(report, /APP-1 on work\/APP-1 since dev: 1 commit\(s\), 3 changed file\(s\)/);
  assert.match(report, /Acceptance: 0 of 1 boxes ticked/);
  assert.match(report, /Every changed file is inside the ticket scope\./);

  write(path.join(root, 'src/auth/session.ts'), '');
  write(path.join(root, 'src/api/orders.ts'), '');
  git(root, 'add', '-A');
  git(root, ...GIT_IDENTITY, 'commit', '-q', '-m', 'fix: session');
  report = run(['ticket', 'scope', id, `work/${id}`]);
  assert.match(report, /Outside the ticket scope:\n {2}src\/api\/orders\.ts\n {2}src\/auth\/session\.ts/);
  run(['ticket', 'scope', id], { ok: false });
  run(['ticket', 'scope', id, 'missing-branch'], { ok: false });
});
