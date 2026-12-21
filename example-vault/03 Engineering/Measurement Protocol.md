---
tags: [GPGPU, experiments]
---
# Measurement Protocol

## Split "it is faster" into a repeatable measurement
Suppose you want to compare ordinary and tiled matrix multiplication. First fix M, N, K, row/column major order, input type, accumulation precision, transpose, scaling factors, and tolerance. Include at least one optimized library baseline. Record device model and count, driver, runtime, compiler flags, power mode, temperature range, random seed, and commit hash. For method, see [CUDA Best Practices, Timing and Bandwidth](https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/).

1. Validate sizes 1, T−1, T, T+1, and irregular rectangles. Compare against CPU and a library. Incorrect versions do not enter timing rankings.
2. Warm up 10 iterations per version, time 50 formal iterations, and alternate AB and BA runs while retaining every sample. This is an adjustable teaching design, not a universal statistical standard.
3. **Device time** records start and end events in one stream, then reads milliseconds after waiting for the end event. Tiny kernels may be launched in batches and divided by count, with empty launches also timed. Multi-stream cases must wait for all branches.
4. **End-to-end time** starts where the application needs the result and uses a monotonic clock across necessary transfer, synchronization, and post-processing. Report initialization, JIT, and model-load cold starts separately.
5. Report p50, p95, and failure count. With the nearest-rank method, the 48th of 50 sorted samples is p95. Include results across multiple process restarts; do not summarize stability with one minimum.

## Example table · Teaching data only
|Version|Kernel ms|Transfer and other ms|Total ms|
|---|---:|---:|---:|
|A|8|12|20|
|B|4|12|16|

The kernel is 2× faster, but the application is only 1.25× faster. If the 12 ms is completely unoptimizable, the limit is 20/12 ≈ 1.67. If actual work overlaps, component times cannot simply be added; inspect the critical path with a [timeline](https://docs.nvidia.com/nsight-systems/UserGuide/index.html).

**Common counterarguments.** Comparing B's median with A's fastest run is unfair. Different inputs can change branches and caches. Moving copies outside the timed region may only move the boundary. Use one working set far larger than cache and one that fits in cache to separate cache effects. Include commands that can reproduce counterexamples.

- [ ] 🎯 Separate first-launch from steady-state samples #performance 🛫 2026-12-21 📅 2026-12-28 %%[parent:: aa110002]%%

---
[[00 Start Here|Home]] · [[Toolchain and Troubleshooting]] · [[Roofline by Hand]] · [[Experiment Log Template]]
