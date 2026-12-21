// Runs the template's harness commands on the kit repository itself, for its own tickets and checks.
// The installer refuses to install the kit into itself, so this entry point points the commands here.
// Usage: node harness.mjs <command>, with the same commands as node .harness/run.mjs in an installed project.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const kit = path.dirname(fileURLToPath(import.meta.url));
process.env.HARNESS_ROOT = kit;
await import(pathToFileURL(path.join(kit, 'template/.harness/run.mjs')).href);
