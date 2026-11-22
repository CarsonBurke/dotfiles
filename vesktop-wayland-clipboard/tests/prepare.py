#!/usr/bin/env python3
"""Prepare an isolated integration app using Vesktop's actual Electron binary."""

import importlib.util
import json
import os
from pathlib import Path
import shutil
import struct

root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('vesktop_launcher', root / 'launch.py')
launcher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(launcher)
helper = root / 'native/target/release/vesktop-wayland-clipboard-owner'
runtime = launcher.prepare(Path.home() / 'AppImages/vesktop.appimage', helper)
target = Path.home() / '.cache/vesktop-clipboard-check/integration'
target.mkdir(parents=True, exist_ok=True)
app = target / 'app'
if app.exists():
    shutil.rmtree(app)
shutil.copytree(runtime, app, copy_function=os.link, symlinks=True)
files = {
    'package.json': json.dumps({'name': 'vesktop-clipboard-check', 'version': '1.0.0', 'main': 'integration.cjs'}).encode(),
    'integration.cjs': (root / 'tests/integration.cjs').read_bytes(),
    'clipboard.cjs': (root / 'clipboard.cjs').read_bytes(),
    'preload.cjs': (root / 'preload.cjs').read_bytes(),
}
entries = {}
offset = 0
for name, content in files.items():
    entries[name] = {'size': len(content), 'offset': str(offset)}
    offset += len(content)
header = json.dumps({'files': entries}, separators=(',', ':')).encode()
payload = struct.pack('<I', len(header)) + header
payload += b'\0' * (-len(payload) % 4)
header_pickle = struct.pack('<I', len(payload)) + payload
archive = app / 'resources/app.asar'
temporary = archive.with_suffix('.test')
temporary.write_bytes(struct.pack('<II', 4, len(header_pickle)) + header_pickle + b''.join(files.values()))
temporary.replace(archive)
for name in ['phase', 'result.json', 'failure']:
    (target / name).unlink(missing_ok=True)
print(app / 'vesktop.bin')
