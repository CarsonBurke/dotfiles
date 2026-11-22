#!/usr/bin/env python3
"""Run Vesktop with its programmatic clipboard writes using native Wayland."""

import fcntl
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import struct
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent


def durable_descriptor(fd):
    try:
        mode = os.fstat(fd).st_mode
    except OSError:
        return False
    return stat.S_ISREG(mode) or stat.S_ISCHR(mode)


def configure_gui_stdio():
    outputs = [fd for fd in (1, 2) if not durable_descriptor(fd)]
    # Keep auxiliary opens away from fd 0/1/2, including when a caller closed them.
    for fd in (0, 1, 2):
        try:
            os.fstat(fd)
        except OSError:
            replacement = os.open(os.devnull, os.O_RDONLY if fd == 0 else os.O_WRONLY)
            os.dup2(replacement, fd, inheritable=True)
            os.set_inheritable(fd, True)
            if replacement != fd:
                os.close(replacement)
    if not durable_descriptor(0):
        replacement = os.open(os.devnull, os.O_RDONLY)
        try:
            os.dup2(replacement, 0, inheritable=True)
        finally:
            os.close(replacement)
    if not outputs:
        return

    state = Path(os.environ.get('XDG_STATE_HOME', Path.home() / '.local/state')) / 'vesktop-wayland-clipboard'
    state.mkdir(mode=0o700, parents=True, exist_ok=True)
    log = state / 'vesktop.log'
    with (state / 'log.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if log.exists() and log.stat().st_size >= 5 * 1024 * 1024:
            log.replace(log.with_suffix('.log.1'))
        descriptor = os.open(log, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
        try:
            os.fchmod(descriptor, 0o600)
            for fd in outputs:
                os.dup2(descriptor, fd, inheritable=True)
        finally:
            os.close(descriptor)


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def read_asar(path):
    with path.open('rb') as stream:
        _, header_size, _, json_size = struct.unpack('<IIII', stream.read(16))
        tree = json.loads(stream.read(json_size))
        stream.seek(8 + header_size)
        data = stream.read()
    return tree, data


def patch_asar(path):
    tree, data = read_asar(path)
    updated = {}

    def get_entry(name, create=False):
        node = tree
        parts = name.split('/')
        for part in parts[:-1]:
            if create:
                node = node.setdefault('files', {}).setdefault(part, {'files': {}})
            else:
                node = node['files'][part]
        return node.setdefault('files', {}), parts[-1]

    def read(name):
        parent, leaf = get_entry(name)
        entry = parent[leaf]
        start = int(entry['offset'])
        return data[start:start + entry['size']]

    def replace(name, content):
        parent, leaf = get_entry(name, True)
        parent[leaf] = {'size': len(content), 'offset': '0'}
        updated[name] = content

    package = json.loads(read('package.json'))
    main = package['main'].removeprefix('./')
    if main != 'dist/js/main.js':
        raise RuntimeError(f'Unsupported Vesktop entry point: {main}')
    preload = 'dist/js/preload.js'
    read(preload)  # Validate the expected sandboxed preload before changing anything.
    replace('dist/js/native-wayland-clipboard.cjs', (ROOT / 'clipboard.cjs').read_bytes())
    bootstrap = (
        "require('./native-wayland-clipboard.cjs').installMain();\n"
        "require('./main.js');\n"
    )
    replace('dist/js/native-wayland-main.cjs', bootstrap.encode())
    replace(preload, (ROOT / 'preload.cjs').read_bytes() + b'\n' + read(preload))
    package['main'] = 'dist/js/native-wayland-main.cjs'
    replace('package.json', json.dumps(package, separators=(',', ':')).encode())

    bodies = []
    offset = 0

    def collect(node, prefix=''):
        nonlocal offset
        for name, entry in node.get('files', {}).items():
            full = f'{prefix}/{name}'.lstrip('/')
            if 'files' in entry:
                collect(entry, full)
            elif 'offset' in entry:
                start = int(entry['offset'])
                body = updated.get(full, data[start:start + entry['size']])
                entry['offset'] = str(offset)
                entry['size'] = len(body)
                if 'integrity' in entry:
                    block_size = entry['integrity'].get('blockSize', 4 * 1024 * 1024)
                    entry['integrity'] = {
                        'algorithm': 'SHA256',
                        'hash': hashlib.sha256(body).hexdigest(),
                        'blockSize': block_size,
                        'blocks': [hashlib.sha256(body[i:i + block_size]).hexdigest()
                                   for i in range(0, len(body), block_size)],
                    }
                bodies.append(body)
                offset += len(body)

    collect(tree)
    header = json.dumps(tree, separators=(',', ':')).encode()
    payload = struct.pack('<I', len(header)) + header
    payload += b'\0' * (-len(payload) % 4)
    header_pickle = struct.pack('<I', len(payload)) + payload
    temporary = path.with_suffix('.patched')
    temporary.write_bytes(struct.pack('<II', 4, len(header_pickle)) + header_pickle + b''.join(bodies))
    temporary.replace(path)  # The original extraction is shared through hard links.


def trim_cache(cache, current):
    active = {current}
    for process in Path('/proc').glob('[0-9]*/exe'):
        try:
            executable = Path(os.readlink(process))
            relative = executable.relative_to(cache)
            if len(relative.parts) >= 3:
                active.add(cache / relative.parts[0] / relative.parts[1])
        except (OSError, ValueError):
            continue
    images = sorted((p for p in cache.iterdir() if p.is_dir() and len(p.name) == 64),
                    key=lambda p: p.stat().st_mtime, reverse=True)
    for index, image in enumerate(images):
        if index >= 2 and not any(image in runtime.parents for runtime in active):
            shutil.rmtree(image)
            continue
        patches = sorted((p for p in image.iterdir() if p.is_dir() and len(p.name) == 64),
                         key=lambda p: p.stat().st_mtime, reverse=True)
        for obsolete in patches[2:]:
            if obsolete not in active:
                shutil.rmtree(obsolete)


def prepare(app_image, helper):
    cache = Path(os.environ.get('XDG_CACHE_HOME', Path.home() / '.cache')) / 'vesktop-wayland-clipboard'
    cache.mkdir(mode=0o700, parents=True, exist_ok=True)
    image_hash = digest(app_image)
    patch_hash = hashlib.sha256()
    for path in [ROOT / 'clipboard.cjs', ROOT / 'preload.cjs', Path(__file__).resolve(), helper]:
        patch_hash.update(bytes.fromhex(digest(path)))
    version = cache / image_hash
    original = version / 'original'
    runtime = version / patch_hash.hexdigest()

    with (cache / 'prepare.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        version.mkdir(exist_ok=True)
        if not original.is_dir():
            with tempfile.TemporaryDirectory(prefix='extract-', dir=version) as temporary:
                subprocess.run([str(app_image), '--appimage-extract'], cwd=temporary,
                               check=True, stdout=subprocess.DEVNULL)
                (Path(temporary) / 'squashfs-root').rename(original)
        if not runtime.is_dir():
            with tempfile.TemporaryDirectory(prefix='patch-', dir=version) as temporary:
                staging = Path(temporary) / 'app'
                shutil.copytree(original, staging, copy_function=os.link, symlinks=True)
                patch_asar(staging / 'resources/app.asar')
                staging.rename(runtime)
        runtime.touch()
        version.touch()
        trim_cache(cache, runtime)
    return runtime


def main():
    app_image = Path(os.environ.get('VESKTOP_APPIMAGE', Path.home() / 'AppImages/vesktop.appimage')).resolve()
    if any(arg.startswith('--appimage-') for arg in sys.argv[1:]):
        os.execv(app_image, [str(app_image), *sys.argv[1:]])
    cli_output = any(arg in ('--help', '--version', '-h', '-v') for arg in sys.argv[1:])
    if not cli_output and sys.argv[1:] != ['--prepare-clipboard-fix']:
        configure_gui_stdio()
    if not os.environ.get('WAYLAND_DISPLAY'):
        os.execv(app_image, [str(app_image), *sys.argv[1:]])
    helper = ROOT / 'native/target/release/vesktop-wayland-clipboard-owner'
    if not helper.is_file():
        raise RuntimeError('Build the native clipboard helper with cargo build --release --locked --manifest-path '
                           + str(ROOT / 'native/Cargo.toml'))
    runtime = prepare(app_image, helper)
    if sys.argv[1:] == ['--prepare-clipboard-fix']:
        print(runtime)
        return
    env = dict(os.environ, APPIMAGE=str(app_image), APPDIR=str(runtime),
               VESKTOP_WAYLAND_CLIPBOARD_HELPER=str(helper),
               VESKTOP_WAYLAND_LAUNCHER=str(ROOT / 'launch.py'))
    os.execve(runtime / 'AppRun', [str(runtime / 'AppRun'), *sys.argv[1:]], env)


if __name__ == '__main__':
    try:
        main()
    except (OSError, RuntimeError, subprocess.CalledProcessError, KeyError, ValueError) as error:
        print(f'Vesktop Wayland clipboard: {error}', file=sys.stderr)
        sys.exit(1)
