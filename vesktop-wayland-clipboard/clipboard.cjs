'use strict';

const { spawn } = require('node:child_process');
const { promisify } = require('node:util');

const CHANNEL = 'local:vesktop-wayland-clipboard:write';
const MAX_BYTES = 256 * 1024 * 1024;
const MIME = /^[a-zA-Z0-9!#$&^_.+-]+\/[a-zA-Z0-9!#$&^_.+-]+(?:;[^\r\n\0]+)?$/;

function encodeEntries(entries) {
    if (!Array.isArray(entries) || entries.length > 30) throw new TypeError('Invalid clipboard item count');
    const result = new Map();
    let size = 0;
    for (const entry of entries) {
        if (typeof entry.type !== 'string' || entry.type.length > 256 || !MIME.test(entry.type)) {
            throw new TypeError('Invalid clipboard MIME type');
        }
        if (!(entry.data instanceof Uint8Array)) throw new TypeError('Invalid clipboard bytes');
        if (result.has(entry.type)) throw new TypeError('Duplicate clipboard MIME type');
        size += entry.data.byteLength;
        if (size > MAX_BYTES) throw new RangeError('Clipboard data exceeds 256 MiB');
        result.set(entry.type, Buffer.from(entry.data));
    }
    if (result.has('text/plain') && !result.has('text/plain;charset=utf-8')) {
        result.set('text/plain;charset=utf-8', result.get('text/plain'));
    }
    return [...result].map(([type, data]) => ({ type, data: data.toString('base64') }));
}

function createWriter(helper, env) {
    if (!helper) throw new Error('The native Wayland clipboard helper is not configured');
    let queue = Promise.resolve();
    return function write(entries) {
        const publish = async () => {
            const payload = encodeEntries(typeof entries === 'function' ? await entries() : entries);
            return new Promise((resolve, reject) => {
                const child = spawn(helper, payload.length ? [] : ['--clear'], {
                    env,
                    detached: true,
                    stdio: ['pipe', 'pipe', 'pipe'],
                });
                let output = '';
                let error = '';
                let settled = false;
                const finish = failure => {
                    if (settled) return;
                    settled = true;
                    clearTimeout(timer);
                    if (failure) {
                        child.kill();
                        reject(failure);
                    } else {
                        // The owner keeps serving the selection until another app replaces it.
                        child.stdout.destroy();
                        child.stderr.destroy();
                        child.unref();
                        resolve();
                    }
                };
                const timer = setTimeout(() => finish(new Error('Native clipboard publication timed out')), 5000);
                child.on('error', finish);
                child.stdin.on('error', finish);
                child.stderr.on('data', data => { if (error.length < 2000) error += data; });
                child.stdout.on('data', data => {
                    output += data;
                    if (output.startsWith('ready\n')) finish();
                    else if (output.length > 100) finish(new Error('Invalid native clipboard acknowledgement'));
                });
                child.on('close', code => {
                    if (!settled) finish(new Error(`Native clipboard failed (${code}): ${error.trim()}`));
                });
                child.stdin.end(payload.length ? JSON.stringify(payload) : undefined);
            });
        };
        const operation = queue.then(publish);
        queue = operation.catch(() => {});
        return operation;
    };
}

async function itemEntries(items) {
    if (!Array.isArray(items) || items.length > 1) throw new TypeError('Wayland supports one clipboard item');
    const entries = [];
    for (const item of items) {
        for (const type of item.types) {
            const blob = await item.getType(type);
            entries.push({ type, data: new Uint8Array(await blob.arrayBuffer()) });
        }
    }
    return entries;
}

function trustedFrame(event) {
    if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame || !event.sender.isFocused()) return false;
    const url = new URL(event.senderFrame.url);
    return ['https://discord.com', 'https://canary.discord.com', 'https://ptb.discord.com'].includes(url.origin);
}

async function rendererEntries(event, entries) {
    encodeEntries(entries);
    if (!entries.length) throw new TypeError('No clipboard formats were supplied');
    const allowedTypes = new Set(['text/plain', 'text/html', 'image/png']);
    const sanitized = [];
    for (const entry of entries) {
        if (!allowedTypes.has(entry.type)) throw new TypeError('Unsupported browser clipboard MIME type');
        let data = Buffer.from(entry.data);
        if (entry.type === 'text/html') {
            const html = data.toString('utf8');
            const code = `(() => {
                if (typeof Document.parseHTML !== 'function') throw new Error('Safe HTML parsing is unavailable');
                return Document.parseHTML(${JSON.stringify(html)}).body.innerHTML;
            })()`;
            const result = await event.sender.executeJavaScriptInIsolatedWorld(986,
                [{ code }]);
            data = Buffer.from(result);
        } else if (entry.type === 'image/png') {
            const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
            if (data.length < 24 || !data.subarray(0, 8).equals(signature)
                || data.readUInt32BE(16) * data.readUInt32BE(20) > 64 * 1024 * 1024) {
                throw new TypeError('Invalid or oversized clipboard PNG');
            }
            const image = require('electron').nativeImage.createFromBuffer(data);
            if (image.isEmpty()) throw new TypeError('Invalid clipboard PNG');
            data = image.toPNG();
        }
        sanitized.push({ type: entry.type, data });
    }
    return sanitized;
}

function redirectRelaunches(appImage, launcher) {
    if (!appImage || !launcher) return;
    const childProcess = require('node:child_process');
    for (const name of ['spawn', 'execFile']) {
        const original = childProcess[name];
        const redirect = file => file === appImage ? launcher : file;
        const replacement = function (file, ...args) {
            return original.call(this, redirect(file), ...args);
        };
        if (original[promisify.custom]) {
            replacement[promisify.custom] = function (file, ...args) {
                return original[promisify.custom].call(this, redirect(file), ...args);
            };
        }
        childProcess[name] = replacement;
    }
    const { app } = require('electron');
    const relaunch = app.relaunch.bind(app);
    app.relaunch = options => relaunch({ ...options, execPath: launcher });
}

function installMain(options = {}) {
    if (process.platform !== 'linux' || !process.env.WAYLAND_DISPLAY) return;
    const { clipboard, ipcMain } = require('electron');
    const write = createWriter(options.helper || process.env.VESKTOP_WAYLAND_CLIPBOARD_HELPER, { ...process.env });
    const allowed = options.trustedFrame || trustedFrame;

    clipboard.writeText = text => write([{ type: 'text/plain', data: Buffer.from(String(text)) }]);
    clipboard.write = items => write(() => itemEntries(items));
    clipboard.clear = () => write([]);
    ipcMain.handle(CHANNEL, (event, entries) => {
        if (!allowed(event)) throw new Error('Clipboard writes require a focused Discord window');
        return write(async () => {
            if (!allowed(event)) throw new Error('Clipboard window lost focus');
            const sanitized = await rendererEntries(event, entries);
            if (!allowed(event)) throw new Error('Clipboard window lost focus');
            return sanitized;
        });
    });
    redirectRelaunches(process.env.APPIMAGE, process.env.VESKTOP_WAYLAND_LAUNCHER);
}

module.exports = { installMain, encodeEntries, createWriter, itemEntries, redirectRelaunches, CHANNEL, trustedFrame };
