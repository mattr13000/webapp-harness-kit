"""Shared local commands. Run from a trusted checkout."""
import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
CONFIG = json.loads((ROOT / '.harness/project.json').read_text(encoding='utf8'))
STATE = ROOT / 'production/session-state/active.md'
DEVICE_TARGETS = ('desktop-only', 'desktop-first', 'mobile-first', 'multi-device')


def save_devices(target):
    path = ROOT / '.harness/devices.json'
    if path.is_symlink() or path.resolve() != path:
        raise ValueError('Refusing a redirected device settings path.')
    settings = {'target': target}
    if path.exists():
        if json.loads(path.read_text(encoding='utf8')) != settings:
            raise ValueError('Device settings already exist. Review changes with the user.')
        return
    with path.open('x', encoding='utf8') as stream:
        stream.write(json.dumps(settings, indent=2) + '\n')


def prototype_folder(name, existing):
    if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', name) or len(name) > 64:
        raise ValueError('Use a lowercase slug up to 64 characters long.')
    if re.fullmatch(r'con|prn|aux|nul|(?:com|lpt)[1-9]', name):
        raise ValueError('Reserved folder name.')
    scaffold = {'AGENTS.md', 'CLAUDE.md', 'production', 'README.md', 'LICENSE', '__pycache__'}
    if not any(path.name not in scaffold and not path.name.startswith('.') for path in ROOT.iterdir()):
        raise ValueError('Explore requires an existing project.')
    folder = ROOT
    for part in ('.harness', 'local', 'prototypes', name):
        folder /= part
        if folder.is_symlink() or folder.resolve() != folder:
            raise ValueError('Refusing a redirected prototype path.')
    if existing:
        if not folder.is_dir():
            raise ValueError('Prototype does not exist.')
    else:
        folder.mkdir(parents=True, exist_ok=False)
    return folder.relative_to(ROOT).as_posix()


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, encoding='utf8', errors='replace')


def check(names):
    checks = CONFIG['checks']
    selected = names or CONFIG.get('default_checks', [])
    if not selected:
        raise ValueError('Configure checks and default_checks in .harness/project.json first.')
    for key in selected:
        argv = checks.get(key)
        if not isinstance(argv, list) or not argv or not all(isinstance(s, str) for s in argv):
            raise ValueError('Unknown or invalid check: ' + key)
        command = [sys.executable if s == '{python}' else s for s in argv]
        command[0] = shutil.which(command[0]) or command[0]
        print('Running', key, command, flush=True)
        subprocess.run(command, cwd=ROOT, check=True)


def commit_check(message):
    if not re.match(r'^(feat|fix)(\([^)]+\))?!?:\s', message):
        return
    prefix = re.escape(CONFIG['prefix'])
    match = re.search(rf'^Task:\s*({prefix}-[0-9]+)[ \t]*$', message, re.M)
    if not match:
        raise ValueError('Missing Task: ' + CONFIG['prefix'] + '-<number>')
    diff = git('diff', '--cached', '--no-color', '--unified=0', '--', 'production/devlog.md')
    added = '\n'.join(line[1:] for line in diff.splitlines() if line.startswith('+') and not line.startswith('+++'))
    sections = re.split(r'(?m)^## ', added)
    if not any(re.search(r'\b' + match[1] + r'\b', entry) and
               all(re.search(rf'(?m)^- {label}: [^\s]', entry) for label in ('What', 'Why', 'Next'))
               for entry in sections):
        raise ValueError('Stage the matching devlog entry with What, Why and Next.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='action', required=True)
    commands.add_parser('resume')
    commands.add_parser('devices').add_argument('target', choices=DEVICE_TARGETS)
    explore = commands.add_parser('explore', help='Create an isolated prototype folder')
    explore.add_argument('name')
    explore.add_argument('--existing', action='store_true', help='Locate an existing experiment')
    commands.add_parser('check').add_argument('names', nargs='*')
    commands.add_parser('commit-check').add_argument('message_file', type=Path)
    save = commands.add_parser('checkpoint')
    for key in ('task', 'done', 'next'):
        save.add_argument('--' + key, required=True)
    save.add_argument('--blocked', default='None')
    args = parser.parse_args()
    if args.action == 'devices':
        save_devices(args.target)
    elif args.action == 'explore':
        print(prototype_folder(args.name, args.existing))
    elif args.action == 'check':
        check(args.names)
    elif args.action == 'commit-check':
        commit_check(args.message_file.read_text(encoding='utf-8-sig'))
    elif args.action == 'resume':
        print(CONFIG['name'], CONFIG['stack'], 'Checks:', list(CONFIG['checks']))
        print(STATE.read_text(encoding='utf8') if STATE.exists() else 'No checkpoint yet.')
        if (ROOT / '.git').exists():
            print(git('status', '--short', '--branch'))
    else:
        tmp = STATE.with_suffix('.tmp')
        tmp.write_text(f'# {args.task}\n\nDone: {args.done}\nNext: {args.next}\nBlocked: {args.blocked}\n', encoding='utf8')
        tmp.replace(STATE)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, RuntimeError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
