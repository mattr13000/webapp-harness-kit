"""List context files for one task. Read only the project configuration."""

import argparse
import json
from pathlib import Path
import sys


ROOT = Path(__file__).resolve().parents[1]
SKILL_GUIDES = {
    'web-start': (),
    'web-adopt': (),
    'web-explore': (),
    'web-feature': (),
    'web-design-system': ('frontend',),
    'web-implement': ('development', 'verification'),
    'web-qa': ('verification',),
    'web-review': ('development', 'verification'),
    'web-resume': (),
    'web-release': ('delivery', 'verification'),
}
CLIENT_FOLDERS = {'claude': '.claude', 'codex': '.agents'}


def project_path(value):
    path = (ROOT / value).resolve()
    if not path.is_relative_to(ROOT):
        raise ValueError(f'Outside the project: {value}')
    return path


def module_guides(target):
    directory = project_path(target)
    if directory.is_file():
        directory = directory.parent
    relative = directory.relative_to(ROOT)
    for folder in (*reversed(relative.parents), relative):
        guide = ROOT / folder / 'HARNESS.md'
        if guide.is_file():
            yield guide


def context_paths(args):
    config = project_path('.harness/project.json')
    yield ROOT / '.harness/WORKFLOW.md'
    yield config
    devices = ROOT / '.harness/devices.json'
    if devices.is_file():
        yield devices
    settings = json.loads(config.read_text(encoding='utf8'))
    if not isinstance(settings, dict) or not isinstance(settings.get('guide', ''), str):
        raise ValueError('Expected a project object with an optional guide path.')
    guide = settings.get('guide')
    if args.skill == 'web-explore':
        for target in args.paths:
            project_path(target)
    else:
        if guide:
            yield project_path(guide)
        for target in args.paths or ['.']:
            yield from module_guides(target)
        for topic in (*SKILL_GUIDES[args.skill], *args.area):
            yield ROOT / '.harness/conventions' / f'{topic}.md'
    yield ROOT / CLIENT_FOLDERS[args.client] / 'skills' / args.skill / 'SKILL.md'
    if args.skill == 'web-resume':
        checkpoint = ROOT / 'production/session-state/active.md'
        if checkpoint.is_file():
            yield checkpoint


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('skill', choices=SKILL_GUIDES)
    parser.add_argument('paths', nargs='*', help='Affected files or directories under the project root')
    parser.add_argument('--client', choices=CLIENT_FOLDERS, default='codex')
    parser.add_argument('--area', action='append', choices=('frontend', 'backend'), default=[])
    args = parser.parse_intermixed_args()
    paths = dict.fromkeys(context_paths(args))
    for path in paths:
        if not project_path(path).is_file():
            raise ValueError(f'Missing context file: {path.relative_to(ROOT)}')
    for path in paths:
        print(path.relative_to(ROOT).as_posix())


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, RuntimeError) as error:
        sys.exit(str(error))
