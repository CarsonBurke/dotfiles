---
name: merge-steward-pr
description: Steward a pull request through review, fixes, pushes, and CI, then merge it once ready. Use when asked to take a PR through to merge.
---

Steward the PR as below, and either merge it (or similar) or close it.

<!-- include: steward-pr -->

## Merging

When deciding to merge it (or similar) it's important to do so only if reasonable: generally this means after sub review and testing and whatever else it makes sense to do. Regressions, bugs, unreasonable changes, worse UX / product are of course things we want to avoid, as well as bad code and bad solutions as covered in stewarding. As usual it's important to think like a codeowner and product owner.

Generally this is also sufficient to satisfy a repo's review requirements, and of course these standards are much more than simply checking a box.

After, it may make sense to follow (usually 45 mins max) for problems in deployment or actual use, and follow up as reasonable.