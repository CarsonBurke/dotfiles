# Obsidian native Wayland clipboard

Obsidian's Electron runtime drops a clipboard write that has no usable Wayland
input serial but still claims the selection. From then on it pastes its own
cached copy and ignores copies from other apps until restart. See
[Electron #54645](https://github.com/electron/electron/issues/54645). Obsidian
hits this whenever it or a plugin copies without a recent key or click of its
own: while another window has focus, or before any input. That write also
clears whatever the clipboard held.

This plugin publishes Obsidian's and plugins' programmatic text and image copies
through `wl-copy`, so Chromium never claims the selection and keeps reading the
real clipboard. Keyboard and context-menu copy/paste stay native. Obsidian
remains a native Wayland app. Popout windows are covered, and `wl-copy` buffers
copies in `$XDG_RUNTIME_DIR`, not on disk.

`wl-copy` offers one type per copy and adds plain-text aliases to any `text/*`
type. Multi-format, HTML and RTF writes therefore keep Electron's native path.
No installed plugin makes those writes.

## Install

Requires `wl-clipboard`. The plugin does nothing on other platforms or outside
Wayland, and shows a notice if `wl-copy` is missing.

```sh
ln -sfn "$HOME/Documents/repositories/dotfiles/obsidian-wayland-clipboard" \
    "$HOME/Documents/repositories/Obsidian.md-Main/.obsidian/plugins/wayland-clipboard"
```

Enable **Wayland Clipboard** under Settings → Community plugins, then restart
Obsidian once to clear any clipboard state that is already stuck.

obsidian-git commits `.obsidian/plugins`. The symlink only resolves on machines
with this checkout. The plugin is desktop-only, so mobile skips it.

## Remove

Disable the plugin and delete the symlink. This is an application workaround,
not a fix to Electron's Wayland clipboard. Recheck the upstream issue before
removing it.
