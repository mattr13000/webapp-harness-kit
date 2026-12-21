// Check the installer, shared commands and context selection in disposable projects.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { GIT_IDENTITY, KIT, git, install, read, runNode, snapshot, temporaryDirectory, write } from './helpers.mjs';

function project(t, profile = 'generic') {
  const root = temporaryDirectory(t);
  install(root, profile, { apply: true });
  const run = (args, options) => runNode(root, '.harness/run.mjs', args, options);
  const context = (args, options) => runNode(root, '.harness/context.mjs', args, options);
  return { root, run, context };
}

// Point the project settings at a guide file, as a profile's "guide" key does.
function addGuide(root, guide = '.harness/guide.md') {
  const settings = path.join(root, '.harness/project.json');
  write(settings, JSON.stringify({ ...JSON.parse(read(settings)), guide }, null, 2));
  write(path.join(root, guide), 'Project guide');
}

test('skill routes match the installed clients', (t) => {
  const { root, context } = project(t);
  const workflow = read(path.join(root, '.harness/WORKFLOW.md'));
  const skills = fs.readdirSync(path.join(root, '.agents/skills'));
  assert.ok(skills.length > 0);
  for (const name of skills) {
    const skill = `.agents/skills/${name}/SKILL.md`;
    assert.ok(workflow.includes(name), name);
    assert.ok(read(path.join(root, skill)).includes('.harness/WORKFLOW.md'), name);
    const codex = context([name]);
    const claude = context([name, '--client', 'claude']);
    assert.equal(codex.replaceAll('.agents/', '.claude/'), claude);
    assert.ok(codex.split(/\r?\n/).includes(skill));
    assert.equal(codex.split('SKILL.md').length - 1, 1);
  }
});

test('context follows module paths without reading unrelated history', (t) => {
  const { root, run, context } = project(t, 'npm');
  for (const folder of ['src', 'src/api', 'src/ui']) {
    write(path.join(root, folder, 'HARNESS.md'), 'Module content');
  }
  write(path.join(root, 'src/api/orders.js'), '');
  run(['checkpoint', '--task', 'APP-5', '--done', 'API', '--next', 'test UI']);
  const paths = context(['web-implement', '--area', 'backend', 'src/api/orders.js', 'src/api/new.js']).trim().split(/\r?\n/);
  assert.deepEqual(paths, [
    '.harness/WORKFLOW.md', '.harness/project.json', 'src/HARNESS.md',
    'src/api/HARNESS.md', '.harness/conventions/development.md',
    '.harness/conventions/verification.md', '.harness/conventions/backend.md',
    '.agents/skills/web-implement/SKILL.md',
  ]);
  assert.ok(context(['web-resume']).split(/\r?\n/).includes('.harness/local/checkpoint.md'));
});

test('context includes the profile guide and deduplicates areas', (t) => {
  const { root, context } = project(t);
  addGuide(root);
  const paths = context(['web-design-system', '--area', 'frontend', '--area', 'backend']).split(/\r?\n/);
  assert.ok(paths.includes('.harness/guide.md'));
  assert.equal(paths.filter((entry) => entry === '.harness/conventions/frontend.md').length, 1);
  assert.ok(paths.includes('.harness/conventions/backend.md'));
});

test('context rejects missing guides and paths outside the project', (t) => {
  const { root, context } = project(t);
  assert.match(context(['web-review', '..'], { ok: false }), /Outside the project/);
  assert.match(context(['web-unknown'], { ok: false }), /Choose a skill/);
  fs.unlinkSync(path.join(root, '.harness/conventions/development.md'));
  assert.match(context(['web-review'], { ok: false }), /Missing context file/);
});

test('preview writes nothing and a repeated apply creates nothing', (t) => {
  const root = temporaryDirectory(t);
  install(root, 'generic');
  assert.deepEqual(fs.readdirSync(root), []);
  assert.ok(install(root, 'generic', { apply: true }).created.length > 0);
  assert.equal(install(root, 'generic', { apply: true }).created.length, 0);
  runNode(root, '.harness/run.mjs', ['check'], { ok: false });
});

test('onboarding before installation is read-only', (t) => {
  const root = temporaryDirectory(t);
  for (const mode of ['start', 'adopt']) {
    if (mode === 'adopt') {
      fs.mkdirSync(path.join(root, 'src'));
      write(path.join(root, '.env'), 'private');
      write(path.join(root, 'package.json'), '{"scripts":{"postinstall":"node -e \\"require(\'fs\').writeFileSync(\'ran\',\'\')\\""}}');
    }
    const before = snapshot(root);
    const output = runNode(root, path.join(KIT, 'onboard.mjs'), [mode, root]);
    assert.deepEqual(snapshot(root), before);
    assert.ok(output.includes(read(path.join(KIT, 'skills', `web-${mode}`, 'SKILL.md')).trim()));
    if (mode === 'adopt') {
      assert.match(output, /Root landmarks: .*package\.json.*src/);
      assert.ok(!output.includes('.env'));
      assert.ok(!output.includes('private'));
    }
  }
});

test('device choice is recorded once and survives reinstallation', (t) => {
  const { root, run, context } = project(t);
  const settings = path.join(root, '.harness/devices.json');
  run(['devices', 'other'], { ok: false });
  assert.ok(!fs.existsSync(settings));
  run(['devices', 'mobile-first']);
  run(['devices', 'mobile-first']);
  run(['devices', 'desktop-only'], { ok: false });
  install(root, 'generic', { apply: true });
  assert.deepEqual(JSON.parse(read(settings)), { target: 'mobile-first' });
  assert.ok(context(['web-design-system']).includes('.harness/devices.json'));
});

test('explore stays local and preserves existing work', (t) => {
  const { root, run, context } = project(t);
  addGuide(root);
  run(['explore', 'empty'], { ok: false });
  assert.ok(!fs.existsSync(path.join(root, '.harness/local')));
  write(path.join(root, 'index.html'), 'production');
  git(root, 'init', '-q');
  const status = () => git(root, 'status', '--porcelain', '-uall');
  const before = status();
  for (const name of ['../escape', 'a/b', 'CON', 'con', 'queue.']) {
    run(['explore', name], { ok: false });
  }
  run(['explore', 'queue', '--existing'], { ok: false });
  const folder = run(['explore', 'queue']).trim();
  assert.equal(folder, '.harness/local/prototypes/queue');
  const example = path.join(root, folder, 'index.html');
  write(example, 'sample');
  assert.match(run(['explore', 'queue'], { ok: false }), /already exists/);
  assert.equal(run(['explore', 'queue', '--existing']).trim(), folder);
  assert.equal(read(example), 'sample');
  assert.equal(read(path.join(root, 'index.html')), 'production');
  assert.equal(status(), before);
  assert.ok(!fs.existsSync(path.join(root, '.harness/local/checkpoint.md')));
  const paths = context(['web-explore', '--area', 'frontend']);
  assert.ok(!paths.includes('conventions'));
  assert.ok(!paths.includes('guide.md'));
});

test('explore rejects a redirected local folder', (t) => {
  const { root, run } = project(t);
  const protectedFolder = path.join(root, 'src');
  fs.mkdirSync(protectedFolder);
  fs.symlinkSync(protectedFolder, path.join(root, '.harness/local'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.match(run(['explore', 'queue'], { ok: false }), /redirected/);
  assert.deepEqual(fs.readdirSync(protectedFolder), []);
});

test('a conflict blocks every write', (t) => {
  const root = temporaryDirectory(t);
  write(path.join(root, 'CLAUDE.md'), 'custom');
  assert.throws(() => install(root, 'npm', { apply: true }), /CLAUDE\.md/);
  assert.deepEqual(fs.readdirSync(root), ['CLAUDE.md']);
  assert.equal(read(path.join(root, 'CLAUDE.md')), 'custom');
});

test('both clients receive identical skills and entry points', (t) => {
  const { root } = project(t, 'npm');
  const skills = (client) => Object.fromEntries(fs.readdirSync(path.join(root, client, 'skills'))
    .map((name) => [name, read(path.join(root, client, 'skills', name, 'SKILL.md'))]));
  assert.ok('web-qa' in skills('.agents'));
  assert.deepEqual(skills('.agents'), skills('.claude'));
  assert.equal(read(path.join(root, 'AGENTS.md')), read(path.join(root, 'CLAUDE.md')));
});

test('a checkpoint survives handoff and stays out of Git', (t) => {
  const { root, run } = project(t);
  run(['checkpoint', '--task', 'APP-5', '--done', 'API', '--next', 'test UI']);
  assert.ok(run(['resume']).includes('test UI'));
  git(root, 'init', '-q');
  assert.ok(!git(root, 'status', '--porcelain', '-uall').includes('checkpoint.md'));
  run(['checkpoint', '--task', 'APP-5'], { ok: false });
});

test('a checkpoint records its Git position and resume flags drift', (t) => {
  const { root, run } = project(t);
  const state = path.join(root, '.harness/local/checkpoint.md');
  run(['checkpoint', '--task', 'APP-5', '--done', 'API', '--next', 'test UI']);
  assert.match(read(state), /^Saved: \d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/m);
  assert.ok(read(state).includes('Branch: none (no Git)'));
  git(root, 'init', '-q', '-b', 'dev');
  git(root, ...GIT_IDENTITY, 'commit', '-q', '--allow-empty', '-m', 'one');
  run(['checkpoint', '--task', 'APP-5', '--done', 'API', '--next', 'test UI']);
  assert.ok(read(state).includes('Branch: dev'));
  assert.match(read(state), /^Commit: [0-9a-f]{7,}$/m);
  assert.ok(!run(['resume']).includes('Warning'));
  git(root, ...GIT_IDENTITY, 'commit', '-q', '--allow-empty', '-m', 'two');
  git(root, 'switch', '-q', '-c', 'feature');
  const output = run(['resume']);
  assert.ok(output.includes('Warning: Branch changed: checkpoint dev, now feature.'));
  assert.ok(output.includes('Warning: Commit changed'));
});

test('missing project settings fail with a clear message', (t) => {
  const { root, run } = project(t);
  fs.unlinkSync(path.join(root, '.harness/project.json'));
  for (const action of ['resume', 'check']) {
    const error = run([action], { ok: false });
    assert.ok(error.includes('Missing .harness/project.json'));
    assert.ok(!error.includes('    at '));
  }
  run(['checkpoint', '--task', 'APP-5', '--done', 'API', '--next', 'test UI']);
});

test('checks propagate exit status and substitute the Node.js interpreter', (t) => {
  const { root, run } = project(t);
  write(path.join(root, '.harness/project.json'), JSON.stringify({ checks: {
    pass: ['{node}', '-e', 'console.log(6 * 7)'],
    fail: ['{node}', '-e', 'process.exit(3)'],
    spaced: ['{node}', '-e', 'console.log(process.argv[1])', 'two words'],
  } }));
  const log = (name) => read(path.join(root, '.harness/local/checks', `${name}.log`));
  assert.match(run(['check', 'pass']), /^pass passed in [\d.]+s/);
  assert.ok(log('pass').includes('42'));
  run(['check', 'spaced']);
  assert.ok(log('spaced').includes('two words'));
  assert.match(run(['check', 'fail'], { ok: false }), /exit code 3/);
  run(['check', 'unknown'], { ok: false });
  run(['check', 'toString'], { ok: false });
  run(['check'], { ok: false });
});

const hasNpm = spawnSync('npm', ['--version'], { shell: true }).status === 0;

test('checks run npm through its Windows command shim', { skip: !hasNpm && 'npm is not installed' }, (t) => {
  const { root, run } = project(t, 'npm');
  write(path.join(root, 'package.json'), JSON.stringify({ scripts: { test: 'node -e "console.log(\'npm says hi\')"' } }));
  run(['check', 'test']);
  assert.ok(read(path.join(root, '.harness/local/checks/test.log')).includes('npm says hi'));
});

test('the staged devlog entry must match the task', (t) => {
  const { root, run } = project(t);
  git(root, 'init', '-q');
  const message = path.join(root, 'message');
  write(message, 'fix(queue): resume\n\nTask: APP-2\n');
  write(path.join(root, 'production/devlog.md'), '## APP-2 (Resume)\n- What: resume\n- Why: interrupted\n- Next: none\n');
  run(['commit-check', message], { ok: false });
  git(root, 'add', 'production/devlog.md');
  run(['commit-check', message]);
  write(message, 'feat: new\n\nTask: APP-22\n');
  run(['commit-check', message], { ok: false });
  write(message, 'feat: no ticket');
  assert.match(run(['commit-check', message], { ok: false }), /Missing Task: APP-<number>/);
  write(message, 'fix: no ticket');
  run(['commit-check', message]);
  write(message, 'fix: wrong task line\n\nTask: APP-two\n');
  assert.match(run(['commit-check', message], { ok: false }), /Write the task line as Task: APP-<number>/);
  write(message, 'docs: readme');
  run(['commit-check', message]);
  write(message, '\uFEFFfix(queue): resume\r\n\r\nTask: APP-2\r\n');
  run(['commit-check', message]);
});

test('the devlog heading must start with the exact task', (t) => {
  const { root, run } = project(t);
  git(root, 'init', '-q');
  const message = path.join(root, 'message');
  write(message, 'fix(queue): resume\n\nTask: APP-2\n');
  write(path.join(root, 'production/devlog.md'), '## APP-1 (Queue)\n- What: queue\n- Why: unblocks APP-2\n- Next: none\n');
  git(root, 'add', 'production/devlog.md');
  assert.match(run(['commit-check', message], { ok: false }), /## APP-2 \(Title\)/);
  write(message, 'fix(queue): resume\n\nTask: APP-1\n');
  run(['commit-check', message]);
});
