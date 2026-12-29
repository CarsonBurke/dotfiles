# dotfiles
 my dotfiles for various apps

See [bin/README.md](bin/README.md) for the executable scripts and model aliases.
See [skills/README.md](skills/README.md) for skill sources, composition, and generation.
See [tailscale-redact-work/README.md](tailscale-redact-work/README.md) for Redact SSH alongside a personal tailnet.
See [keyring-autounlock/README.md](keyring-autounlock/README.md) for unlocking the login keyring over SSH.

## Setup on a new machine

    git clone --recurse-submodules https://github.com/CarsonBurke/dotfiles
    dotfiles/bin/install              # --dry-run to preview

`bin/install` is the source of truth for what goes where. It symlinks each
config directory whole into `~/.config` (or `~`), so apps write their runtime
state straight into this working tree and atomic saves don't replace a link
with a private copy. It also links the skills into `~/.agents/skills` and the
typed commands into `~/.local/bin`, links the user units in `systemd/`, enables
the portable ones (plus Elephant's generated unit, which walker needs), and
registers the codex config filter. It never overwrites: an existing path at a target is
reported and left alone, so move it into the repo or aside and rerun. Rerunning
is safe.

To track another app, move its config directory into the repo root, add a
line to the `links` list in `bin/install`, and run it.

To bring every machine to the same commit, commit and run `dotfiles-sync`. It
pushes, then fast-forwards the others over SSH and relinks commands and skills.
A machine whose local edits would conflict is left untouched and reported.

Per-machine files are kept beside the config they belong to but untracked:

- `sunsetr/geo.toml` holds the coordinates for geo mode. Create it empty, then
  run `sunsetr geo` to fill it.
- `fish/conf.d/*.local.fish`, e.g. `nvidia-prime.local.fish` exporting
  `__NV_PRIME_RENDER_OFFLOAD=1`, `__GLX_VENDOR_LIBRARY_NAME=nvidia` and
  `__VK_LAYER_NV_optimus=NVIDIA_only` on a hybrid-GPU machine whose displays
  hang off the iGPU. Keep host-specific exports out of `fish_variables`: it is
  shared, so a universal `--export` lands on every machine.
- `environment.d/*.local.conf`, e.g. `cagents.local.conf` with
  `CAGENTS_BUILD_REMOTE=local` on a machine that builds cagents itself.
- `~/.gitconfig` takes `git config --global` writes, which git sends there
  whenever it exists; shared settings live in `git/config`. The installer
  creates it.
- `gtk-3.0/bookmarks`, the file chooser's sidebar.

`swaylock/config` uses swaylock-effects options (blur, clock, indicator);
install `swaylock-effects` rather than plain `swaylock`, which rejects them.

Hardware- or account-specific units are linked but not enabled. Enable them
where they apply:

    systemctl --user enable --now ram-rgb-off.service    # ENE DRAM RGB, via OpenRGB
    systemctl --user enable --now tailscale-redact-work.service  # see its README

COSMIC stores the active dark theme in `cosmic/com.system76.CosmicTheme.Dark/v2/`
and its editable settings in `cosmic/com.system76.CosmicTheme.Dark.Builder/v2/`.
The theme mode and Tweaks' selected-theme record live alongside them. Link the
whole directory so COSMIC's atomic file writes stay in the working tree.

Codex user skills use the standard `~/.agents/skills` location. Do not link
`~/.codex/skills` to this repository: Codex owns `$CODEX_HOME/skills`.
Bundled system skills are disabled in `codex/config.toml`.

`bin/install` registers the codex config filter; by hand, from the repo root:

    git config filter.codex-config.clean  'bin/codex-config-filter clean %f'
    git config filter.codex-config.smudge 'bin/codex-config-filter smudge %f'

Codex writes per-machine project trust and hook trust hashes into
`codex/config.toml`, all keyed by absolute paths that mean nothing on another
host. The filter keeps those sections in the working tree but out of git, so
the shared settings sync and the local state stops causing churn. Without it
registered git treats the filter as a no-op and that state lands in commits
again — nothing breaks, but the noise comes back.

One wrinkle: once codex has written to the file, `git status` shows it as
modified even though there is nothing to commit, and `git pull` will refuse to
touch it. Settle both with

    git add codex/config.toml

which stages nothing, refreshes the stat cache, and writes the sidecar the
filter restores from. Do that before pulling.
