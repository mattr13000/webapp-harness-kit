// Check the guardrails: zero-test detection, quiet output, {changed}, command sequences and the lint scripts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { GIT_IDENTITY, KIT, git, install, read, runNode, temporaryDirectory, write } from './helpers.mjs';

function project(t, profile = 'generic') {
  const root = temporaryDirectory(t);
  install(root, profile, { apply: true });
  const run = (args, options) => runNode(root, '.harness/run.mjs', args, options);
  const configure = (settings) => write(path.join(root, '.harness/project.json'), JSON.stringify(settings));
  const log = (name) => read(path.join(root, '.harness/local/checks', `${name}.log`));
  return { root, run, configure, log };
}

const print = (text) => ['{node}', '-e', `console.log(${JSON.stringify(text)})`];
const printArguments = ['{node}', '-e', 'console.log("args=" + process.argv.slice(1).join(","))'];

test('a check that ran no tests fails', (t) => {
  const { run, configure } = project(t);
  configure({ checks: {
    unittest: print('Ran 0 tests in 0.000s\n\nOK'),
    nodeTap: print('# tests 0\n# pass 0'),
    nodeSpec: print('ℹ tests 0\nℹ pass 0'),
    real: print('Ran 10 tests in 0.1s\n# tests 10'),
  } });
  for (const name of ['unittest', 'nodeTap', 'nodeSpec']) {
    assert.match(run(['check', name], { ok: false }), /ran no tests/, name);
  }
  run(['check', 'real']);
});

test('a failing check shows the end of its output and keeps the full log', (t) => {
  const { root, run, configure, log } = project(t);
  const lines = Array.from({ length: 100 }, (_, index) => `line ${index + 1}`).join('\n');
  configure({ checks: {
    fail: ['{node}', '-e', `console.log(${JSON.stringify(lines)}); process.exit(2)`],
    missing: ['{node}', '-e', 'console.error("npm error npx canceled due to missing packages"); process.exit(1)'],
  } });
  const output = run(['check', 'fail'], { ok: false });
  assert.ok(output.includes('line 100'));
  assert.ok(!output.includes('line 50\n'));
  assert.match(output, /exit code 2/);
  assert.ok(output.includes('Full output: .harness/local/checks/fail.log'));
  assert.ok(log('fail').includes('line 1\n'));
  assert.match(run(['check', 'missing'], { ok: false }), /Ask the user before adding it as a dev dependency/);
  assert.ok(fs.existsSync(path.join(root, '.harness/local/checks/missing.log')));
});

test('a check runs its commands in order and stops at the first failure', (t) => {
  const { root, run, configure, log } = project(t);
  configure({ checks: {
    sequence: [print('first'), ['{node}', '-e', 'process.exit(4)'], ['{node}', '-e', 'require("fs").writeFileSync("third", "")']],
    both: [print('one'), print('two')],
    empty: [],
    mixed: [print('one'), 'two'],
  } });
  assert.match(run(['check', 'sequence'], { ok: false }), /exit code 4/);
  assert.ok(!fs.existsSync(path.join(root, 'third')));
  run(['check', 'both']);
  assert.ok(log('both').includes('one') && log('both').includes('two'));
  run(['check', 'empty'], { ok: false });
  run(['check', 'mixed'], { ok: false });
});

test('{changed} passes the files changed since the branch left dev', (t) => {
  const { root, run, configure, log } = project(t);
  configure({ checks: { js: [...printArguments, '{changed:.js}'], all: [...printArguments, '{changed}'] } });
  run(['check', 'js'], { ok: false });
  git(root, 'init', '-q', '-b', 'dev');
  write(path.join(root, '.gitignore'), '.harness/local/\n');
  write(path.join(root, 'src/old.js'), '');
  git(root, 'add', '.');
  git(root, ...GIT_IDENTITY, 'commit', '-q', '-m', 'start');
  assert.match(run(['check', 'js']), /js skipped: no changed files/);
  git(root, 'switch', '-q', '-c', 'feature');
  write(path.join(root, 'src/committed.js'), '');
  git(root, 'add', 'src/committed.js');
  git(root, ...GIT_IDENTITY, 'commit', '-q', '-m', 'feature work');
  write(path.join(root, 'src/new file.js'), '');
  write(path.join(root, 'src/style.css'), '');
  write(path.join(root, 'src/old.js'), 'changed');
  run(['check', 'js']);
  assert.ok(log('js').includes('args=src/committed.js,src/new file.js,src/old.js\n'), log('js'));
  run(['check', 'all']);
  assert.ok(log('all').includes('src/style.css'));
  assert.ok(!log('all').includes('.harness/') && !log('all').includes('.agents/'));
  fs.rmSync(path.join(root, 'src/committed.js'));
  run(['check', 'js']);
  assert.ok(!log('js').includes('committed.js'));
});

test('the style check flags unclear code inside the lint scope', (t) => {
  const { root, configure } = project(t);
  configure({ checks: {}, lint: { files: ['src/**'] } });
  write(path.join(root, 'src/app.js'), [
    'const total = 1; const count = 2;',
    'if (ready) start();',
    'else stop();',
    'function buildPart2() {}',
    'const handleThing = () => {};',
    `const long = '${'x'.repeat(130)}';`,
    'const skipped = 1; const allowed = 2; // style-ok -- generated table',
    'for (let index = 0; index < 3; index += 1) {}',
    "const text = 'a; b';",
  ].join('\n'));
  write(path.join(root, 'lib/outside.js'), 'const a = 1; const b = 2;');
  const output = runNode(root, '.harness/lint/style.mjs', [], { ok: false });
  assert.match(output, /src\/app\.js:1: two statements on one line/);
  assert.match(output, /src\/app\.js:2: if with an else needs braces/);
  assert.match(output, /src\/app\.js:3: else without braces/);
  assert.match(output, /src\/app\.js:4: function name buildPart2/);
  assert.match(output, /src\/app\.js:5: function name handleThing/);
  assert.match(output, /src\/app\.js:6: line longer than 120 characters/);
  assert.doesNotMatch(output, /app\.js:(7|8|9):/);
  assert.doesNotMatch(output, /outside/);
  write(path.join(root, 'src/app.js'), 'const total = 1;\n');
  runNode(root, '.harness/lint/style.mjs', ['src/app.js', 'lib/outside.js']);
});

test('the color check keeps color literals in the token files', (t) => {
  const { root, configure } = project(t);
  configure({ checks: {}, lint: { files: ['src/**'], tokens: ['src/styles/tokens.css'] } });
  write(path.join(root, 'src/styles/tokens.css'), ':root { --accent: #ff8800; }');
  write(path.join(root, 'src/app.css'), '#fade { color: #fff; }\n.card { color: var(--accent); }');
  write(path.join(root, 'src/card.tsx'), [
    "const border = 'rgb(0, 0, 0)';",
    "const brand = '#123456'; // color-literal-ok -- partner logo",
    '// #abcdef in a comment',
  ].join('\n'));
  const output = runNode(root, '.harness/lint/colors.mjs', [], { ok: false });
  assert.match(output, /src\/app\.css:1: #fff belongs in src\/styles\/tokens\.css/);
  assert.match(output, /src\/card\.tsx:1: rgb\(/);
  assert.doesNotMatch(output, /tokens\.css:|#fade|#123456|#abcdef|app\.css:2/);
});

test('the npm profile installs the lint configs and a lint check on changed files', (t) => {
  const { root } = project(t, 'npm');
  const preview = runNode(temporaryDirectory(t), path.join(KIT, 'install.mjs'), ['.', '--profile', 'npm']);
  assert.match(preview, /Next steps, not run by the installer:\n- .*npm install --save-dev oxlint prettier/);
  const config = JSON.parse(read(path.join(root, '.harness/project.json')));
  assert.ok(fs.existsSync(path.join(root, '.oxlintrc.json')));
  assert.match(read(path.join(root, 'prettier.config.mjs')), /useTabs: true/);
  assert.ok(!('files' in config) && !('next_steps' in config));
  assert.deepEqual(config.default_checks, ['lint', 'test']);
  assert.ok(config.checks.lint.every((command) => command.some((part) => part.startsWith('{changed'))));
});
