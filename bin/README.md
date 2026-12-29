# `bin/` scripts

## Model launchers

These scripts set a model and effort level, then pass command-line arguments to
the underlying CLI. Keep this table in sync when changing a launcher.

| Script | CLI | Model | Effort / thinking | Purpose |
| --- | --- | --- | --- | --- |
| `claudeopus` | Claude | `claude-opus-5-5` | medium | Opus shorthand |
| `claudefable` | Claude | `claude-fable-5-1` | high | Fable shorthand |
| `codexsol` | Codex | `gpt-6-sol` | medium | Sol shorthand |
| `codexluna` | Codex | `gpt-6-luna` | high | Luna shorthand |
| `codexastra` | Codex | `gpt-6-astra` | medium | Astra shorthand |
| `codexcheap`, `codex-cheap` | Codex | `gpt-6-luna` | high | Luna aliases |
| `commits-push` | Codex | `gpt-6-luna` | high | Run `/commits-push` |
| `ompclaude` | OMP | `claude-opus-5-5` | medium | Opus alias |
| `ompfable` | OMP | `claude-fable-5-1` | high | Fable alias |
| `ompcodex`, `ompastra` | OMP | `gpt-6-astra` | medium | Astra aliases |
| `ompcheap` | OMP | `gpt-6-luna` | high | Luna alias |
| `ompgrok` | OMP | `grok-4.6` | high | Grok alias |

`commits-push` launches a fixed slash command; the other model launchers pass
through their arguments with `"$@"`.

## Other scripts

| Script | Purpose |
| --- | --- |
| `appimages-update` | Update every self-updating AppImage in `~/AppImages`; run daily by `systemd/appimages-update.timer`. |
| `beyond-all-reason` | Launch the Beyond All Reason AppImage with the engine on native Wayland and the largest-VRAM Mesa GPU; the user `beyondallreason.desktop` entry runs it. |
| `bw-redact` | Use a separate Bitwarden CLI profile for Redact. |
| `codex-config-filter` | Keep machine-local Codex state out of tracked config. |
| `dotfiles-sync` | Push this checkout and fast-forward every machine to it over SSH, keeping each one's local edits. |
| `helium-harness` | Run browser-harness against a headless Helium profile seeded with Helium's sign-ins; the browser skill drives the web through it. |
| `hkc-8bpc-edid` | Run with sudo: load an 8-bit copy of the HKC monitor's EDID so its DP link fits HBR2 instead of failing at HBR3 (`install`, `live`, `status`, `uninstall`). The EDID is in `firmware/edid/`. |
| `install` | Link this checkout into `$HOME`: configs, commands, user units. See the top-level README. |
| `link-bin` | Link the typed-by-hand commands into `~/.local/bin`. |
| `link-codex-skills` | Link each shared skill into `~/.agents/skills`. |
| `muse` | Launch the local Muse installation with its configured flags. |
| `niri-duplicate-window` | Duplicate the focused window. |
| `niri-ide-from-terminal` | Open the IDE at the focused terminal's directory. |
| `niri-open-ide` | Open the configured IDE. |
| `niri-park-codex-voice-overlay` | Keep the Codex voice overlay off the visible workspaces. |
| `niri-retrain-dp-links` | Retrain a DisplayPort link amdgpu gave up on at boot or resume, so the monitor isn't left black. |
| `niri-terminal-at-editor` | Open a terminal at the focused editor's project. |
| `orca-import-helium-cookies` | Import Helium cookies into Orca's browser profile. |
| `ram-rgb-off` | Keep ENE DRAM RGB off at login and after resume; run by `systemd/ram-rgb-off.service`. |
| `remove-codex-base-plugins` | Remove the bundled Codex marketplace and its default plugins. |
| `keyring-autounlock` | Re-key the login keyring with a sealed random password (`seal`) and keep it unlocked without a desktop login (`run`, from `keyring-autounlock.service`). |
| `tailscale-redact-work` | Run Tailscale commands against the separate Redact connection; defaults to `status`. |
| `wifimon` | Log Wi-Fi link health to `~/.local/state/wifimon` to tell an AP dropout from a deaf radio. |
