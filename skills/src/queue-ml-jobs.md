---
name: queue-ml-jobs
description: Queue and manage local machine-learning workloads with mlq. Use for local training, evaluation, preprocessing, or benchmarks that consume shared CPU or GPU resources.
---

- Submit with `mlq submit --name NAME --time-limit 2h --cwd /absolute/repository/path -- COMMAND...`, and report the returned job ID.
  - Give a reasonable time limit. Override the default priority only when there's a reason.
  - If `mlq status` says `(controlled)`, admission is by measured headroom: leave `--max-parallel-runs` unset and declare only what you know (`--vram 0` for CPU-only work, `--cpus N`, `--memory` as a hard cap). Otherwise set `--max-parallel-runs N` by how saturated you expect the hardware to be; without it the job runs alone.
  - Submit the command itself, not a wrapper that waits on a lock or GPU inside the job.
  - `-q` prints only the ID for scripting, `--hold` submits held, `--follow` submits and waits in one call, and `--after-success JOB` chains dependencies.
- A run should stay alive only as long as it's providing information.
- Consider an autocull hook at evaluation boundaries to kill runs that are falling behind or plateauing, usually based on an EMA of the loss.
- `mlq follow JOB...` subscribes to jobs (`10 12`, `10,12`, or `10-13`). By default it triggers on the final outcome, exiting 0 only if all succeeded (`--any` for the first to finish), and you can add conditional hooks, such as for low GPU utilization or other worrying diagnostics.
  - Exit 124 is its 55-minute timeout and 200 is mlqd unreachable; neither stops the job, so reattach rather than resubmit.
- `mlq status` shows the latest active and queued runs; `mlq list` searches history (`--failed`, `--match TEXT`, `--since 2h`, `--ids`); `mlq see JOB` shows details with log tails.
- Control commands (`cancel`, `hold`, `release`, `retry`, `set-*`) take several IDs, comma lists, or ranges. IDs are shared machine-wide, so act only on your own, e.g. `mlq list --match NAME --ids`.
- There are many other useful commands; see `mlq --help`.
