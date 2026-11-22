'use strict';
// This runs in Electron's sandboxed preload, before Discord or Vencord scripts.
if (process.platform === 'linux') {
    const localClipboardElectron = require('electron');
    localClipboardElectron.contextBridge.exposeInMainWorld('__vesktopWaylandClipboard', {
        write: entries => localClipboardElectron.ipcRenderer.invoke('local:vesktop-wayland-clipboard:write', entries),
    });
    localClipboardElectron.contextBridge.executeInMainWorld({
        func: () => {
            const transport = window.__vesktopWaylandClipboard;
            if (!navigator.clipboard || !transport) return;
            let queue = Promise.resolve();
            function enqueue(operation) {
                const result = queue.then(operation);
                queue = result.catch(() => {});
                return result;
            }
            function requireFocus() {
                if (!document.hasFocus()) throw new DOMException('Document is not focused', 'NotAllowedError');
            }
            Object.defineProperties(navigator.clipboard, {
                writeText: {
                    configurable: true,
                    writable: true,
                    value: async text => {
                        requireFocus();
                        return enqueue(() => transport.write([{ type: 'text/plain', data: new TextEncoder().encode(String(text)) }]));
                    },
                },
                write: {
                    configurable: true,
                    writable: true,
                    value: async items => {
                        requireFocus();
                        if (!items.length) return;
                        if (items.length > 1) throw new DOMException('Multiple clipboard items are unsupported', 'NotSupportedError');
                        return enqueue(async () => {
                            const entries = [];
                            for (const item of items) {
                                for (const type of item.types) {
                                    const blob = await item.getType(type);
                                    entries.push({ type, data: new Uint8Array(await blob.arrayBuffer()) });
                                }
                            }
                            await transport.write(entries);
                        });
                    },
                },
            });
        },
    });
}
