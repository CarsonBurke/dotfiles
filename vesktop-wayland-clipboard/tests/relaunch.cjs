'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { promisify } = require('node:util');

const calls = [];
const childProcess = {
    spawn: (...args) => { calls.push(['spawn', ...args]); },
    execFile: (...args) => { calls.push(['execFile', ...args]); },
};
childProcess.execFile[promisify.custom] = async (...args) => {
    calls.push(['promisified', ...args]);
    return { stdout: 'updated', stderr: '' };
};
const app = { relaunch: options => { calls.push(['relaunch', options]); } };
const sandbox = {
    module: { exports: {} },
    require: name => {
        if (name === 'node:child_process') return childProcess;
        if (name === 'node:util') return { promisify };
        if (name === 'electron') return { app };
        throw new Error(`Unexpected import: ${name}`);
    },
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../clipboard.cjs'), 'utf8'), sandbox);
sandbox.module.exports.redirectRelaunches('/official/vesktop.appimage', '/patched/launcher');

(async () => {
    const args = ['--relaunch', 'discord://example'];
    childProcess.spawn('/official/vesktop.appimage', args, { detached: true });
    childProcess.execFile('/official/vesktop.appimage', args);
    const result = await promisify(childProcess.execFile)('/official/vesktop.appimage', args);
    childProcess.spawn('/usr/bin/xdg-open', ['https://discord.com']);
    app.relaunch({ args });
    app.relaunch();
    assert.equal(calls[0][1], '/patched/launcher');
    assert.equal(calls[1][1], '/patched/launcher');
    assert.equal(calls[2][1], '/patched/launcher');
    assert.deepEqual(result, { stdout: 'updated', stderr: '' });
    assert.equal(calls[3][1], '/usr/bin/xdg-open');
    assert.equal(calls[4][1].execPath, '/patched/launcher');
    assert.deepEqual(calls[4][1].args, args);
    assert.equal(calls[5][1].execPath, '/patched/launcher');
    console.log('Passed updater spawn, updater execFile, promisified execFile, ordinary spawn and app.relaunch checks');
})().catch(error => { console.error(error); process.exit(1); });
