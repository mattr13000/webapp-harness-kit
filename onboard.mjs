// Print the pre-install workflow and local project landmarks without running target code.
// Uses only Node.js built-in modules.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT = fs.realpathSync(path.dirname(fileURLToPath(import.meta.url)));
const WORKFLOWS = ['start', 'adopt'];
const LANDMARKS = [
  'AGENTS.md', 'CLAUDE.md', 'README.md', 'package.json', 'tsconfig.json', 'pyproject.toml',
  'requirements.txt', 'Cargo.toml', 'go.mod', 'Package.swift', 'composer.json',
  'index.html', 'src', 'app', 'server', 'client', 'tests', 'docs', '.github',
];
const USAGE = 'Usage: node onboard.mjs start|adopt TARGET_DIRECTORY';

function main([workflow, target, ...extra]) {
  if (!WORKFLOWS.includes(workflow) || !target || extra.length) {
    throw new Error(USAGE);
  }
  const root = path.resolve(target);
  if (!fs.statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error('Choose an existing directory.');
  }
  const names = new Set(fs.readdirSync(root));
  const skill = path.join(KIT, 'skills', `web-${workflow}`, 'SKILL.md');
  console.log('Target:', root);
  console.log('Agreement:', path.join(KIT, 'template/.harness/WORKFLOW.md'));
  console.log('Local setup guide after approval:', path.join(KIT, 'INSTALL.md'));
  console.log('Root landmarks:', LANDMARKS.filter((name) => names.has(name)).join(', ') || 'none recognized');
  console.log(fs.readFileSync(skill, 'utf8'));
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
