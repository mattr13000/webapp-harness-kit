"""Preview, apply or verify a local Mattr Web Harness installation."""
import argparse
import json
from pathlib import Path

KIT = Path(__file__).resolve().parent


def payload(profile, name):
    settings = json.loads((KIT / 'profiles' / (profile + '.json')).read_text(encoding='utf8'))
    settings['name'] = settings.get('name') or name
    files = {p.relative_to(KIT / 'template'): p.read_bytes()
             for p in (KIT / 'template').rglob('*')
             if p.is_file() and '__pycache__' not in p.parts}
    files[Path('.harness/project.json')] = (json.dumps(settings, indent=2, ensure_ascii=False) + '\n').encode()
    files[Path('.harness/LICENSE')] = (KIT / 'LICENSE').read_bytes()
    for skill in (KIT / 'skills').glob('*/SKILL.md'):
        for adapter in ('.agents', '.claude'):
            files[Path(adapter, 'skills', skill.parent.name, skill.name)] = skill.read_bytes()
    if profile == 'dlp-deck':
        files[Path('.harness/pilot.md')] = (KIT / 'examples/dlp-deck.md').read_bytes()
    return files


def install(target, profile, apply=False, *, verify=False):
    if apply and verify:
        raise ValueError('Choose either apply or verify.')
    root = target.resolve(strict=True)
    if not root.is_dir() or root == KIT or KIT in root.parents:
        raise ValueError('Choose a project directory outside the kit.')
    pending, conflicts = {}, []
    files = payload(profile, root.name)
    for rel, data in files.items():
        path = root / rel
        if (path.resolve() != path or path.is_symlink() or
                any(p.exists() and not p.is_dir() for p in path.parents)):
            conflicts.append(rel)
        elif not path.exists():
            pending[path] = data
        elif not path.is_file() or path.read_bytes().replace(b'\r\n', b'\n') != data.replace(b'\r\n', b'\n'):
            conflicts.append(rel)
    if conflicts or (verify and pending):
        issues = ['No files written.']
        if conflicts:
            issues.append('Conflicting paths:')
            issues.extend(str(path) for path in sorted(conflicts))
        if verify and pending:
            issues.append('Missing files:')
            issues.extend(str(path.relative_to(root)) for path in sorted(pending))
        raise ValueError('\n'.join(issues))
    if verify:
        print(f'Verified {len(files)} files for {profile} in {root}')
        return
    print(f'Target: {root} (profile: {profile})')
    for path, data in pending.items():
        print('create', path.relative_to(root))
        if apply:
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open('xb') as stream:
                stream.write(data)
    print('Applied' if apply else 'Preview only', len(pending), 'new files')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument('target', type=Path)
    parser.add_argument('--profile', choices=sorted(p.stem for p in (KIT / 'profiles').glob('*.json')), default='generic')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--apply', action='store_true', help='Create missing files after a conflict check')
    mode.add_argument('--verify', action='store_true', help='Compare installed files with this kit without writing')
    args = parser.parse_args()
    try:
        install(args.target, args.profile, args.apply, verify=args.verify)
    except (OSError, ValueError) as error:
        parser.error(str(error))
