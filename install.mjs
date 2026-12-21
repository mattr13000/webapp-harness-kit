// Preview, apply or verify a local Mattr Web Harness installation.
// Never runs project code. Never overwrites an existing file. Uses only Node.js built-in modules.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

export const KIT = fs.realpathSync(path.dirname(fileURLToPath(import.meta.url)));
// Git-ignored folder for local trial projects, such as clones compared with and without the kit.
export const TRIALS = path.join(KIT, 'trials');
const SKIPPED_FOLDERS = new Set(['node_modules', '__pycache__']);

export function profileNames() {
  return fs.readdirSync(path.join(KIT, 'profiles'))
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -'.json'.length))
    .sort();
}

function listFiles(directory, prefix = '') {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory() && !SKIPPED_FOLDERS.has(entry.name)) {
      files.push(...listFiles(path.join(directory, entry.name), relative));
    } else if (entry.isFile()) {
      files.push(relative);
    }
  }
  return files;
}

// A profile's "next_steps": actions the installer never runs itself, shown after the file list.
function profileNextSteps(profile) {
  const settings = JSON.parse(fs.readFileSync(path.join(KIT, 'profiles', `${profile}.json`), 'utf8'));
  return settings.next_steps ?? [];
}

// Every file the profile installs, keyed by its POSIX path relative to the project root.
function payload(profile, projectName) {
  const settings = JSON.parse(fs.readFileSync(path.join(KIT, 'profiles', `${profile}.json`), 'utf8'));
  settings.name = settings.name || projectName;
  // A profile's "files" map installs extra files: destination path to a source path in the kit.
  const extraFiles = settings.files ?? {};
  delete settings.files;
  delete settings.next_steps;
  const files = new Map();
  for (const relative of listFiles(path.join(KIT, 'template'))) {
    files.set(relative, fs.readFileSync(path.join(KIT, 'template', relative)));
  }
  files.set('.harness/project.json', Buffer.from(JSON.stringify(settings, null, 2) + '\n'));
  files.set('.harness/LICENSE', fs.readFileSync(path.join(KIT, 'LICENSE')));
  for (const skill of fs.readdirSync(path.join(KIT, 'skills'))) {
    const source = path.join(KIT, 'skills', skill, 'SKILL.md');
    if (fs.existsSync(source)) {
      for (const client of ['.agents', '.claude']) {
        files.set(`${client}/skills/${skill}/SKILL.md`, fs.readFileSync(source));
      }
    }
  }
  for (const [destination, source] of Object.entries(extraFiles)) {
    files.set(destination, fs.readFileSync(path.join(KIT, source)));
  }
  return files;
}

function withoutCarriageReturns(buffer) {
  return buffer.toString('latin1').replaceAll('\r\n', '\n');
}

// 'missing', 'same' or 'conflict' for one planned file.
function plannedFileState(root, relative, data) {
  const parts = relative.split('/');
  let current = root;
  for (const [index, part] of parts.entries()) {
    current = path.join(current, part);
    const stats = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!stats) {
      return 'missing';
    }
    const isLast = index === parts.length - 1;
    if (stats.isSymbolicLink() || (isLast ? !stats.isFile() : !stats.isDirectory())) {
      return 'conflict';
    }
  }
  const same = withoutCarriageReturns(fs.readFileSync(current)) === withoutCarriageReturns(data);
  return same ? 'same' : 'conflict';
}

function isInside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

/**
 * Check every planned file, then write missing ones only when apply is set.
 * Returns { root, profile, total, created } and throws before any write when a path conflicts.
 */
export function install(target, profile = 'generic', { apply = false, verify = false } = {}) {
  if (apply && verify) {
    throw new Error('Choose either apply or verify.');
  }
  if (!profileNames().includes(profile)) {
    throw new Error(`Unknown profile: ${profile}. Choose ${profileNames().join(', ')}.`);
  }
  const root = fs.realpathSync(target);
  const trialProject = isInside(TRIALS, root) && root !== TRIALS;
  if (!fs.statSync(root).isDirectory() || (isInside(KIT, root) && !trialProject)) {
    throw new Error('Choose a project directory outside the kit, or a project folder under trials/.');
  }
  const files = payload(profile, path.basename(root));
  const pending = [];
  const conflicts = [];
  for (const [relative, data] of files) {
    const state = plannedFileState(root, relative, data);
    if (state === 'missing') {
      pending.push(relative);
    } else if (state === 'conflict') {
      conflicts.push(relative);
    }
  }
  if (conflicts.length || (verify && pending.length)) {
    const issues = ['No files written.'];
    if (conflicts.length) {
      issues.push('Conflicting paths:', ...conflicts.sort());
    }
    if (verify && pending.length) {
      issues.push('Missing files:', ...[...pending].sort());
    }
    throw new Error(issues.join('\n'));
  }
  if (apply) {
    for (const relative of pending) {
      const destination = path.join(root, relative);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, files.get(relative), { flag: 'wx' });
    }
  }
  return { root, profile, total: files.size, created: pending, nextSteps: profileNextSteps(profile) };
}

function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    strict: true,
    options: {
      profile: { type: 'string', default: 'generic' },
      apply: { type: 'boolean', default: false },
      verify: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  const usage = `Usage: node install.mjs TARGET [--profile ${profileNames().join('|')}] [--apply | --verify]`;
  if (values.help) {
    console.log(usage);
    return;
  }
  if (positionals.length !== 1) {
    throw new Error(`Expected one target directory.\n${usage}`);
  }
  const result = install(positionals[0], values.profile, { apply: values.apply, verify: values.verify });
  if (values.verify) {
    console.log(`Verified ${result.total} files for ${result.profile} in ${result.root}`);
    return;
  }
  console.log(`Target: ${result.root} (profile: ${result.profile})`);
  for (const relative of result.created) {
    console.log(`create ${relative}`);
  }
  console.log(`${values.apply ? 'Applied' : 'Preview only'} ${result.created.length} new files`);
  if (result.nextSteps.length) {
    console.log('Next steps, not run by the installer:');
    result.nextSteps.forEach((step) => console.log(`- ${step}`));
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`install.mjs: error: ${error.message}`);
    process.exitCode = 1;
  }
}
