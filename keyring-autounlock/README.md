# Login keyring without a desktop login

Over SSH, or with the machine at the login screen, nothing unlocks the GNOME
`login` keyring, so Secret Service clients such as `cagents linear` and
`secret-tool` fail. This user service keeps it unlocked.

`keyring-autounlock seal` re-keys the keyring with a random password and
encrypts that password with `systemd-creds`, using this machine's host key and
TPM2 and binding it to this user. The account password is never stored, so the
sealed secret opens only the keyring, not sudo or a login. Changing the account
password later leaves the keyring alone.

The service runs from boot because the user has lingering enabled
(`loginctl enable-linger`). It starts the Secret Service daemon itself, unlocks
the collection, and unlocks it again whenever the daemon restarts or the
collection is locked. It does not poll. A desktop login finds the keyring
already unlocked.

Anyone who can run commands as this user while the machine is up can read the
keyring, the same as during an unlocked desktop session.

## Install

```sh
../bin/link-bin
ln -s "$PWD/keyring-autounlock.service" ~/.config/systemd/user/keyring-autounlock.service
systemctl --user daemon-reload
systemctl --user enable keyring-autounlock.service
keyring-autounlock seal
```

`seal` asks for the current keyring password (at first, usually the account
password). It stops the service, re-keys the keyring, seals the new password to
`~/.config/credstore.encrypted/login-keyring-password`, and starts the service.
A wrong password changes nothing. Run it again at any time to rotate the
password. It needs the current one, which is the sealed password after the
first run:

```sh
systemd-creds --user decrypt ~/.config/credstore.encrypted/login-keyring-password -
```

The service stays inactive until a password is sealed.

## Recovery

The sealed password can be decrypted only on this machine. Reinstalling the
OS, deleting `/var/lib/systemd/credential.secret`, or clearing the TPM leaves
the keyring unopenable. To keep a way back, decrypt the password with the
command above and store it somewhere safe, such as a password manager.

If the sealed password stops opening the keyring, the service stops and logs:

```text
The sealed password no longer unlocks the login keyring; run `keyring-autounlock seal` again
```

Check it with `systemctl --user status keyring-autounlock` and
`journalctl --user -u keyring-autounlock`.
