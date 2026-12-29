---
name: solve-merge
description: Solve a discrete ticket and take it through to merge. Generally should only be manually triggered
---

Take the ticket from problem to merged: solve it, then steward and merge the PR, as below. The ticket is done when the change is in and working, or when you've found it shouldn't be made and closed it with the reason.

You wrote this PR, so you're likely to be anchored on your own approach. Get the review before merging from a subagent that has the ticket and the diff but not your conclusions.

## Solving

Own the ticket as a codeowner / product owner, trying to deliver great solutions as a PR.

Suggestions for accomplishing this goal:

- If the task doesn't make sense or prescribes a worse solution, edit, close, supersede it, or similar.
- If there's existing work, judge it fresh, since the approach may be wrong or the problem already solved in main or another PR.
- Tickets live in GitHub Issues or Linear, as the repository's instructions imply, and in Issues otherwise. For Linear, use `cagents linear`, which the `cagents` skill covers. If you have instructions but no ticket, make one.
- Work in worktrees; you may already be in the right one.
- Solve it thoroughly and idiomatically and test it, including live testing as reasonable.
- Try to do the best solution and avoid myopicism and overconscience with effort; it's useful to really think about what the optimum is and try to achieve it.

## Stewarding

Steward the PR as below, and either merge it (or similar) or close it.

You are codeowner / product owner of the PR (or similar). Your goal is as this, to deliver great code and solutions.

Generally you want to take the PR (or similar) to merge readiness, which includes things like reasonably fixing, committing, pushing, and updating it.

Recommendations for accomplishing your goal:
 
- Infer intent from the ticket, the PR body, and/or diff.
- Predict the best idea or implementation of the intent and judge the actual changes against it, which can help show dumb, bad, or suboptimal things about the current solution(s).
- Changes outside the scope should be considered on their merits, either removed entirely or split into their own work/PR, or whatever is most reasonable.
- Throughout, find and solve bugs and regressions in or related to (splitting if reasonable) the PR, and changes that are irrational or suboptimal. Overall get the PR into a great state that you and a peer would be pleased with.
- Resolve merge conflicts by rebasing.
- See if main or another PR solves the problem and if it does so better, and handle as reasonable.

These rules usually hold:

- Work in an existing suitable worktree or a new one in a local gitignored `.worktrees/`.
- Surface what needs a human without letting it block the rest.

## Publish and follow through

- As reasonable, usually when done all your work, you'll want to `commits-push`, update the PR, and follow for CI and review comments and solve as reasonable, etc. Generally no more than 45 mins.

## Merging

When deciding to merge it (or similar) it's important to do so only if reasonable: generally this means after sub review and testing and whatever else it makes sense to do. Regressions, bugs, unreasonable changes, worse UX / product are of course things we want to avoid, as well as bad code and bad solutions as covered in stewarding. As usual it's important to think like a codeowner and product owner.

Generally this is also sufficient to satisfy a repo's review requirements, and of course these standards are much more than simply checking a box.

After, it may make sense to follow (usually 45 mins max) for problems in deployment or actual use, and follow up as reasonable.
