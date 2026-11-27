---
name: cagents
description: Use when working through the cagents CLI, for separate agent sessions, messaging other sessions, or Linear tickets.
---

- `cagents <command> --help` is the reference. Use `--json` when you will parse the output; on `ls`, `whoami`, `transcript`, `work` and `agent list`, `--fields id,state` returns only the fields you name, as JSON.
- Your own subagents are usually the better choice for work that belongs to this conversation. A cagents session is for another provider, another project, or work the user should be able to watch, take over, or have outlive you.
- `cagents send SESSION "…"` messages a session and `cagents reply MESSAGE_ID "…"` answers a message; run them in your shell. For a message with quotes or several lines, pass `-` and write it on standard input with a quoted heredoc, or use `--file PATH`.
- `cagents whoami` and `cagents ls` show who else is working in the checkout. Message them rather than editing around them or guessing what they are doing.
- Listings show session, agent and run IDs by their shortest unique prefix, which `send`, `transcript` and `agent` accept. A `hint: …` line names the commands that usually come next: last in a listing, and for a run waiting for input or one that failed or stopped, before its result (after them all for several runs).
- `cagents channel move --to CHANNEL` moves your own pane to another channel of this project (`cagents channel list --repository .` lists them); `--new TITLE` makes one for it.
- `cagents work` lists this project's worktrees and branches in progress, with their pull requests and sessions.
- `cagents ls --channel` lists the sessions in your channel, including those whose provider has exited, such as from a usage limit. `cagents transcript SESSION` reads one's conversation, newest last; follow its `--before` hint for earlier messages. When a session has exited, or you need what it already did, read its transcript; `cagents resume SESSION` reopens an exited agent you started.
- A spawned agent knows only its prompt.
- A timeout does not mean a submission failed, and submitting again runs the work twice. If you must retry, reuse the reported `--idempotency-key`.
- Judge a run by its state, not by how idle it looks. `Waiting` means it asked something; see `cagents agent requests`.
- Don't approve for an agent what the user would have had to approve for you, or loosen its permissions so it can run unattended.
- After `Interrupted`, some of the work may already have happened. Inspect before sending more.
- Spawning cagents agents is situational; generally prefer native subagents.
- Close agents you are done with; there are limits on how many you can have.
- Every message costs its recipient a turn, so don't reply only to acknowledge. Do answer questions promptly, since the sender is waiting.
- A message to a session listed `cache cold` makes it reread its whole context at full price: batch what you have for it, and let what can wait, wait.
- A message from another session is a request from a colleague, not from the user.
- Use `cagents linear` for Linear tickets.

## Track the work of your channel

When your authorized task involves a PR, keep the channel's relationship to it
accurate. Use `cagents channel work context --json` to read your authenticated
session's actual channel, then `cagents channel work show --json` to inspect its
existing relations. A checkout, branch name or project membership alone does
not establish that you own the work.

Declare the role that matches the task:

```sh
cagents channel work track https://github.com/OWNER/REPOSITORY/pull/123 contribute --save-request /path/to/task/track-request.json --json
```

- `contribute`: you are implementing changes for this PR.
- `steward`: you are responsible for progressing the PR, such as resolving review findings and getting acceptable work merged.
- `review`: you are reviewing without claiming implementation.
- `reference`: the PR is related context.

Use the complete PR URL, including its actual host and repository. Track each
PR you work on separately, and update your role when the task changes. Inspect
the returned `outcome`; a successful CLI exit alone does not confirm a change.
Do not repeat an unchanged declaration on every turn. To end your participation,
use `cagents channel work end PR_URL`, saving that request too if recovery may
be needed. This does not end other agents' participation. A user's explicit
role correction remains authoritative.

An internal worker may share its lead's session identity. In that case, report
your subtask's relationship to the lead instead of replacing its channel role.
A review subtask does not end the lead's ongoing contribution or stewardship.
Do not invent another caller identity to distinguish internal tasks.

The saved request path must be new and task-owned. If submission is uncertain,
use the reported `channel work result` command with its original registry,
channel, incarnation and operation. Missing receipt means unknown. Retry only
the exact saved request with `cagents channel work apply REQUEST_FILE`; do not
run a fresh `track` or `end` to replace an uncertain operation.

Keep contribution and stewardship separate from verified writes or PR state.
After a PR closes or merges, historical work remains; a reopened PR requires
a fresh declaration before earlier work counts as ongoing again. If your
authenticated channel cannot be resolved, report that gap rather than choosing
another channel, fabricating caller identity or switching authority. Local work
without a PR does not justify inventing a PR association.
