"""Print the pre-install workflow and local project landmarks without running target code."""

import argparse
from pathlib import Path


KIT = Path(__file__).resolve().parent
LANDMARKS = (
    'AGENTS.md', 'CLAUDE.md', 'README.md', 'package.json', 'pyproject.toml',
    'requirements.txt', 'Cargo.toml', 'go.mod', 'Package.swift', 'composer.json',
    'index.html', 'src', 'app', 'server', 'client', 'tests', 'docs', '.github',
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('workflow', choices=('start', 'adopt'))
    parser.add_argument('target', type=Path)
    args = parser.parse_args()
    root = args.target.resolve()
    if not root.is_dir():
        parser.error('Choose an existing directory.')
    names = {path.name for path in root.iterdir()}
    skill = KIT / 'skills' / f'web-{args.workflow}' / 'SKILL.md'
    print('Target:', root)
    print('Agreement:', KIT / 'template/.harness/WORKFLOW.md')
    print('Local setup guide after approval:', KIT / 'INSTALL.md')
    print('Root landmarks:', ', '.join(name for name in LANDMARKS if name in names) or 'none recognized')
    print(skill.read_text(encoding='utf8'))


if __name__ == '__main__':
    main()
