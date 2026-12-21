// Shared local commands for an installed project: checks, checkpoints, devices, prototypes and commit checks.
// Run from a trusted checkout with Node.js 22 or later. Uses only Node.js built-in modules.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const STATE = path.join(ROOT, 'production/session-state/active.md');
const DEVICE_TARGETS = ['desktop-only', 'desktop-first', 'mobile-first', 'multi-device'];
const USAGE = `Usage: node .harness/run.mjs <command>

Commands:
  resume                          Show the checkpoint, Git drift and working tree status
  checkpoint --task TASK --done RESULT --next ACTION [--blocked DECISION]
  check [NAME ...]                Run configured checks (default_checks without names)
  commit-check MESSAGE_FILE       Check a feat or fix message against the staged devlog
  devices TARGET                  Record ${DEVICE_TARGETS.join(', ')}
  explore NAME [--existing]       Create or locate a Git-ignored prototype folder
  hooks [--enable | --disable]    Show, enable or disable the harness Git hooks
  branch-check                    Refuse a commit on a protected branch (used by the pre-commit hook)`;
const HOOKS_PATH = '.harness/git-hooks';
const HOOK_NAMES = ['commit-msg', 'pre-commit'];

function loadConfig() {
  const file = path.join(ROOT, '.harness/project.json');
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error('Missing .harness/project.json. Restore it or rerun the installer preview.');
    }
    throw error;
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`Invalid .harness/project.json: ${error.message}`);
  }
}

// True when any existing component between the project root and the target is a link or junction.
function isRedirected(target) {
  const relative = path.relative(ROOT, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    return true;
  }
  let current = ROOT;
  for (const part of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    let stats;
    try {
      stats = fs.lstatSync(current);
    } catch (error) {
      if (error.code === 'ENOENT') {
        return false;
      }
      throw error;
    }
    if (stats.isSymbolicLink()) {
      return true;
    }
  }
  return false;
}

function saveDevices(target) {
  const file = path.join(ROOT, '.harness/devices.json');
  if (isRedirected(file)) {
    throw new Error('Refusing a redirected device settings path.');
  }
  if (fs.existsSync(file)) {
    const current = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (current?.target !== target || Object.keys(current).length !== 1) {
      throw new Error('Device settings already exist. Review changes with the user.');
    }
    return;
  }
  fs.writeFileSync(file, JSON.stringify({ target }, null, 2) + '\n', { flag: 'wx' });
}

function prototypeFolder(name, existing) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) || name.length > 64) {
    throw new Error('Use a lowercase slug up to 64 characters long.');
  }
  if (/^(?:con|prn|aux|nul|(?:com|lpt)[1-9])$/.test(name)) {
    throw new Error('Reserved folder name.');
  }
  const scaffold = new Set(['AGENTS.md', 'CLAUDE.md', 'production', 'README.md', 'LICENSE', 'node_modules']);
  const projectEntries = fs.readdirSync(ROOT).filter((entry) => !scaffold.has(entry) && !entry.startsWith('.'));
  if (projectEntries.length === 0) {
    throw new Error('Explore requires an existing project.');
  }
  const folder = path.join(ROOT, '.harness', 'local', 'prototypes', name);
  if (isRedirected(folder)) {
    throw new Error('Refusing a redirected prototype path.');
  }
  if (existing) {
    if (!fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory()) {
      throw new Error('Prototype does not exist.');
    }
  } else {
    fs.mkdirSync(path.dirname(folder), { recursive: true });
    try {
      fs.mkdirSync(folder);
    } catch (error) {
      if (error.code === 'EEXIST') {
        throw new Error('Prototype already exists. Add --existing to continue it.');
      }
      throw error;
    }
  }
  return path.relative(ROOT, folder).split(path.sep).join('/');
}

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

// One trimmed line of Git output, or null outside a repository or without Git.
function gitValue(args) {
  const result = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  if (result.error || result.status !== 0) {
    return null;
  }
  return result.stdout.trim() || null;
}

function isInsideGit() {
  return gitValue(['rev-parse', '--is-inside-work-tree']) === 'true';
}

function gitPosition() {
  if (!isInsideGit()) {
    return { Branch: 'none (no Git)', Commit: 'none' };
  }
  return {
    Branch: gitValue(['symbolic-ref', '--short', 'HEAD']) ?? 'detached',
    Commit: gitValue(['rev-parse', '--short', 'HEAD']) ?? 'none',
  };
}

// ISO 8601 local time with its UTC offset, for example 2026-12-21T10:30:00+01:00.
function localTimestamp(date = new Date()) {
  const offsetInMinutes = -date.getTimezoneOffset();
  const local = new Date(date.getTime() + offsetInMinutes * 60000).toISOString().slice(0, 19);
  const sign = offsetInMinutes >= 0 ? '+' : '-';
  const pad = (value) => String(Math.floor(Math.abs(value))).padStart(2, '0');
  return `${local}${sign}${pad(offsetInMinutes / 60)}:${pad(offsetInMinutes % 60)}`;
}

function saveCheckpoint({ task, done, next, blocked }) {
  const fields = { Saved: localTimestamp(), ...gitPosition(), Done: done, Next: next, Blocked: blocked };
  const body = Object.entries(fields).map(([key, value]) => `${key}: ${value}`).join('\n');
  const temporary = STATE.replace(/\.md$/, '.tmp');
  fs.writeFileSync(temporary, `# ${task}\n\n${body}\n`, 'utf8');
  fs.renameSync(temporary, STATE);
}

// Differences between the Git position saved in a checkpoint and the current one.
function checkpointDrift(text) {
  const saved = Object.fromEntries([...text.matchAll(/^(Branch|Commit): (.+)$/gm)].map((match) => [match[1], match[2].trim()]));
  if (Object.keys(saved).length === 0) {
    return ['Checkpoint has no Git position. Compare it with the branch and diff manually.'];
  }
  const current = gitPosition();
  return ['Branch', 'Commit']
    .filter((key) => key in saved && saved[key] !== current[key])
    .map((key) => `${key} changed: checkpoint ${saved[key]}, now ${current[key]}.`);
}

function resume(config) {
  const stack = Array.isArray(config.stack) && config.stack.length ? config.stack.join(', ') : 'no stack listed';
  const checks = Object.keys(config.checks ?? {});
  console.log(`${config.name ?? 'Unnamed project'} (${stack}) Checks: ${checks.join(', ') || 'none'}`);
  if (!fs.existsSync(STATE)) {
    console.log('No checkpoint yet.');
  } else {
    const text = fs.readFileSync(STATE, 'utf8');
    console.log(text);
    for (const warning of checkpointDrift(text)) {
      console.log(`Warning: ${warning}`);
    }
  }
  if (isInsideGit()) {
    console.log(git(['status', '--short', '--branch']));
  }
}

function findOnPath(command) {
  if (command.includes('/') || command.includes('\\')) {
    return fs.existsSync(command) ? command : null;
  }
  // On Windows only PATHEXT files run. A bare `npm` beside `npm.cmd` is a shell script for Git Bash.
  const windowsExtensions = (process.env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').toLowerCase().split(';').filter(Boolean);
  const hasWindowsExtension = windowsExtensions.includes(path.extname(command).toLowerCase());
  const extensions = process.platform !== 'win32' ? [''] : hasWindowsExtension ? [''] : windowsExtensions;
  for (const directory of (process.env.PATH ?? '').split(path.delimiter).filter(Boolean)) {
    for (const extension of extensions) {
      const candidate = path.join(directory, command + extension);
      if (fs.statSync(candidate, { throwIfNoEntry: false })?.isFile()) {
        return candidate;
      }
    }
  }
  return null;
}

// HARNESS_PYTHON wins, then the project's .venv, then python3 or python on PATH.
function pythonInterpreter() {
  if (process.env.HARNESS_PYTHON) {
    return process.env.HARNESS_PYTHON;
  }
  const venv = process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python';
  if (fs.existsSync(path.join(ROOT, venv))) {
    return path.join(ROOT, venv);
  }
  const names = process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python'];
  return names.map(findOnPath).find(Boolean) ?? names[0];
}

// cmd.exe reads one command line. Quote every argument that is not a plain word.
function quoteForCmd(value) {
  return /^[\w\-.:\\/=@+,]+$/.test(value) ? value : `"${value.replace(/"/g, '""')}"`;
}

// Windows refuses to spawn .cmd and .bat files directly, so they go through cmd.exe.
function runCommand([command, ...args], options) {
  const resolved = findOnPath(command) ?? command;
  if (process.platform === 'win32' && /\.(?:cmd|bat)$/i.test(resolved)) {
    const line = [resolved, ...args].map(quoteForCmd).join(' ');
    return spawnSync(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', `"${line}"`],
      { ...options, windowsVerbatimArguments: true });
  }
  return spawnSync(resolved, args, options);
}

function check(config, names) {
  const checks = config.checks ?? {};
  const selected = names.length ? names : (config.default_checks ?? []);
  if (selected.length === 0) {
    throw new Error('Configure checks and default_checks in .harness/project.json first.');
  }
  for (const key of selected) {
    const argv = Object.hasOwn(checks, key) ? checks[key] : null;
    if (!Array.isArray(argv) || argv.length === 0 || !argv.every((part) => typeof part === 'string')) {
      throw new Error(`Unknown or invalid check: ${key}`);
    }
    const command = argv.map((part) => {
      if (part === '{node}') {
        return process.execPath;
      }
      return part === '{python}' ? pythonInterpreter() : part;
    });
    console.log(`Running ${key}: ${JSON.stringify(command)}`);
    const result = runCommand(command, { cwd: ROOT, stdio: 'inherit' });
    if (result.error) {
      throw new Error(`Cannot run check ${key}: ${result.error.message}`);
    }
    if (result.status !== 0) {
      throw new Error(`Check ${key} failed with exit code ${result.status ?? result.signal}.`);
    }
  }
}

// The first commit of a new repository may land on main. Later commits go through dev or a feature branch.
function branchCheck(config) {
  const protectedBranches = config.protected_branches ?? ['main'];
  if (!Array.isArray(protectedBranches) || !protectedBranches.every((name) => typeof name === 'string')) {
    throw new Error('protected_branches in .harness/project.json must be a list of branch names.');
  }
  const branch = gitValue(['symbolic-ref', '--short', 'HEAD']);
  const hasCommits = gitValue(['rev-parse', '--verify', '--quiet', 'HEAD']) !== null;
  if (branch && hasCommits && protectedBranches.includes(branch)) {
    throw new Error(`Direct commits on ${branch} are not allowed. Commit on dev or a feature branch, then merge as authorized.`);
  }
}

// Hook files that Git would stop running once core.hooksPath points elsewhere.
function existingDefaultHooks() {
  const folder = path.resolve(ROOT, gitValue(['rev-parse', '--git-path', 'hooks']) ?? '.git/hooks');
  if (!fs.existsSync(folder)) {
    return [];
  }
  return fs.readdirSync(folder).filter((name) => !name.endsWith('.sample') &&
    fs.statSync(path.join(folder, name)).isFile());
}

function hooks({ enable, disable }) {
  if (enable && disable) {
    throw new Error('Choose either --enable or --disable.');
  }
  const top = gitValue(['rev-parse', '--show-toplevel']);
  if (!top) {
    throw new Error('Not a Git repository. Initialize Git first, with user approval.');
  }
  if (fs.realpathSync(top) !== ROOT) {
    throw new Error('Harness hooks need the project root to be the Git root.');
  }
  const current = gitValue(['config', '--get', 'core.hooksPath']);
  const local = gitValue(['config', '--local', '--get', 'core.hooksPath']);
  if (disable) {
    if (local !== HOOKS_PATH) {
      console.log('Harness hooks are not enabled. Nothing changed.');
      return;
    }
    git(['config', '--local', '--unset', 'core.hooksPath']);
    console.log('Harness hooks disabled.');
    return;
  }
  if (!enable) {
    console.log(current === HOOKS_PATH
      ? `Harness hooks enabled: ${HOOK_NAMES.join(', ')} from ${HOOKS_PATH}.`
      : `Harness hooks disabled. core.hooksPath: ${current ?? 'default'}.`);
    return;
  }
  if (current === HOOKS_PATH) {
    console.log('Harness hooks already enabled.');
    return;
  }
  if (current) {
    throw new Error(`core.hooksPath is already ${current}. Nothing changed. ` +
      'Call "node .harness/run.mjs commit-check $1" from its commit-msg hook ' +
      'and "node .harness/run.mjs branch-check" from its pre-commit hook instead.');
  }
  const existing = existingDefaultHooks();
  if (existing.length) {
    throw new Error(`Existing hooks would stop running: ${existing.join(', ')}. Nothing changed. ` +
      'Move them under .harness/git-hooks or call the harness commands from them.');
  }
  for (const name of HOOK_NAMES) {
    const file = path.join(ROOT, HOOKS_PATH, name);
    if (isRedirected(file) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Missing hook file: ${HOOKS_PATH}/${name}. Restore it with the installer.`);
    }
    fs.chmodSync(file, 0o755);
  }
  git(['config', '--local', 'core.hooksPath', HOOKS_PATH]);
  console.log(`Harness hooks enabled: ${HOOK_NAMES.join(', ')}.`);
  if (process.platform !== 'win32') {
    console.log(`Other clones need the executable bit. Commit it with: git update-index --chmod=+x ${HOOKS_PATH}/*`);
  }
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function commitCheck(config, message) {
  if (!/^(?:feat|fix)(?:\([^)]+\))?!?:\s/.test(message)) {
    return;
  }
  const prefix = escapeRegExp(config.prefix);
  const task = message.match(new RegExp(`^Task:\\s*(${prefix}-[0-9]+)[ \\t]*$`, 'm'))?.[1];
  if (!task) {
    throw new Error(`Missing Task: ${config.prefix}-<number>`);
  }
  const diff = git(['diff', '--cached', '--no-color', '--unified=0', '--', 'production/devlog.md']);
  const added = diff.split(/\r?\n/)
    .filter((line) => line.startsWith('+') && !line.startsWith('+++'))
    .map((line) => line.slice(1))
    .join('\n');
  const headedByTask = new RegExp(`^${escapeRegExp(task)}\\b`);
  const hasEntry = added.split(/^## /m).some((entry) => headedByTask.test(entry) &&
    ['What', 'Why', 'Next'].every((label) => new RegExp(`^- ${label}: \\S`, 'm').test(entry)));
  if (!hasEntry) {
    throw new Error(`Stage a devlog entry headed "## ${task} (Title)" with What, Why and Next.`);
  }
}

function parse(args, options = {}) {
  return parseArgs({ args, options, allowPositionals: true, strict: true });
}

function expectPositionals(positionals, count, label) {
  if (positionals.length !== count) {
    throw new Error(`Expected ${label}.\n\n${USAGE}`);
  }
}

function main(argv) {
  const [action, ...rest] = argv;
  if (!action || action === '--help' || action === '-h') {
    console.log(USAGE);
    return;
  }
  if (action === 'resume') {
    expectPositionals(parse(rest).positionals, 0, 'no arguments');
    resume(loadConfig());
  } else if (action === 'checkpoint') {
    const { values, positionals } = parse(rest, {
      task: { type: 'string' }, done: { type: 'string' }, next: { type: 'string' },
      blocked: { type: 'string', default: 'None' },
    });
    expectPositionals(positionals, 0, '--task, --done and --next');
    if (!values.task || !values.done || !values.next) {
      throw new Error(`Checkpoint needs --task, --done and --next.\n\n${USAGE}`);
    }
    saveCheckpoint(values);
  } else if (action === 'check') {
    check(loadConfig(), parse(rest).positionals);
  } else if (action === 'commit-check') {
    const { positionals } = parse(rest);
    expectPositionals(positionals, 1, 'one message file');
    commitCheck(loadConfig(), fs.readFileSync(positionals[0], 'utf8').replace(/^﻿/, ''));
  } else if (action === 'devices') {
    const { positionals } = parse(rest);
    if (positionals.length !== 1 || !DEVICE_TARGETS.includes(positionals[0])) {
      throw new Error(`Choose one device target: ${DEVICE_TARGETS.join(', ')}.`);
    }
    saveDevices(positionals[0]);
  } else if (action === 'explore') {
    const { values, positionals } = parse(rest, { existing: { type: 'boolean', default: false } });
    expectPositionals(positionals, 1, 'one prototype name');
    console.log(prototypeFolder(positionals[0], values.existing));
  } else if (action === 'hooks') {
    const { values, positionals } = parse(rest, {
      enable: { type: 'boolean', default: false }, disable: { type: 'boolean', default: false },
    });
    expectPositionals(positionals, 0, 'only --enable or --disable');
    hooks(values);
  } else if (action === 'branch-check') {
    expectPositionals(parse(rest).positionals, 0, 'no arguments');
    branchCheck(loadConfig());
  } else {
    throw new Error(`Unknown command: ${action}\n\n${USAGE}`);
  }
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(process.env.HARNESS_DEBUG ? error.stack : error.message);
  process.exitCode = 1;
}
