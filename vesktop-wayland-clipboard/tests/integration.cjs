'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { app, BrowserWindow, clipboard, ClipboardItem, Menu, nativeImage, session } = require('electron');
const adapter = require('./clipboard.cjs');

const root = process.env.CLIPBOARD_CHECK_ROOT;
app.setPath('userData', path.join(root, 'profile'));
adapter.installMain({ trustedFrame: event => event.senderFrame === event.sender.mainFrame && event.sender.isFocused() });
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const checks = [];
const png = nativeImage.createFromBitmap(Buffer.from([0, 0, 255, 255]), {width:1, height:1}).toPNG();

function command(file, args, input) {
    return new Promise((resolve, reject) => {
        const child = spawn(file, args, { stdio: ['pipe', input === undefined ? 'pipe' : 'ignore', input === undefined ? 'pipe' : 'ignore'] });
        const data = [];
        let error = '';
        child.stdout?.on('data', chunk => data.push(chunk));
        child.stderr?.on('data', chunk => { error += chunk; });
        child.on('error', reject);
        child.on('close', code => code === 0 ? resolve(Buffer.concat(data)) : reject(new Error(`${file}: ${code}: ${error}`)));
        child.stdin.on('error', reject);
        child.stdin.end(input);
    });
}
const external = text => command('wl-copy', ['--type', 'text/plain;charset=utf-8'], text);
const systemText = async () => (await command('wl-paste', ['--no-newline'])).toString();
const phase = name => fs.writeFileSync(path.join(root, 'phase'), name);
function checked(name) { checks.push(name); console.log('PASS', name); }

async function snapshots(label, expected) {
    assert.equal(await systemText(), expected, `${label}: system clipboard`);
    assert.equal(await clipboard.readText(), expected, `${label}: Electron clipboard`);
    checked(label);
}

app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(true));
    session.defaultSession.setPermissionCheckHandler(() => true);
    const server = http.createServer((_request, response) => {
        response.end('<title>Native Vesktop clipboard integration</title><h1>Clipboard check</h1><textarea id="input" autofocus></textarea>');
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const win = new BrowserWindow({
        width: 1000, height: 700,
        webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true },
    });
    win.webContents.on('console-message', (_event, _level, message) => console.log('RENDERER', message));
    win.webContents.on('preload-error', (_event, _path, error) => { throw error; });
    await win.loadURL(`http://127.0.0.1:${server.address().port}/`);
    await pause(1000);

    await external('A: external before');
    await pause(150);
    await snapshots('external before first native input', 'A: external before');
    await clipboard.writeText('B: programmatic main copy');
    await snapshots('main copy without input serial', 'B: programmatic main copy');
    await external('C: external after');
    await pause(150);
    await snapshots('external copy after main copy', 'C: external after');

    assert.equal(await win.webContents.executeJavaScript('document.hasFocus()'), true);
    await win.webContents.executeJavaScript("navigator.clipboard.writeText('D: renderer copy')", true);
    await snapshots('renderer programmatic text copy', 'D: renderer copy');
    await external('E: external after renderer');
    await pause(150);
    assert.equal(await win.webContents.executeJavaScript('navigator.clipboard.readText()', true), 'E: external after renderer');
    await snapshots('renderer reads later external content', 'E: external after renderer');

    const html = '<img src="https://example.test/image.png">';
    await clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }), 'text/html': html })]);
    assert.deepEqual(await command('wl-paste', ['--no-newline', '--type', 'image/png']), png);
    assert.equal((await command('wl-paste', ['--no-newline', '--type', 'text/html'])).toString(), html);
    const types = (await command('wl-paste', ['--list-types'])).toString();
    assert(!types.includes('text/plain'), 'Image+HTML must not be falsely advertised as plain text');
    checked('main image and HTML preserved together');
    await external('F: after image');
    await pause(150);
    await snapshots('external copy after image', 'F: after image');

    await win.webContents.executeJavaScript(`navigator.clipboard.write([new ClipboardItem({
        'text/plain': new Blob(['renderer Unicode ✓'], {type:'text/plain'}),
        'text/html': new Blob(['<b>renderer Unicode ✓</b>'], {type:'text/html'})
    })])`, true);
    await snapshots('renderer multi-format text copy', 'renderer Unicode ✓');
    assert.equal((await command('wl-paste', ['--no-newline', '--type', 'text/html'])).toString(), '<b>renderer Unicode ✓</b>');
    checked('renderer HTML preserved');
    await win.webContents.executeJavaScript('navigator.clipboard.write([])', true);
    await snapshots('empty browser write preserves clipboard', 'renderer Unicode ✓');
    const rejected = await win.webContents.executeJavaScript(`window.__vesktopWaylandClipboard.write([
        {type:'text/uri-list', data:new TextEncoder().encode('file:///etc/passwd')}
    ]).then(() => false, () => true)`, true);
    assert.equal(rejected, true);
    await snapshots('renderer cannot offer arbitrary local files', 'renderer Unicode ✓');
    await win.webContents.executeJavaScript(`navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob(['<script>alert(1)</script><b onclick="alert(1)">safe HTML</b>'], {type:'text/html'})
    })])`, true);
    const safeHtml = (await command('wl-paste', ['--no-newline', '--type', 'text/html'])).toString();
    assert(!safeHtml.includes('script') && !safeHtml.includes('onclick'));
    assert(safeHtml.includes('<b>safe HTML</b>'));
    checked('renderer HTML uses browser sanitizer');
    await win.webContents.executeJavaScript(`navigator.clipboard.write([new ClipboardItem({
        'image/png': new Blob([Uint8Array.from(${JSON.stringify([...png])})], {type:'image/png'})
    })])`, true);
    const copiedPng = await command('wl-paste', ['--no-newline', '--type', 'image/png']);
    assert.deepEqual(nativeImage.createFromBuffer(copiedPng).getSize(), {width:1, height:1});
    checked('renderer PNG is decoded and preserved');
    const rejectedPng = await win.webContents.executeJavaScript(`window.__vesktopWaylandClipboard.write([
        {type:'image/png', data:new TextEncoder().encode('invalid PNG')}
    ]).then(() => false, () => true)`, true);
    assert.equal(rejectedPng, true);
    checked('invalid renderer PNG is rejected');

    const fakeSender = { isFocused: () => true, mainFrame: {} };
    for (const [url, expected] of [
        ['https://discord.com/channels/@me', true],
        ['https://discord.com:1234/', false],
        ['https://discord.com.attacker.test/', false],
        ['http://discord.com/', false],
    ]) {
        fakeSender.mainFrame.url = url;
        assert.equal(adapter.trustedFrame({sender:fakeSender, senderFrame:fakeSender.mainFrame}), expected);
    }
    checked('renderer clipboard origin boundary');

    await Promise.all([
        clipboard.write([new ClipboardItem({ 'text/plain': Promise.resolve(new Blob(['older copy'], {type:'text/plain'})) })]),
        clipboard.writeText('newest copy'),
    ]);
    await snapshots('concurrent writes preserve invocation order', 'newest copy');

    let keyboardCopy;
    const copied = new Promise(resolve => { keyboardCopy = resolve; });
    let keyboardPaste;
    const pasted = new Promise(resolve => { keyboardPaste = resolve; });
    win.webContents.on('before-input-event', (_event, input) => {
        if (input.type !== 'keyDown' || !input.control) return;
        if (input.key.toLowerCase() === 'c') setTimeout(keyboardCopy, 350);
        if (input.key.toLowerCase() === 'v') setTimeout(keyboardPaste, 350);
    });
    await win.webContents.executeJavaScript("input.value='native keyboard copy'; input.focus(); input.select()");
    phase('copy');
    await copied;
    await snapshots('ordinary Ctrl+C', 'native keyboard copy');
    await external('native keyboard paste');
    await pause(150);
    await win.webContents.executeJavaScript("input.value=''; input.focus()");
    phase('paste');
    await pasted;
    assert.equal(await win.webContents.executeJavaScript('input.value'), 'native keyboard paste');
    checked('ordinary Ctrl+V after external copy');

    const menu = Menu.buildFromTemplate([{ label: 'Copy', role: 'copy' }]);
    await win.webContents.executeJavaScript("input.value='native menu copy'; input.focus(); input.select()");
    menu.popup({ window: win });
    phase('menu');
    await pause(1200);
    // The harness activates Copy through the actual native menu.
    while ((await systemText()) !== 'native menu copy') await pause(100);
    await snapshots('native Edit menu copy', 'native menu copy');
    await external('after native menu copy');
    await pause(150);
    await snapshots('external copy after native menu', 'after native menu copy');

    fs.writeFileSync(path.join(root, 'result.json'), JSON.stringify({ versions: process.versions, checks }, null, 2));
    phase('done');
    console.log('CHECK_COMPLETE');
}).catch(error => {
    console.error(error);
    fs.writeFileSync(path.join(root, 'failure'), error.stack || String(error));
    phase('failed');
    app.exit(1);
});
app.on('window-all-closed', () => app.quit());
