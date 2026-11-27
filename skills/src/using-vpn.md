---
name: using-vpn
description: Use when a task needs IVPN, a US or geo-specific IP, VPN-backed browser/API testing, or the workstation's opt-in VPN proxy.
---

# Using IVPN

- VPN traffic is opt-in: ordinary applications stay on the normal connection, and only traffic sent to the HTTP proxy at `http://127.0.0.1:18080` uses IVPN. Configure only the application being tested. For Redact claws, set `CLAWS_PROXY_SERVER=http://127.0.0.1:18080`; for a diagnostic curl, use `--proxy http://127.0.0.1:18080`.
- Each machine provides that proxy in one of two ways. Check which before inspecting anything else:
  - If `systemctl --user is-active ivpn-proxy` reports `active`, the proxy is the rootless gluetun container from the private `ivpn-proxy` repo (`~/Documents/repositories/ivpn-proxy`). Inspect it with `systemctl --user status ivpn-proxy` and `journalctl --user -u ivpn-proxy`. The IVPN app isn't involved, and host routing has no VPN rules.
  - Otherwise the IVPN app provides it through inverse split tunneling, and the `ivpn-optin-proxy` user service keeps the proxy enrolled. Use the `ivpn` CLI only to inspect state: `ivpn status`, `ivpn splittun -status_full`, `ivpn firewall -status`.
- Before relying on a live result, verify the exit. Run `~/Documents/repositories/ivpn-proxy/ivpn-proxy-check` if it exists. Otherwise run `curl --proxy http://127.0.0.1:18080 https://api.ivpn.net/v4/geo-lookup` and require `"isIvpnServer":true` and the country the task needs. Redact brokers need US exits, and a non-US exit looks like a claw defect. A failed check blocks the VPN-dependent test. It never authorizes changing routes, DNS, firewall, Tailscale, IVPN, or container state.
- Don't start, stop, restart, or reconfigure the proxy, the container, or the IVPN app for a task, and don't change server selection. Report what's wrong to the user instead.
- With the IVPN app:
  - Never switch to ordinary (exclusion) split-tunnel mode.
  - Don't launch commands with `ivpn splittun -appadd` or `ivpn exclude`. Adding and removing processes rewrites shared policy-routing rules and can interrupt Helium and Tailscale.
  - Never use `ivpn splittun -clean`, enable the IVPN firewall, or disconnect a connection you didn't start for the current task.
