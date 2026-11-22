# Redact SSH on Linux

This user service connects to `redact.dev` through a separate Tailscale daemon.
The SSH include sends connections to `*.tail854511.ts.net` through that daemon.
Personal Tailscale connections keep their existing configuration.
The work client blocks incoming connections with `--shields-up` and keeps its
Tailscale SSH server disabled. It remains visible in the work device list and
can initiate connections to other devices.

The `tailscale-redact-work` command selects the work instance. With no arguments
it lists work devices; other arguments pass through to the Tailscale CLI:

```sh
tailscale-redact-work
tailscale-redact-work status
tailscale-redact-work ping owarch
```

## Install

Install Tailscale and run these commands from this directory:

```sh
../bin/link-bin
mkdir -p ~/.config/systemd/user ~/.ssh/config.d
ln -s "$PWD/tailscale-redact-work.service" ~/.config/systemd/user/tailscale-redact-work.service
ln -s "$PWD/ssh.conf" ~/.ssh/config.d/redact-work.conf
```

Add this line at the top of `~/.ssh/config`, before any `Host` or `Match` blocks:

```sshconfig
Include config.d/redact-work.conf
```

Start the service:

```sh
systemctl --user daemon-reload
systemctl --user enable --now tailscale-redact-work.service
```

Sign in once on each machine and select `redact.dev` in the browser:

```sh
tailscale-redact-work login --accept-dns=false --shields-up --ssh=false
```

The service starts with the user session. Its state and node keys stay in
`$XDG_STATE_HOME/tailscale-redact-work` (normally
`~/.local/state/tailscale-redact-work`), outside the repository. The socket stays
in `$XDG_RUNTIME_DIR/tailscale-redact-work`.

## Connect

The 96 GB Mac Studio has a saved alias for agent commands:

```sh
ssh redact-studio
ssh redact-studio 'hostname'
```

It logs in as `96gbultra5` using the machine-local key
`~/.ssh/redact_studio_ed25519`. Like the personal `fw16` alias, it uses
`BatchMode yes` and strict host-key verification, so agent commands fail rather
than stopping for a password or confirmation.

On a new machine, generate its work key once:

```sh
ssh-keygen -t ed25519 -f ~/.ssh/redact_studio_ed25519 -N '' -C redact-studio
```

Install the public key with the Mac account's password. The `BatchMode` override
allows the one-time password prompt:

```sh
ssh-copy-id -i ~/.ssh/redact_studio_ed25519.pub -o BatchMode=no redact-studio
```

The first connection on a new machine also requires checking and accepting the
Mac's host key. Until that key is known, use `-o StrictHostKeyChecking=ask` for
the one-time `ssh-copy-id` command and verify the displayed fingerprint with
the Mac's administrator.

Confirm that authentication works without a prompt:

```sh
ssh redact-studio 'id -un'
```

SSH keys stay in `~/.ssh`, outside this repository. Each machine needs its own
key installation; do not copy private keys into dotfiles.

### Other work devices

List the work devices:

```sh
tailscale-redact-work status
```

Use the device's full Tailscale hostname and your remote SSH username:

```sh
ssh YOUR_USER@owarch.tail854511.ts.net
```

SSH authentication and host-key verification use your normal OpenSSH settings.
The SSH include only selects the network transport; the remote machine must
permit your SSH login.

For a shorter name, add an entry to `~/.ssh/config`:

```sshconfig
Host redact-owarch
    HostName owarch.tail854511.ts.net
    User YOUR_USER
```

The include uses `Match final host` to select the work proxy after SSH resolves
the alias's `HostName`. Both the alias and the full hostname use the same work
connection.

After editing the service, run `systemctl --user daemon-reload` and
`systemctl --user restart tailscale-redact-work.service`. Restarting disconnects
active work SSH sessions.
