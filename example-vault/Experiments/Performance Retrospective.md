# Performance Retrospective

Pass [[Boundary Validation]] first, then compare the naive and tiled versions. Fix the device, build flags, matrix size, and input seed. Warm up each version, then alternate runs and record the median and spread across several rounds. GPU submission may be asynchronous, so use events on the same stream and wait for completion. Track allocation, transfer, and waiting separately for end-to-end time. See [NVIDIA timing guidance](https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html#timing).

| Version | Correctness | Kernel ms | End-to-end ms | Notes |
| --- | --- | --- | --- | --- |
| Naive | To test | — | — | Baseline |
| Tiled | To test | — | — | Fixed T=16 |

If the kernel is faster but the whole program is slower, inspect transfer share and problem size. If the kernel is slower too, inspect barrier cost and shared-memory occupancy. Keep counterexamples.

- [ ] 🎯 Summarize benchmark results #performance [start:: 2026-12-21] [due:: 2026-12-28] %%[tid:: ddddeeee]%% %%[parent:: aaaabbbb]%%
- [ ] 🎯 Choose the timing window #performance 📅 2026-12-20
- [ ] 🎯 Archive raw samples #performance 🛫 2026-12-24 📅 2026-12-26
- [ ] 🎯 Write a counterexample where optimization fails #release [due:: 2026-12-28]