# Vesktop native Wayland clipboard

Vesktop's Electron runtime can reject a clipboard write and then keep serving its
own cached data, ignoring copies from other apps. See
[Electron #54645](https://github.com/electron/electron/issues/54645).

This local adapter sends programmatic text and image copies through Wayland's
data-control protocol. It preserves multiple formats together, including PNG and
HTML. Chromium still handles ordinary keyboard and native menu copy/paste.
Vesktop remains a native Wayland app.

The small Rust owner serves the current clipboard in memory until another copy
replaces it. A separate Wayland connection confirms publication before the copy
Promise resolves. There is no background clipboard history or polling service.
Renderer requests require a focused Discord main frame.

## Install

Requires `cargo`, `niri-harness` for integration checks, and `wl-clipboard` for
the checks. The adapter uses the existing `~/AppImages/vesktop.appimage`.

```sh
cargo build --release --locked --manifest-path native/Cargo.toml -j1
python3 tests/stdio.py
node tests/relaunch.cjs
python3 tests/run.py
```

Point `~/.local/bin/vesktop` to the repository launcher:

```sh
ln -sfn "$HOME/Documents/repositories/dotfiles/bin/vesktop" "$HOME/.local/bin/vesktop"
```

Use that launcher in the user `vesktop.desktop` entry's `Exec` and `TryExec`
fields. Quit and reopen Vesktop once to load the adapter.

## Updates

The launcher extracts the official AppImage into a private cache and applies the
adapter there. The AppImage itself stays intact and its normal updater remains
available. Extraction and patch versions are keyed by content hashes; an updated
AppImage gets a fresh extraction. Restarts and updater relaunches pass through the
launcher. An unexpected upstream entry-point layout causes an explicit error.

Cached files live in `~/.cache/vesktop-wayland-clipboard/`. The launcher keeps
the two latest AppImages and patch revisions, plus any runtime still in use.
Cached files can be removed
while Vesktop is closed; the next launch recreates them. Build artifacts live in
`native/target/` and are ignored by Git. Rebuild the helper after changing its
source.

GUI launches replace inherited output pipes with a private log at
`~/.local/state/vesktop-wayland-clipboard/vesktop.log` (or under
`$XDG_STATE_HOME`). This lets updater and restart logs survive the previous
process exiting. The log rotates at 5 MiB on launch and retains one previous
file. Terminal output, explicit file redirects and CLI query output are kept.

This is an application integration patch, not a fix to Electron's underlying
Wayland implementation. Recheck the upstream issue before removing it.

## Remove

Restore `~/.local/bin/vesktop` to `~/AppImages/vesktop.appimage`, restore that
AppImage path in the desktop entry's `Exec` and `TryExec` fields, then quit and
reopen Vesktop. The normal profile, login and settings are shared throughout.
