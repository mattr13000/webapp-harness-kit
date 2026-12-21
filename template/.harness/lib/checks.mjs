// Run the checks configured in .harness/project.json as argument arrays, never through a shell string.
// Resolves {node} and {python}, and runs Windows .cmd tools such as npm through cmd.exe.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { logEvent } from './events.mjs';
import { ROOT } from './project.mjs';

function findOnPath(command) {
  if (command.includes('/') || command.includes('\\')) {
    return fs.existsSync(command) ? command : null;
  }
  // On Windows only PATHEXT files run. A bare `npm` beside `npm.cmd` is a shell script for Git Bash.
  const windowsExtensions = (process.env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').toLowerCase().split(';').filter(Boolean);
  const hasWindowsExtension = windowsExtensions.includes(path.extname(command).toLowerCase());
  const extensions = process.platform !== 'win32' || hasWindowsExtension ? [''] : windowsExtensions;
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

function resolvePlaceholders(argv) {
  return argv.map((part) => {
    if (part === '{node}') {
      return process.execPath;
    }
    return part === '{python}' ? pythonInterpreter() : part;
  });
}

export function runChecks(config, names) {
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
    const command = resolvePlaceholders(argv);
    console.log(`Running ${key}: ${JSON.stringify(command)}`);
    const startedAt = Date.now();
    const result = runCommand(command, { cwd: ROOT, stdio: 'inherit' });
    const exitCode = result.error ? null : result.status;
    logEvent('check', { name: key, ok: exitCode === 0, exitCode, durationMs: Date.now() - startedAt });
    if (result.error) {
      throw new Error(`Cannot run check ${key}: ${result.error.message}`);
    }
    if (result.status !== 0) {
      throw new Error(`Check ${key} failed with exit code ${result.status ?? result.signal}.`);
    }
  }
}
