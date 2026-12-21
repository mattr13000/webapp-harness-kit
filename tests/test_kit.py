"""Check the installer, shared commands and context selection in disposable projects."""

import contextlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from install import KIT, install


class HarnessTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.output = io.StringIO()
        self.log = contextlib.redirect_stdout(self.output)
        self.log.__enter__()
        self.addCleanup(self.log.__exit__, None, None, None)

    def cli(self, *args, ok=True):
        return self.run_script('run.py', *args, ok=ok)

    def run_script(self, script, *args, ok=True):
        result = subprocess.run([sys.executable, '.harness/' + script, *args], cwd=self.root,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode == 0, ok, result.stderr)
        return result.stdout

    def test_skill_routes_match_installed_clients(self):
        install(self.root, 'generic', True)
        contract = (self.root / '.harness/WORKFLOW.md').read_text(encoding='utf8')
        skills = sorted((self.root / '.agents/skills').glob('*/SKILL.md'))
        self.assertTrue(skills)
        for skill in skills:
            name = skill.parent.name
            with self.subTest(skill=name):
                self.assertIn(name, contract)
                self.assertIn('.harness/WORKFLOW.md', skill.read_text(encoding='utf8'))
                codex = self.run_script('context.py', name)
                claude = self.run_script('context.py', name, '--client', 'claude')
                self.assertEqual(codex.replace('.agents/', '.claude/'), claude)
                self.assertIn(skill.relative_to(self.root).as_posix(), codex.splitlines())
                self.assertEqual(codex.count('SKILL.md'), 1)

    def test_context_follows_module_paths_without_reading_unrelated_history(self):
        install(self.root, 'npm', True)
        for folder in ('src', 'src/api', 'src/ui'):
            directory = self.root / folder
            directory.mkdir()
            (directory / 'HARNESS.md').write_text('Module content')
        (self.root / 'src/api/orders.js').touch()
        self.cli('checkpoint', '--task', 'APP-5', '--done', 'API', '--next', 'test UI')
        paths = self.run_script('context.py', 'web-implement', '--area', 'backend',
                                'src/api/orders.js', 'src/api/new.js').splitlines()
        self.assertEqual(paths, [
            '.harness/WORKFLOW.md', '.harness/project.json', 'src/HARNESS.md',
            'src/api/HARNESS.md', '.harness/conventions/development.md',
            '.harness/conventions/verification.md', '.harness/conventions/backend.md',
            '.agents/skills/web-implement/SKILL.md',
        ])
        self.assertIn('production/session-state/active.md',
                      self.run_script('context.py', 'web-resume').splitlines())

    def test_context_includes_profile_guide_and_deduplicates_areas(self):
        install(self.root, 'dlp-deck', True)
        paths = self.run_script('context.py', 'web-design-system', '--area', 'frontend',
                                '--area', 'backend').splitlines()
        self.assertIn('.harness/pilot.md', paths)
        self.assertEqual(paths.count('.harness/conventions/frontend.md'), 1)
        self.assertIn('.harness/conventions/backend.md', paths)

    def test_context_rejects_missing_guides_and_paths_outside_project(self):
        install(self.root, 'generic', True)
        self.assertEqual(self.run_script('context.py', 'web-review', '..', ok=False), '')
        self.assertEqual(self.run_script('context.py', 'web-unknown', ok=False), '')
        (self.root / '.harness/conventions/development.md').unlink()
        self.assertEqual(self.run_script('context.py', 'web-review', ok=False), '')

    def test_preview_and_repeat(self):
        install(self.root, 'generic')
        self.assertFalse(list(self.root.iterdir()))
        install(self.root, 'generic', True)
        install(self.root, 'generic', True)
        self.assertIn('Applied 0 new files', self.output.getvalue())
        self.cli('check', ok=False)

    def test_onboarding_before_install_is_read_only(self):
        for mode in ('start', 'adopt'):
            if mode == 'adopt':
                (self.root / 'src').mkdir()
                (self.root / '.env').write_text('private')
                (self.root / 'setup.py').write_text("open('ran', 'w').close()")
            def snapshot():
                return {p: p.read_bytes() if p.is_file() else None for p in self.root.rglob('*')}
            before = snapshot()
            result = subprocess.run([sys.executable, KIT / 'onboard.py', mode, self.root],
                                    cwd=self.root, capture_output=True, text=True, check=True)
            self.assertEqual(snapshot(), before)
            skill = KIT / 'skills' / ('web-' + mode) / 'SKILL.md'
            self.assertIn(skill.read_text(encoding='utf8').strip(), result.stdout)
            if mode == 'adopt':
                self.assertIn('src', result.stdout)
                self.assertNotIn('.env', result.stdout)
                self.assertNotIn('private', result.stdout)

    def test_device_choice_survives_reinstall(self):
        install(self.root, 'generic', True)
        settings = self.root / '.harness/devices.json'
        self.cli('devices', 'other', ok=False)
        self.assertFalse(settings.exists())
        self.cli('devices', 'mobile-first')
        self.cli('devices', 'mobile-first')
        self.cli('devices', 'desktop-only', ok=False)
        install(self.root, 'generic', True)
        self.assertEqual(json.loads(settings.read_text()), {'target': 'mobile-first'})
        self.assertIn('.harness/devices.json', self.run_script('context.py', 'web-design-system'))

    def test_explore_is_local_and_preserves_existing_work(self):
        install(self.root, 'dlp-deck', True)
        self.cli('explore', 'empty', ok=False)
        self.assertFalse((self.root / '.harness/local').exists())
        (self.root / 'index.html').write_text('production')
        subprocess.run(['git', 'init', '-q'], cwd=self.root, check=True)
        def status():
            return subprocess.check_output(['git', 'status', '--porcelain', '-uall'], cwd=self.root)
        before = status()
        for name in ('../escape', 'a/b', 'CON', 'queue.'):
            self.cli('explore', name, ok=False)
        self.cli('explore', 'queue', '--existing', ok=False)
        folder = self.cli('explore', 'queue').strip()
        self.assertEqual(folder, '.harness/local/prototypes/queue')
        example = self.root / folder / 'index.html'
        example.write_text('sample')
        self.cli('explore', 'queue', ok=False)
        self.assertEqual(self.cli('explore', 'queue', '--existing').strip(), folder)
        self.assertEqual(example.read_text(), 'sample')
        self.assertEqual((self.root / 'index.html').read_text(), 'production')
        self.assertEqual(status(), before)
        self.assertFalse((self.root / 'production/session-state/active.md').exists())
        context = self.run_script('context.py', 'web-explore', '--area', 'frontend')
        self.assertNotIn('conventions', context)
        self.assertNotIn('pilot.md', context)

    def test_explore_rejects_redirected_local_folder(self):
        install(self.root, 'generic', True)
        protected = self.root / 'src'
        protected.mkdir()
        link = self.root / '.harness/local'
        try:
            link.symlink_to(protected, target_is_directory=True)
        except OSError:
            if sys.platform != 'win32':
                raise
            import _winapi
            _winapi.CreateJunction(str(protected), str(link))
        self.cli('explore', 'queue', ok=False)
        self.assertFalse(list(protected.iterdir()))

    def test_conflict_blocks_everything(self):
        path = self.root / 'CLAUDE.md'
        path.write_text('custom')
        with self.assertRaises(ValueError):
            install(self.root, 'npm', True)
        self.assertEqual(list(self.root.iterdir()), [path])
        self.assertEqual(path.read_text(), 'custom')

    def test_parity(self):
        install(self.root, 'dlp-deck', True)
        def skills(adapter):
            return {p.parent.name: p.read_bytes() for p in (self.root / adapter).glob('skills/*/SKILL.md')}
        self.assertIn('web-qa', skills('.agents'))
        self.assertEqual(skills('.agents'), skills('.claude'))
        self.assertEqual((self.root / 'AGENTS.md').read_bytes(), (self.root / 'CLAUDE.md').read_bytes())

    def test_handoff(self):
        install(self.root, 'generic', True)
        self.cli('checkpoint', '--task', 'APP-5', '--done', 'API', '--next', 'test UI')
        self.assertIn('test UI', self.cli('resume'))
        subprocess.run(['git', 'init', '-q'], cwd=self.root, check=True)
        self.assertNotIn('active.md', subprocess.check_output(
            ['git', 'status', '--porcelain', '-uall'], cwd=self.root, text=True))

    def test_checkpoint_records_git_position_and_flags_drift(self):
        install(self.root, 'generic', True)
        self.cli('checkpoint', '--task', 'APP-5', '--done', 'API', '--next', 'test UI')
        saved = (self.root / 'production/session-state/active.md').read_text(encoding='utf8')
        self.assertRegex(saved, r'(?m)^Saved: \d{4}-\d\d-\d\dT')
        self.assertIn('Branch: none (no Git)', saved)
        git = ['git', '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid']
        subprocess.run(['git', 'init', '-q', '-b', 'dev'], cwd=self.root, check=True)
        subprocess.run([*git, 'commit', '-q', '--allow-empty', '-m', 'one'], cwd=self.root, check=True)
        self.cli('checkpoint', '--task', 'APP-5', '--done', 'API', '--next', 'test UI')
        saved = (self.root / 'production/session-state/active.md').read_text(encoding='utf8')
        self.assertIn('Branch: dev', saved)
        self.assertRegex(saved, r'(?m)^Commit: [0-9a-f]{7,}$')
        self.assertNotIn('Warning', self.cli('resume'))
        subprocess.run([*git, 'commit', '-q', '--allow-empty', '-m', 'two'], cwd=self.root, check=True)
        subprocess.run(['git', 'switch', '-q', '-c', 'feature'], cwd=self.root, check=True)
        output = self.cli('resume')
        self.assertIn('Warning: Branch changed: checkpoint dev, now feature.', output)
        self.assertIn('Warning: Commit changed', output)

    def test_missing_project_settings_fail_without_traceback(self):
        install(self.root, 'generic', True)
        (self.root / '.harness/project.json').unlink()
        for action in ('resume', 'check'):
            result = subprocess.run([sys.executable, '.harness/run.py', action], cwd=self.root,
                                    capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('Missing .harness/project.json', result.stderr)
            self.assertNotIn('Traceback', result.stderr)
        self.cli('checkpoint', '--task', 'APP-5', '--done', 'API', '--next', 'test UI')

    def test_check_exit_status(self):
        install(self.root, 'generic', True)
        config = self.root / '.harness/project.json'
        config.write_text(json.dumps({'checks': {'pass': ['{python}', '-c', 'print(42)'],
                                                  'fail': ['{python}', '-c', 'exit(1)']}}))
        self.assertIn('42', self.cli('check', 'pass'))
        self.cli('check', 'fail', ok=False)
        self.cli('check', 'unknown', ok=False)

    def test_staged_devlog(self):
        install(self.root, 'generic', True)
        subprocess.run(['git', 'init', '-q'], cwd=self.root, check=True)
        msg = self.root / 'message'
        msg.write_text('fix(queue): resume\n\nTask: APP-2\n')
        log = self.root / 'production/devlog.md'
        log.write_text('## APP-2 (Resume)\n- What: resume\n- Why: interrupted\n- Next: none\n')
        self.cli('commit-check', msg, ok=False)
        subprocess.run(['git', 'add', 'production/devlog.md'], cwd=self.root, check=True)
        self.cli('commit-check', msg)
        msg.write_text('feat: new\n\nTask: APP-22\n')
        self.cli('commit-check', msg, ok=False)
        msg.write_text('fix: no ticket')
        self.cli('commit-check', msg, ok=False)
        msg.write_text('docs: readme')
        self.cli('commit-check', msg)

    def test_staged_devlog_requires_ticket_in_heading(self):
        install(self.root, 'generic', True)
        subprocess.run(['git', 'init', '-q'], cwd=self.root, check=True)
        msg = self.root / 'message'
        msg.write_text('fix(queue): resume\n\nTask: APP-2\n')
        log = self.root / 'production/devlog.md'
        log.write_text('## APP-1 (Queue)\n- What: queue\n- Why: unblocks APP-2\n- Next: none\n')
        subprocess.run(['git', 'add', 'production/devlog.md'], cwd=self.root, check=True)
        self.cli('commit-check', msg, ok=False)
        msg.write_text('fix(queue): resume\n\nTask: APP-1\n')
        self.cli('commit-check', msg)
