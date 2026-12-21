"""Test the DLP Deck adapter in a disposable copy of tracked working files."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

from install import install


def pilot(source):
    if not (source / 'dlp_deck/main.py').is_file():
        raise ValueError('Expected DLP Deck checkout')
    files = subprocess.check_output(['git', 'ls-files', '-z'], cwd=source).decode().split('\0')
    with tempfile.TemporaryDirectory(prefix='webapp-pilot-') as tmp:
        root = Path(tmp)
        for name in filter(None, files):
            path = source / name
            if path.is_file() and not path.is_symlink() and source in path.resolve().parents:
                (root / name).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(path, root / name)
        install(root, 'dlp-deck', apply=True)
        env = dict(os.environ, DLP_DECK_DATA_DIR=str(root / 'data'), PYTHONPATH='')
        for action in ('resume', 'check'):
            subprocess.run([sys.executable, '.harness/run.py', action], cwd=root, env=env, check=True)


if __name__ == '__main__':
    pilot(Path(sys.argv[1]).resolve())
