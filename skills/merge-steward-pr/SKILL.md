---
name: merge-steward-pr
description: Steward a pull request through review, fixes, pushes, and CI, then merge it once ready. Use when asked to take a PR through to merge.
---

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
