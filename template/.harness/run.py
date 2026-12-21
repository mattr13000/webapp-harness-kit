"""Shared local commands. Run from a trusted checkout."""
import argparse
import json
from datetime import datetime
from pathlib import Path
import re
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / 'production/session-state/active.md'
DEVICE_TARGETS = ('desktop-only', 'desktop-first', 'mobile-first', 'multi-device')


def load_config():
    path = ROOT / '.harness/project.json'
    try:
        return json.loads(path.read_text(encoding='utf8'))
    except FileNotFoundError:
        raise ValueError('Missing .harness/project.json. Restore it or rerun the installer preview.') from None
    except json.JSONDecodeError as error:
        raise ValueError(f'Invalid .harness/project.json: {error}') from None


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


def git_value(*args):
    """Return one line of Git output, or None outside a repository or without Git."""
    try:
        result = subprocess.run(['git', *args], cwd=ROOT, capture_output=True, encoding='utf8', errors='replace')
    except OSError:
        return None
    return result.stdout.strip() if result.returncode == 0 and result.stdout.strip() else None


def git_position():
    """Describe the current branch and commit as checkpoint fields."""
    if git_value('rev-parse', '--is-inside-work-tree') != 'true':
        return {'Branch': 'none (no Git)', 'Commit': 'none'}
    return {
        'Branch': git_value('symbolic-ref', '--short', 'HEAD') or 'detached',
        'Commit': git_value('rev-parse', '--short', 'HEAD') or 'none',
    }


def save_checkpoint(task, done, next_action, blocked):
    fields = {'Saved': datetime.now().astimezone().isoformat(timespec='seconds'), **git_position(),
              'Done': done, 'Next': next_action, 'Blocked': blocked}
    body = '\n'.join(f'{key}: {value}' for key, value in fields.items())
    tmp = STATE.with_suffix('.tmp')
    tmp.write_text(f'# {task}\n\n{body}\n', encoding='utf8')
    tmp.replace(STATE)


def checkpoint_drift(text):
    """List differences between the saved Git position and the current one."""
    saved = dict(re.findall(r'(?m)^(Branch|Commit): (.+)$', text))
    if not saved:
        return ['Checkpoint has no Git position. Compare it with the branch and diff manually.']
    current = git_position()
    return [f'{key} changed: checkpoint {saved[key]}, now {current[key]}.'
            for key in ('Branch', 'Commit') if key in saved and saved[key] != current[key]]


def resume(config):
    print(config.get('name'), config.get('stack'), 'Checks:', list(config.get('checks', {})))
    if not STATE.exists():
        print('No checkpoint yet.')
    else:
        text = STATE.read_text(encoding='utf8')
        print(text)
        for warning in checkpoint_drift(text):
            print('Warning:', warning)
    if git_value('rev-parse', '--is-inside-work-tree') == 'true':
        print(git('status', '--short', '--branch'))


def check(config, names):
    checks = config.get('checks', {})
    selected = names or config.get('default_checks', [])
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


def commit_check(config, message):
    if not re.match(r'^(feat|fix)(\([^)]+\))?!?:\s', message):
        return
    prefix = re.escape(config['prefix'])
    match = re.search(rf'^Task:\s*({prefix}-[0-9]+)[ \t]*$', message, re.M)
    if not match:
        raise ValueError('Missing Task: ' + config['prefix'] + '-<number>')
    diff = git('diff', '--cached', '--no-color', '--unified=0', '--', 'production/devlog.md')
    added = '\n'.join(line[1:] for line in diff.splitlines() if line.startswith('+') and not line.startswith('+++'))
    sections = re.split(r'(?m)^## ', added)
    if not any(re.match(re.escape(match[1]) + r'\b', entry) and
               all(re.search(rf'(?m)^- {label}: [^\s]', entry) for label in ('What', 'Why', 'Next'))
               for entry in sections):
        raise ValueError(f'Stage a devlog entry headed "## {match[1]} (Title)" with What, Why and Next.')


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
        check(load_config(), args.names)
    elif args.action == 'commit-check':
        commit_check(load_config(), args.message_file.read_text(encoding='utf-8-sig'))
    elif args.action == 'resume':
        resume(load_config())
    else:
        save_checkpoint(args.task, args.done, args.next, args.blocked)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, RuntimeError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
