// Check local tickets, per-worktree checkpoints and the event log with real Git worktrees.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { GIT_IDENTITY, KIT, git, install, read, runNode, temporaryDirectory, write } from './helpers.mjs';

function repository(t) {
  const root = temporaryDirectory(t);
  install(root, 'generic', { apply: true });
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'add', '-A');
  git(root, ...GIT_IDENTITY, 'commit', '-q', '-m', 'chore: initial import');
  const runIn = (cwd) => (args, options) => runNode(cwd, '.harness/run.mjs', args, options);
  const ticketFile = (id, extension) => path.join(root, '.git/harness/tickets', `${id}.${extension}`);
  return { root, run: runIn(root), runIn, ticketFile };
}

function addWorktree(t, root, branch) {
  const folder = `${root}-${branch.replace(/\W/g, '-')}`;
  git(root, 'worktree', 'add', '-q', '-b', branch, folder);
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  return folder;
}

function tickChecklist(file) {
  write(file, read(file).replace(/^- \[ \]$/m, '- [x] Search returns matches. Evidence: npm test'));
}

function listAffectedFiles(file, entries) {
  write(file, read(file).replace('## Affected files\n', `## Affected files\n\n${entries.map((entry) => `- \`${entry}\` planned`).join('\n')}\n`));
}

test('tickets need Git and an uppercase prefix', (t) => {
  const root = temporaryDirectory(t);
  install(root, 'generic', { apply: true });
  assert.match(runNode(root, '.harness/run.mjs', ['ticket', 'new', 'Search'], { ok: false }), /Tickets need Git/);
  git(root, 'init', '-q', '-b', 'main');
  const settings = path.join(root, '.harness/project.json');
  write(settings, JSON.stringify({ ...JSON.parse(read(settings)), prefix: 'app' }));
  assert.match(runNode(root, '.harness/run.mjs', ['ticket', 'new', 'Search'], { ok: false }), /uppercase ticket prefix/);
});

test('a ticket created in one worktree is visible from another and stays out of Git', (t) => {
  const { root, run, runIn, ticketFile } = repository(t);
  const worktree = addWorktree(t, root, 'feat/search');
  assert.match(run(['ticket', 'new', 'Search', 'by', 'name']), /Created APP-1\. Write its plan in .*APP-1\.md/);
  assert.equal(JSON.parse(read(ticketFile('APP-1', 'json'))).status, 'todo');
  assert.match(read(ticketFile('APP-1', 'md')), /^# APP-1 Search by name\n\nDepends on: none\n/);
  assert.match(read(ticketFile('APP-1', 'md')), /^## Open decisions\n\nProduct choices the user has not settled\./m);
  assert.match(runIn(worktree)(['tickets']), /APP-1\s+todo\s+Search by name/);
  assert.equal(git(root, 'status', '--porcelain', '-uall'), '');
  run(['ticket', 'new', 'Filters', '--depends-on', 'app-1']);
  assert.match(read(ticketFile('APP-2', 'md')), /^Depends on: APP-1$/m);
  assert.match(run(['ticket', 'new', 'Broken', '--depends-on', 'APP-9'], { ok: false }), /Unknown ticket: APP-9/);
  assert.match(run(['ticket', 'new'], { ok: false }), /title/);
});

test('verified needs every acceptance box ticked with its evidence', (t) => {
  const { run, ticketFile } = repository(t);
  const plan = ticketFile('APP-1', 'md');
  const verify = () => run(['ticket', 'status', 'APP-1', 'verified', '--evidence', 'npm test'], { ok: false });
  run(['ticket', 'new', 'Form']);
  assert.match(verify(), /APP-1 cannot be verified yet\. Update the acceptance checklist in .*APP-1\.md\.\n {2}Unchecked: \(empty box\)/);
  write(plan, read(plan).replace(/^- \[ \]$/m, '- [x] Refuses a blank name\n- [ ] Shows the saved title'));
  const refusal = verify();
  assert.match(refusal, /Unchecked: Shows the saved title/);
  assert.match(refusal, /No evidence: Refuses a blank name\. Write it as "- \[x\] Requirement\. Evidence: \.\.\."/);
  assert.match(run(['ticket', 'show', 'APP-1']), /Acceptance: 1 of 2 boxes ticked/);
  write(plan, read(plan)
    .replace('- [x] Refuses a blank name', '- [x] Refuses a blank name. Evidence: tests/form.test.mjs')
    .replace('- [ ] Shows the saved title', '* [X] Shows the saved title. evidence: checked in the browser'));
  run(['ticket', 'status', 'APP-1', 'verified', '--evidence', 'npm test']);
  assert.equal(JSON.parse(read(ticketFile('APP-1', 'json'))).status, 'verified');
  run(['ticket', 'new', 'Old plan']);
  write(ticketFile('APP-2', 'md'), '# APP-2 Old plan\n\nDepends on: none\n');
  assert.match(run(['ticket', 'status', 'APP-2', 'verified', '--evidence', 'npm test'], { ok: false }), /APP-2 has no acceptance checklist\. Add a "## Acceptance checklist" section/);
  assert.match(run(['ticket', 'show', 'APP-2']), /Acceptance: no checklist/);
  assert.equal(JSON.parse(read(ticketFile('APP-2', 'json'))).history.length, 1);
});

test('one worktree holds a ticket at a time and taking over is explicit', (t) => {
  const { root, run, runIn, ticketFile } = repository(t);
  const worktree = addWorktree(t, root, 'feat/search');
  const inWorktree = runIn(worktree);
  run(['ticket', 'new', 'Search']);
  assert.match(run(['ticket', 'start', 'APP-1']), /APP-1 is in progress on main/);
  assert.match(run(['resume']), /Held here:\n {2}APP-1 in-progress Search/);
  assert.match(inWorktree(['ticket', 'start', 'APP-1'], { ok: false }), /held by .* on main\. Add --take-over only with user approval/);
  assert.match(inWorktree(['ticket', 'start', 'APP-1', '--take-over']), /in progress on feat\/search/);
  const state = JSON.parse(read(ticketFile('APP-1', 'json')));
  assert.equal(state.holder.branch, 'feat/search');
  assert.ok(state.history.at(-1).takenOverFrom);
  assert.doesNotMatch(run(['resume']), /Held here/);
  assert.match(inWorktree(['resume']), /Held here:\n {2}APP-1/);
  assert.match(inWorktree(['tickets']), /\[feat\/search @ /);
  run(['ticket', 'new', 'Small fix']);
  inWorktree(['ticket', 'start', 'APP-2']);
  assert.match(inWorktree(['resume']), /Held here:\n {2}APP-1 .*\n {2}APP-2 /);
});

test('a ticket held by a removed worktree is flagged and released with approval', (t) => {
  const { root, run, runIn } = repository(t);
  const worktree = addWorktree(t, root, 'feat/search');
  run(['ticket', 'new', 'Search']);
  runIn(worktree)(['ticket', 'start', 'APP-1']);
  git(root, 'worktree', 'remove', '--force', worktree);
  assert.match(run(['resume']), /Held by a removed worktree .*\n {2}APP-1 Search \[.* on feat\/search\]/);
  assert.match(run(['ticket', 'start', 'APP-1'], { ok: false }), /no longer exists\. Run "ticket release APP-1"/);
  assert.match(run(['ticket', 'release', 'APP-1']), /APP-1 released\. Status: todo/);
  assert.doesNotMatch(run(['resume']), /removed worktree/);
  assert.match(run(['ticket', 'release', 'APP-1'], { ok: false }), /not held/);
});

test('status changes require their notes and keep a history', (t) => {
  const { run, ticketFile } = repository(t);
  run(['ticket', 'new', 'Search']);
  run(['ticket', 'start', 'APP-1']);
  assert.match(run(['ticket', 'status', 'APP-1', 'blocked'], { ok: false }), /needs --reason/);
  run(['ticket', 'status', 'APP-1', 'blocked', '--reason', 'Waiting for API key']);
  assert.ok(JSON.parse(read(ticketFile('APP-1', 'json'))).holder, 'blocked keeps the holder');
  assert.match(run(['ticket', 'status', 'APP-1', 'verified'], { ok: false }), /needs --evidence/);
  tickChecklist(ticketFile('APP-1', 'md'));
  run(['ticket', 'status', 'APP-1', 'verified', '--evidence', 'npm test: 42 passed']);
  assert.equal(JSON.parse(read(ticketFile('APP-1', 'json'))).holder, null);
  assert.match(run(['resume']), /Awaiting user acceptance:\n {2}APP-1 Search/);
  assert.match(run(['ticket', 'status', 'APP-1', 'done'], { ok: false }), /needs --accepted/);
  run(['ticket', 'status', 'APP-1', 'done', '--accepted', 'User tried it in chat']);
  assert.match(run(['ticket', 'start', 'APP-1'], { ok: false }), /APP-1 is done/);
  run(['ticket', 'new', 'Old idea']);
  assert.match(run(['ticket', 'status', 'APP-2', 'dropped', '--accepted', 'yes'], { ok: false }), /needs --reason, --reopen-when/);
  run(['ticket', 'status', 'APP-2', 'dropped', '--accepted', 'yes', '--reason', 'Out of scope', '--reopen-when', 'Mobile app']);
  assert.match(run(['ticket', 'status', 'APP-2', 'in-progress'], { ok: false }), /Use "ticket start ID"/);
  assert.match(run(['ticket', 'status', 'APP-2', 'shipped'], { ok: false }), /Unknown status/);
  const history = JSON.parse(read(ticketFile('APP-1', 'json'))).history.map((entry) => entry.to);
  assert.deepEqual(history, ['todo', 'in-progress', 'blocked', 'verified', 'done']);
  assert.match(run(['ticket', 'show', 'APP-1']), /Status: done\n.*\n.*\n.*\nAcceptance: 1 of 1 boxes ticked\nLast change: .* verified -> done \(accepted: User tried it in chat\)/);
  assert.match(run(['tickets']).trim(), /^No open tickets\.$/m);
  assert.match(run(['tickets', '--all']), /APP-1\s+done[\s\S]*APP-2\s+dropped/);
});

test('concurrent creations never share an ID', async (t) => {
  const { root } = repository(t);
  const create = (index) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['.harness/run.mjs', 'ticket', 'new', `Ticket ${index}`], { cwd: root });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(output) : reject(new Error(`exit ${code}`))));
  });
  const outputs = await Promise.all(Array.from({ length: 8 }, (_, index) => create(index)));
  const ids = outputs.map((output) => output.match(/Created (APP-\d+)/)[1]).sort();
  assert.deepEqual(ids, ['APP-1', 'APP-2', 'APP-3', 'APP-4', 'APP-5', 'APP-6', 'APP-7', 'APP-8']);
});

test('the parallel view reads dependencies and affected files from the plan', (t) => {
  const { run, ticketFile } = repository(t);
  run(['ticket', 'new', 'Search']);
  run(['ticket', 'new', 'Filters', '--depends-on', 'APP-1']);
  run(['ticket', 'new', 'Profile page']);
  run(['ticket', 'new', 'No scope yet']);
  run(['ticket', 'new', 'Avatar']);
  listAffectedFiles(ticketFile('APP-1', 'md'), ['src/search/', 'src/api/products.ts']);
  listAffectedFiles(ticketFile('APP-2', 'md'), ['src/search/filters/**']);
  listAffectedFiles(ticketFile('APP-3', 'md'), ['src/profile/']);
  listAffectedFiles(ticketFile('APP-5', 'md'), ['./src/profile/avatar.tsx']);
  let view = run(['tickets', '--parallel']);
  assert.match(view, /Startable now:\n {2}APP-1 Search \(src\/search\/, src\/api\/products\.ts\)/);
  assert.match(view, /APP-4 No scope yet \(no affected files listed: overlap unknown\)/);
  assert.match(view, /Overlapping files:\n {2}APP-3 and APP-5: src\/profile\//);
  assert.match(view, /Waiting:\n {2}APP-2 waits for APP-1/);

  const plan = ticketFile('APP-4', 'md');
  write(plan, read(plan).replace('Depends on: none', 'Depends on: APP-3'));
  assert.match(run(['tickets', '--parallel']), /APP-4 waits for APP-3/);

  run(['ticket', 'start', 'APP-1']);
  run(['ticket', 'start', 'APP-3']);
  view = run(['tickets', '--parallel']);
  assert.doesNotMatch(view, / {2}APP-1 Search \(/);
  assert.match(view, /APP-5 and APP-3 \(in progress\): \.\/src\/profile\/avatar\.tsx/);
  tickChecklist(ticketFile('APP-1', 'md'));
  run(['ticket', 'status', 'APP-1', 'verified', '--evidence', 'tests pass']);
  assert.match(run(['tickets', '--parallel']), /Startable now:[\s\S]*APP-2 Filters/);
  assert.match(run(['ticket', 'show', 'APP-2']), /Depends on: APP-1\nAffected files: src\/search\/filters\/\*\*/);
});

test('export writes every ticket with its state and never overwrites a file', (t) => {
  const { root, run } = repository(t);
  run(['ticket', 'new', 'Search']);
  run(['ticket', 'start', 'APP-1']);
  run(['ticket', 'status', 'APP-1', 'blocked', '--reason', 'needs <b> and --> markers']);
  run(['ticket', 'new', 'Filters']);
  const file = path.join(root, 'tickets-export.md');
  assert.match(run(['tickets', 'export', file]), /Exported 2 tickets/);
  const text = read(file);
  assert.match(text, /# APP-1 Search[\s\S]*# APP-2 Filters/);
  const states = [...text.matchAll(/<!-- harness-ticket (.*) -->/g)].map((match) => JSON.parse(match[1]));
  assert.deepEqual(states.map((state) => state.id), ['APP-1', 'APP-2']);
  assert.equal(states[0].history.at(-1).reason, 'needs <b> and --> markers');
  assert.match(run(['tickets', 'export', file], { ok: false }), /EEXIST/);
});

test('checkpoints stay per worktree and name their ticket', (t) => {
  const { root, run, runIn } = repository(t);
  const worktree = addWorktree(t, root, 'feat/search');
  run(['checkpoint', '--task', 'APP-1 Search', '--done', 'API', '--next', 'UI']);
  runIn(worktree)(['checkpoint', '--task', 'APP-2 Filters', '--done', 'Model', '--next', 'Tests']);
  assert.match(read(path.join(root, '.harness/local/checkpoint.md')), /^Ticket: APP-1$/m);
  assert.match(read(path.join(worktree, '.harness/local/checkpoint.md')), /^Ticket: APP-2$/m);
  assert.match(run(['resume']), /# APP-1 Search/);
  assert.match(runIn(worktree)(['resume']), /# APP-2 Filters/);
});

test('the event log records tickets, checks, checkpoints and commit checks from every worktree', (t) => {
  const { root, run, runIn } = repository(t);
  const worktree = addWorktree(t, root, 'feat/search');
  const settings = path.join(root, '.harness/project.json');
  write(settings, JSON.stringify({ ...JSON.parse(read(settings)), checks: { quick: ['{node}', '-e', '0'] } }));
  run(['ticket', 'new', 'Search']);
  runIn(worktree)(['ticket', 'start', 'APP-1']);
  run(['check', 'quick']);
  run(['checkpoint', '--task', 'APP-1 Search', '--done', 'API', '--next', 'UI']);
  const message = path.join(root, 'message.txt');
  write(message, 'feat: no task');
  run(['commit-check', message], { ok: false });
  write(message, 'fix(ui): move the save button');
  run(['commit-check', message]);
  run(['resume']);
  const events = read(path.join(root, '.git/harness/events.jsonl')).trim().split('\n').map((line) => JSON.parse(line));
  const find = (name) => events.find((entry) => entry.event === name);
  assert.equal(find('ticket.created').ticket, 'APP-1');
  assert.equal(find('ticket.status').to, 'in-progress');
  assert.equal(find('ticket.status').branch, 'feat/search');
  assert.ok(find('ticket.status').worktree.endsWith('feat-search'));
  assert.equal(find('check').ok, true);
  assert.equal(typeof find('check').durationMs, 'number');
  assert.equal(find('checkpoint.saved').ticket, 'APP-1');
  const commitChecks = events.filter((entry) => entry.event === 'commit.checked');
  assert.equal(commitChecks[0].ok, false);
  assert.deepEqual([commitChecks[1].ok, commitChecks[1].type, commitChecks[1].ticket], [true, 'fix', null]);
  assert.ok(find('session.resumed'));
  assert.ok(events.every((entry) => entry.time && entry.worktree && entry.branch));
});

test('the board embeds every ticket safely in one static page outside Git', (t) => {
  const { root, run, ticketFile } = repository(t);
  run(['ticket', 'new', 'Search </script><img src=x onerror=alert(1)>']);
  run(['ticket', 'new', 'Filters']);
  tickChecklist(ticketFile('APP-2', 'md'));
  run(['ticket', 'status', 'APP-2', 'verified', '--evidence', 'tests pass']);
  assert.match(run(['tickets', 'board']), /Board with 2 tickets written to .*tickets\.html/);
  const page = read(path.join(root, '.harness/local/tickets.html'));
  assert.equal(page.match(/<\/script>/g).length, 2);
  assert.doesNotMatch(page, /<img src=x/);
  const data = JSON.parse(page.match(/<script type="application\/json" id="data">(.*)<\/script>/)[1]);
  assert.deepEqual(data.map(({ id, status }) => [id, status]), [['APP-1', 'todo'], ['APP-2', 'verified']]);
  assert.match(data[0].text, /^# APP-1 Search <\/script>/);
  assert.deepEqual(data[1].notes.map(({ label, text }) => [label, text]), [['Evidence', 'tests pass']]);
  assert.doesNotMatch(page, /https?:\/\//);
  assert.equal(git(root, 'status', '--porcelain', '-uall'), '');
  assert.match(run(['tickets', 'board', 'extra'], { ok: false }), /board with no other argument/);
});

test('ticket commands refresh the board and survive one that cannot be written', (t) => {
  const { root, run, runIn } = repository(t);
  const boardOf = (folder) => path.join(folder, '.harness/local/tickets.html');
  const statuses = (folder) => JSON.parse(read(boardOf(folder)).match(/id="data">(.*)<\/script>/)[1]).map(({ status }) => status);
  assert.doesNotMatch(run(['tickets']), /Board:/);
  assert.match(run(['ticket', 'new', 'Search']), /Board: .*tickets\.html/);
  assert.deepEqual(statuses(root), ['todo']);
  run(['ticket', 'status', 'APP-1', 'blocked', '--reason', 'waiting']);
  assert.deepEqual(statuses(root), ['blocked']);
  const worktree = addWorktree(t, root, 'feat/search');
  runIn(worktree)(['ticket', 'new', 'Filters']);
  assert.deepEqual(statuses(worktree), ['blocked', 'todo']);
  for (const args of [['tickets'], ['resume']]) {
    fs.rmSync(boardOf(root));
    assert.match(run(args), /Board: .*tickets\.html/);
    assert.deepEqual(statuses(root), ['blocked', 'todo']);
  }
  fs.rmSync(boardOf(root));
  fs.mkdirSync(path.join(boardOf(root), 'in-the-way'), { recursive: true });
  assert.match(run(['ticket', 'new', 'Export']), /Created APP-3[^]*Warning: ticket board not refreshed/);
});

test('HARNESS_ROOT points the commands at another project and is not passed on to checks', (t) => {
  const { root, ticketFile } = repository(t);
  const settings = path.join(root, '.harness/project.json');
  write(settings, JSON.stringify({ ...JSON.parse(read(settings)),
    checks: { clean: ['{node}', '-e', 'process.exit(process.env.HARNESS_ROOT ? 1 : 0)'] } }));
  const runner = path.join(KIT, 'template/.harness/run.mjs');
  const env = { ...process.env, HARNESS_ROOT: root };
  assert.match(runNode(KIT, runner, ['ticket', 'new', 'Search'], { env }), /Created APP-1/);
  assert.ok(fs.existsSync(ticketFile('APP-1', 'json')));
  runNode(KIT, runner, ['check', 'clean'], { env });
});
