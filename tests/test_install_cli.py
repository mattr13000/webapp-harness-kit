"""Exercise the local installer from outside the kit using disposable projects."""

import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


KIT = Path(__file__).resolve().parents[1]


def snapshot(root):
    return {path.relative_to(root): path.read_bytes() if path.is_file() else None
            for path in root.rglob('*')}


class LocalInstallationTest(unittest.TestCase):
    def setUp(self):
        workspace = tempfile.TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        self.workspace = Path(workspace.name)

    def command(self, *arguments, success=True):
        result = subprocess.run([sys.executable, '-B', *arguments], cwd=self.workspace,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode == 0, success, result.stdout + result.stderr)
        return result.stdout if success else result.stderr

    def test_preview_apply_verify_and_repeat_for_every_profile(self):
        for profile in ('generic', 'npm', 'dlp-deck'):
            with self.subTest(profile=profile):
                root = self.workspace / ('test app ' + profile)
                root.mkdir()
                (root / 'index.html').write_bytes(b'original')
                args = (KIT / 'install.py', root.name, '--profile', profile)
                before = snapshot(root)
                self.assertIn('Preview only', self.command(*args))
                self.assertIn('Missing', self.command(*args, '--verify', success=False))
                self.command(*args, '--apply', '--verify', success=False)
                self.command(*args, '--app', success=False)
                self.assertEqual(snapshot(root), before)
                self.command(*args, '--apply')
                self.assertEqual((root / 'index.html').read_bytes(), b'original')
                config = json.loads((root / '.harness/project.json').read_text(encoding='utf8'))
                expected = json.loads((KIT / 'profiles' / f'{profile}.json').read_text(encoding='utf8'))
                self.assertEqual(config['checks'], expected['checks'])
                self.assertEqual(config.get('default_checks'), expected.get('default_checks'))
                self.assertEqual((root / '.harness/pilot.md').exists(), profile == 'dlp-deck')
                for entry in ('AGENTS.md', 'CLAUDE.md'):
                    self.assertIn('.harness/WORKFLOW.md', (root / entry).read_text(encoding='utf8'))
                for client in ('claude', 'codex'):
                    self.command(root / '.harness/context.py', 'web-adopt', '--client', client)
                state = root / '.harness/local/test.txt'
                state.parent.mkdir()
                state.write_bytes(b'local state')
                installed = snapshot(root)
                self.assertIn('Verified', self.command(*args, '--verify'))
                self.assertIn('Applied 0 new files', self.command(*args, '--apply'))
                self.assertEqual(snapshot(root), installed)

    def test_custom_instructions_block_writes_and_list_both_conflicts(self):
        for name in ('AGENTS.md', 'CLAUDE.md'):
            (self.workspace / name).write_bytes(b'project instructions')
        before = snapshot(self.workspace)
        for flags in ([], ['--apply'], ['--verify']):
            error = self.command(KIT / 'install.py', '.', *flags, success=False)
            self.assertIn('AGENTS.md', error)
            self.assertIn('CLAUDE.md', error)
            self.assertEqual(snapshot(self.workspace), before)

    def test_verify_reports_missing_and_modified_files_without_repairs(self):
        args = (KIT / 'install.py', '.')
        self.command(*args, '--apply')
        (self.workspace / 'AGENTS.md').unlink()
        (self.workspace / 'CLAUDE.md').write_bytes(b'custom')
        before = snapshot(self.workspace)
        error = self.command(*args, '--verify', success=False)
        self.assertIn('AGENTS.md', error)
        self.assertIn('CLAUDE.md', error)
        self.assertEqual(snapshot(self.workspace), before)

    def test_verify_accepts_crlf_and_rejects_a_different_profile(self):
        args = (KIT / 'install.py', '.')
        self.command(*args, '--apply')
        entry = self.workspace / 'AGENTS.md'
        entry.write_bytes(entry.read_bytes().replace(b'\r\n', b'\n').replace(b'\n', b'\r\n'))
        before = snapshot(self.workspace)
        self.command(*args, '--verify')
        error = self.command(*args, '--profile', 'npm', '--verify', success=False)
        self.assertIn('project.json', error)
        self.assertEqual(snapshot(self.workspace), before)
