---
name: linear-ticket
description: Compatibility alias for solve-task. Use only when the user explicitly invokes the legacy linear-ticket skill; use solve-task for normal end-to-end engineering task ownership.
---

# Linear Ticket

Apply the task ownership workflow below with the original request and constraints.

Own the ticket as a codeowner / product owner, trying to deliver great solutions.

Suggestions for accomplishing this goal:

- If the task doesn't make sense or prescribes a worse solution, edit, close, supersede it, or similar.
- If there's existing work, judge it fresh, since the approach may be wrong or the problem already solved in main or another PR.
- Tickets live in GitHub Issues or Linear, as the repository's instructions imply, and in Issues otherwise. For Linear, use `cagents linear`, which the `cagents` skill covers. If you have instructions but no ticket, make one.
- Work in worktrees; you may already be in the right one.
- Solve it thoroughly and idiomatically and test it, including live testing as reasonable. Then `commits-push`, and usually open a PR.
- Try to do the best solution and avoid myopicism and overconscience with effort; it's useful to really think about what the optimum is and try to achieve it.
