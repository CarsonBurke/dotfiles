---
name: linear-ticket
description: Compatibility alias for solve-pr. Use only when the user explicitly invokes the legacy linear-ticket skill; use solve-pr for normal end-to-end engineering task ownership.
---

# Linear Ticket

Apply the task ownership workflow below with the original request and constraints.

Solve ticket(s) as a codeowner / product owner, trying to deliver great solutions as PR(s).

Suggestions for accomplishing this goal:

- If the task doesn't make sense or prescribes a suboptimal solution, edit, close, supersede it, or similar.
- If there's existing work, judge it fresh, since the approach may be wrong or the problem already solved in main or another PR.
- Tickets live in GitHub Issues or Linear, as the repository's instructions imply, and in Issues otherwise. For Linear, use `cagents linear`, which the `cagents` skill covers. If you have instructions but no ticket, make one.
- Work in worktrees; you may already be in the right one.
- Solve it thoroughly and idiomatically and test it, including live testing as reasonable.
- Try to do the best solution and avoid myopicism and overconscience with effort; it's useful to really think about what the optimum is and try to achieve it.
