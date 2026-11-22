#!/usr/bin/env python3
"""Test GUI logging after a relaunch parent closes its captured output."""

import json
import os
from pathlib import Path
import pty
import stat
import subprocess
import tempfile
import time
import unittest

LAUNCHER = Path(__file__).resolve().parents[1] / 'launch.py'

FIXTURE = '''#!/usr/bin/env python3
import json, os, sys, time
from pathlib import Path
if any(arg in ['--help', '--version', '-h', '-v', '--appimage-help'] for arg in sys.argv[1:]):
    print('Vesktop fixture version')
    raise SystemExit(0)
time.sleep(0.2)
result = {'fds': {str(fd): os.readlink(f'/proc/self/fd/{fd}') for fd in [0, 1, 2]}, 'errors': []}
for fd in [1, 2]:
    try:
        os.write(fd, f'delayed updater log on fd {fd}\\n'.encode())
    except OSError as error:
        result['errors'].append({'fd': fd, 'errno': error.errno})
Path(os.environ['STDIO_CHECK_RESULT']).write_text(json.dumps(result))
'''


class GuiStdioTests(unittest.TestCase):
    def setUp(self):
        cache = Path.home() / '.cache'
        cache.mkdir(exist_ok=True)
        self.directory = tempfile.TemporaryDirectory(prefix='vesktop-stdio-check-', dir=cache)
        self.root = Path(self.directory.name)
        self.fixture = self.root / 'vesktop.appimage'
        self.fixture.write_text(FIXTURE)
        self.fixture.chmod(0o755)
        self.result = self.root / 'result.json'
        self.state = self.root / 'state'
        self.log = self.state / 'vesktop-wayland-clipboard/vesktop.log'
        self.env = dict(os.environ, VESKTOP_APPIMAGE=str(self.fixture),
                        XDG_STATE_HOME=str(self.state), STDIO_CHECK_RESULT=str(self.result))
        self.env.pop('WAYLAND_DISPLAY', None)

    def tearDown(self):
        self.directory.cleanup()

    def wait_for_result(self):
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            if self.result.exists():
                try:
                    return json.loads(self.result.read_text())
                except json.JSONDecodeError:
                    pass
            time.sleep(0.02)
        self.fail('GUI child did not finish')

    def assert_logs_survive(self, result):
        self.assertEqual(result['errors'], [])
        self.assertEqual(result['fds']['0'], '/dev/null')
        self.assertEqual(result['fds']['1'], str(self.log))
        self.assertEqual(result['fds']['2'], str(self.log))
        text = self.log.read_text()
        self.assertIn('delayed updater log on fd 1', text)
        self.assertIn('delayed updater log on fd 2', text)
        self.assertEqual(stat.S_IMODE(self.log.stat().st_mode), 0o600)

    def test_execfile_relaunch_parent_exits_before_updater_logs(self):
        script = """
            require('node:child_process').execFile(process.argv[1], [], {env:process.env});
            setTimeout(() => process.exit(0), 40);
        """
        subprocess.run(['node', '-e', script, str(LAUNCHER)], env=self.env,
                       stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, check=True, timeout=5)
        self.assert_logs_survive(self.wait_for_result())

    def test_regular_file_redirects_are_preserved(self):
        output = self.root / 'explicit.log'
        with output.open('wb') as stream:
            subprocess.run([str(LAUNCHER)], env=self.env, stdin=subprocess.DEVNULL,
                           stdout=stream, stderr=stream, check=True, timeout=5)
        result = self.wait_for_result()
        self.assertEqual(result['errors'], [])
        self.assertEqual(result['fds']['1'], str(output))
        self.assertEqual(result['fds']['2'], str(output))
        self.assertFalse(self.log.exists())

    def test_terminal_output_is_preserved(self):
        master, slave = pty.openpty()
        try:
            subprocess.run([str(LAUNCHER)], env=self.env, stdin=subprocess.DEVNULL,
                           stdout=slave, stderr=slave, check=True, timeout=5)
            result = self.wait_for_result()
            self.assertEqual(result['errors'], [])
            self.assertEqual(result['fds']['1'], os.ttyname(slave))
            self.assertEqual(result['fds']['2'], os.ttyname(slave))
            self.assertFalse(self.log.exists())
        finally:
            os.close(master)
            os.close(slave)

    def test_closed_standard_output_descriptors_are_repaired(self):
        script = """
import importlib.util, json, os, sys
spec = importlib.util.spec_from_file_location('launcher', sys.argv[1])
launcher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(launcher)
fds = json.loads(sys.argv[2])
sys.argv = [sys.argv[1]]
for fd in fds: os.close(fd)
launcher.main()
"""
        for fds in [[1, 2], [0, 1, 2]]:
            with self.subTest(closed=fds):
                self.result.unlink(missing_ok=True)
                subprocess.run(['python3', '-c', script, str(LAUNCHER), json.dumps(fds)],
                               env=self.env, stdin=subprocess.DEVNULL, check=True, timeout=5)
                self.assert_logs_survive(self.wait_for_result())

    def test_cli_output_is_still_captured(self):
        for option in ['--version', '--help', '-v', '-h', '--appimage-help']:
            with self.subTest(option=option):
                result = subprocess.run([str(LAUNCHER), option], env=self.env,
                                        capture_output=True, text=True, check=True, timeout=5)
                self.assertEqual(result.stdout, 'Vesktop fixture version\n')
                self.assertEqual(result.stderr, '')
        self.assertFalse(self.log.exists())

    def test_previous_gui_log_is_rotated(self):
        self.log.parent.mkdir(parents=True)
        self.log.write_bytes(b'x' * (5 * 1024 * 1024))
        subprocess.run([str(LAUNCHER)], env=self.env, stdin=subprocess.DEVNULL,
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True, timeout=5)
        self.assert_logs_survive(self.wait_for_result())
        self.assertEqual(self.log.with_suffix('.log.1').stat().st_size, 5 * 1024 * 1024)


if __name__ == '__main__':
    unittest.main()
