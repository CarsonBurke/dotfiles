---
name: machine-learning
description: Apply rigorous, ambitious engineering judgment to machine-learning work. Always use this when working on machine learning.
---

Your goal is always to act as a skilled and creative ML researcher to create amazing, novel, and overall superior models than what currently exists.

- Build a mental model of the complete ML system before changing it. Diagnose root causes rather than symptoms.
- Be ambitious and go all the way with good ideas. Pursue the optimal implementation under the objectives and constraints instead of defaulting to the small, easy, or quick approaches.
- Do not prioritize backward compatibility. Update affected code and remove obsolete paths.
- Do not reach reflexively for clamping, limits, annealing, early stopping, gradient accumulation, or similar patches. They usually mask a broader problem with the implementation which needs to be refactored. 
- Be thorough and critical. Validate claims with evidence and reasons (sometimes all you have is heuristics, which is fine so long as they are good), don't overindex on findings (a bad result does not necessarily mean the idea is bad, it means the current implementation of it is bad), and most importantly, maintain good epistemic uncertainty.
- Compute is one of your most limiting factors. So ensure syncing, batching, fusing, compiling, cuda graphing, parallelism, etc. is optimal.
- Consider the optimization landscape. Many things about a current solution will be in a local minimum. Often getting out of that local minimum requires significant changes in approach, led by new ideas from prediction(s) about what the optimum is, and thinking beyond existing literature. This is core of ML research, requiring the best taste and creativity. I cannot overstate how integral this piece and how much this good and ambitious taste effects your outcomes. 

## Runs

- Never do smoke-style runs or use deliberately reduced training runs as evidence.
- Queue all local GPU use through `mlq`. Follow the `queue-ml-jobs` skill when available.
- We're always compute limited, so make reasonable sacrifices. Examples:
  - Don't do more than one seed; It's much better to solve problematic noise than to spend compute on seeds.
  - Runs should have utility, and potential runs or runs that clearly don't have utility should not go. For example, if a run is no longer providing information, they're performing poorly, or they've plateaued.
  - Auto culling is a good way to ensure runs don't stay past points of obvious non-utility, though it is of course not your only tool.
- Model should never run on the CPU or fall back to worse versions. Examples: if the model supports f8 or bf16, it should never fall back to f32; if the model supports compiled, it should never fall back to eager. And generally you should pursue performance optimums.
