'use strict';

// Electron on Wayland drops a clipboard write that has no usable input serial,
// yet still marks itself the selection owner. It then serves its own copy and
// ignores copies from other apps until restart:
// https://github.com/electron/electron/issues/54645
//
// Publishing programmatic writes through wl-copy keeps Chromium from claiming
// the selection, so its reads stay current. Keyboard and menu copy/paste remain
// native. Obsidian's navigator.clipboard text methods call Electron's clipboard,
// so patching both layers covers core, plugins and popout windows.

const { Notice, Platform, Plugin } = require('obsidian');

const TEXT = 'text/plain;charset=utf-8';

// wl-copy offers one type per selection and gives any other text/* type
// plain-text aliases, and Chromium stores "web " custom formats under its own
// names. Those writes keep the native path rather than losing formats or
// pasting markup as text.
const faithful = mime => {
    const type = mime.toLowerCase();
    return type.includes('/') && !type.startsWith('web ')
        && (!type.startsWith('text/') || /^text\/plain(;|$)/.test(type));
};

module.exports = class WaylandClipboardPlugin extends Plugin {
    onload() {
        if (!Platform.isLinux || !process.env.WAYLAND_DISPLAY) return;

        const { spawnSync } = require('child_process');
        // wl-copy buffers its input under TMPDIR. Keep copies in memory, as Chromium does.
        const env = { ...process.env, TMPDIR: process.env.XDG_RUNTIME_DIR ?? '/tmp' };
        const probe = spawnSync('wl-copy', ['--version'], { env, stdio: 'ignore' });
        if (probe.error || probe.status !== 0) {
            new Notice('Wayland Clipboard: wl-copy was not found, so clipboard writes are unchanged.');
            return;
        }

        // wl-copy returns once the compositor holds the selection, leaving a forked
        // owner to serve it. Waiting keeps Electron's synchronous API synchronous.
        // Output stays unpiped because the forked owner would hold a pipe open.
        // Returns false only when the native path is safe to try instead.
        const wlCopy = (args, input) => {
            const result = spawnSync('wl-copy', args, { env, input, stdio: ['pipe', 'ignore', 'ignore'], timeout: 5000 });
            if (result.status === 0) return true;
            console.warn('Wayland Clipboard: wl-copy failed', result.error ?? result.status);
            // A timed-out wl-copy may already own the selection, and a native write
            // without a serial would leave Obsidian stuck.
            return result.error?.code === 'ETIMEDOUT';
        };
        const target = type => type === 'selection' ? ['--primary'] : [];
        const publish = (mime, data, type) => faithful(mime)
            && wlCopy(['--type', mime.toLowerCase() === 'text/plain' ? TEXT : mime, ...target(type)], data);

        const patch = (object, name, replace) => {
            const own = Object.prototype.hasOwnProperty.call(object, name);
            const original = object[name];
            object[name] = replace(original);
            this.register(() => {
                if (own) object[name] = original;
                else delete object[name];
            });
        };

        // Obsidian uses the renderer module before Electron 40 and the remote one after.
        // Arguments native Electron would reject keep the native path and its errors.
        const electron = require('electron');
        const writers = {
            text: (text, type) => typeof text === 'string' && publish(TEXT, text, type),
            // Only PNG and JPEG decode into a NativeImage; native has nothing to write either.
            image: (image, type) => typeof image?.toPNG === 'function'
                && (image.isEmpty() || publish('image/png', image.toPNG(), type)),
        };
        for (const clipboard of new Set([electron.clipboard, electron.remote?.clipboard].filter(Boolean))) {
            const fallback = (original, write) => function (...args) {
                if (!write(...args)) original.apply(this, args);
            };
            patch(clipboard, 'writeText', original => fallback(original, writers.text));
            patch(clipboard, 'writeImage', original => fallback(original, writers.image));
            patch(clipboard, 'writeBuffer', original => fallback(original, (format, buffer, type) =>
                typeof format === 'string' && Buffer.isBuffer(buffer) && publish(format, buffer, type)));
            patch(clipboard, 'write', original => fallback(original, (data, type) => {
                const formats = Object.keys(data ?? {}).filter(key => data[key] !== undefined);
                return formats.length === 1 && Object.hasOwn(writers, formats[0])
                    && writers[formats[0]](data[formats[0]], type);
            }));
            patch(clipboard, 'clear', original => fallback(original, type => wlCopy(['--clear', ...target(type)])));
        }

        // Each window has its own Clipboard prototype. Obsidian's own text wrappers
        // shadow writeText on its instances; this covers code reaching the prototype.
        const patched = new WeakSet();
        const patchWindow = win => {
            const prototype = win.Clipboard?.prototype;
            if (!prototype || patched.has(prototype)) return;
            patched.add(prototype);
            patch(prototype, 'writeText', original => async function (...args) {
                if (!args.length || !publish(TEXT, String(args[0]))) return original.apply(this, args);
            });
            patch(prototype, 'write', original => async function (items) {
                if (Array.isArray(items) && items.length === 1 && items[0].types?.length === 1) {
                    const [mime] = items[0].types;
                    const blob = await items[0].getType(mime);
                    if (publish(mime, Buffer.from(await blob.arrayBuffer()))) return;
                }
                return original.call(this, items);
            });
        };
        patchWindow(window);
        this.app.workspace.iterateAllLeaves(leaf => patchWindow(leaf.getContainer().win));
        this.registerEvent(this.app.workspace.on('window-open', (_, win) => patchWindow(win)));
    }
};
