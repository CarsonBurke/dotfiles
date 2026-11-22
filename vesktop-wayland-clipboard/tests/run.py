#!/usr/bin/env python3
"""Exercise the adapter and real keyboard/menu input in an isolated Niri session."""

import json
import os
from pathlib import Path
import subprocess
import time

root = Path(__file__).resolve().parents[1]
state = Path.home() / '.cache/vesktop-clipboard-check/integration'
session = f'vesktop-clipboard-check-{os.getpid()}'
binary = subprocess.check_output(['python3', str(root / 'tests/prepare.py')], text=True).strip()


def harness(*args):
    subprocess.run(['niri-harness', '--session', session, *args], check=True)


def wait_for(expected):
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        actual = (state / 'phase').read_text() if (state / 'phase').exists() else ''
        if actual == expected:
            return
        if actual == 'failed':
            raise RuntimeError((state / 'failure').read_text())
        time.sleep(0.1)
    raise RuntimeError(f'Timed out waiting for {expected}')


try:
    subprocess.run([
        'niri-harness', 'start', '--name', session,
        '--env', f'CLIPBOARD_CHECK_ROOT={state}',
        '--env', f'VESKTOP_WAYLAND_CLIPBOARD_HELPER={root / "native/target/release/vesktop-wayland-clipboard-owner"}',
        '--timeout', '30', binary, '--ozone-platform=wayland',
    ], check=True)
    wait_for('copy')
    harness('key', 'ctrl+c')
    wait_for('paste')
    harness('key', 'ctrl+v')
    wait_for('menu')
    harness('--no-heal', 'key', 'Down', 'Return')
    wait_for('done')
    result = json.loads((state / 'result.json').read_text())
    print(f'Passed {len(result["checks"])} integration checks on Electron {result["versions"]["electron"]}')
finally:
    subprocess.run(['niri-harness', 'stop', session], check=False)
