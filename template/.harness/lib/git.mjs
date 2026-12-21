// Read-only Git queries for the harness: position, worktrees and the shared directory.
// Results that cannot change during one command are cached for that process.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT, toPosix } from './project.mjs';

const cache = new Map();

function cached(key, compute) {
  if (!cache.has(key)) {
    cache.set(key, compute());
  }
  return cache.get(key);
}

export function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

// Trimmed Git output, or null outside a repository, without Git or on failure.
export function gitValue(args) {
  const result = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  if (result.error || result.status !== 0) {
    return null;
  }
  return result.stdout.trim() || null;
}

export function isInsideGit() {
  return cached('inside', () => gitValue(['rev-parse', '--is-inside-work-tree']) === 'true');
}

export function gitPosition() {
  return cached('position', () => {
    if (!isInsideGit()) {
      return { Branch: 'none (no Git)', Commit: 'none' };
    }
    return {
      Branch: gitValue(['symbolic-ref', '--short', 'HEAD']) ?? 'detached',
      Commit: gitValue(['rev-parse', '--short', 'HEAD']) ?? 'none',
    };
  });
}

// The harness folder inside the Git common directory, shared by every worktree. Null outside Git.
export function sharedDirectory() {
  return cached('shared', () => {
    if (!isInsideGit()) {
      return null;
    }
    const common = gitValue(['rev-parse', '--path-format=absolute', '--git-common-dir']) ??
      gitValue(['rev-parse', '--git-common-dir']);
    return path.join(path.resolve(ROOT, common), 'harness');
  });
}

export function samePath(first, second) {
  const normalize = (value) => {
    const resolved = path.resolve(value);
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  };
  return normalize(first) === normalize(second);
}

export function worktreePaths() {
  return cached('worktrees', () => (gitValue(['worktree', 'list', '--porcelain']) ?? '')
    .split(/\r?\n/)
    .filter((line) => line.startsWith('worktree '))
    .map((line) => path.resolve(line.slice('worktree '.length))));
}

// A worktree is live when Git still lists it and its folder still exists.
export function isLiveWorktree(folder) {
  return fs.existsSync(folder) && worktreePaths().some((candidate) => samePath(candidate, folder));
}

// Where this command runs, as recorded in ticket history and events.
export function currentPlace() {
  return { worktree: toPosix(ROOT), branch: gitPosition().Branch };
}
