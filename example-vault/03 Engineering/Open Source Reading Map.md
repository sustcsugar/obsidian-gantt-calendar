---
tags: [GPGPU, resources]
---
# Open Source Reading Map

## Follow one data path at a time
Record the repository name, commit, entry function, data shape, output check, and first counterexample in [[Experiment Log Template]]. The links below point to source code or project documentation, and branches change. Check each license and supported hardware first; public source code does not mean dependencies, model weights, and datasets share the same license.

|Project and reading entry|What to find on the first pass|What to do on the second pass|
|---|---|---|
|[CUDA Samples / vectorAdd](https://github.com/NVIDIA/cuda-samples/blob/master/cpp/0_Introduction/vectorAdd/README.md)|Allocate, copy, launch, read back|Use a length that does not divide evenly and compare with [[Your First Kernel]]|
|[Triton / 03 matrix multiplication](https://github.com/triton-lang/triton/blob/main/python/tutorials/03-matrix-multiplication.py)|Map program IDs to output tiles|Hand-calculate the mask and stride for the last tile|
|[CUTLASS / Efficient GEMM](https://github.com/NVIDIA/cutlass/blob/main/media/docs/cpp/efficient_gemm.md)|Thread-block, warp, and thread slicing|Mark which level reuses A and which level holds the accumulator|
|[Accel-Sim](https://github.com/accel-sim/accel-sim-framework)|Trace capture, configuration, simulation, and validation|Change one cache parameter for the same trace and report simulator-versus-hardware gaps|
|[llama.cpp / build](https://github.com/ggml-org/llama.cpp/blob/master/docs/build.md)|Backend selection and build flags|Fix a valid model and prompt length, then inspect prefill and decode separately|
|[GPU MODE lectures](https://github.com/gpu-mode/lectures)|Code and notes for each lecture|Rerun a small input first, then propose one counterexample to the author's conclusion|

## Why read the documentation before the template
Suppose A is 128×64, B is 64×256, and each output tile is 64×64. Ignoring the K split, the grid contains 2×4 output tiles. Each tile reuses a group of rows from A, and that group may be reused across four column tiles. With these numbers in mind, the program ordering in the Triton tutorial makes sense when it cares about L2 hits; with on-chip capacity in mind, CUTLASS makes sense when loading all of K at once is not realistic.

**Simulator branch.** Start with a kernel whose counters you can already explain. Compare instruction count, memory traffic, and cycle trends for the same input. A simulator's supported ISA, cache assumptions, and scheduling policy may lag real hardware. Changing only model parameters yields a counterfactual estimate, not a benchmark of new hardware.

- [ ] 🎯 Read Triton's tail-tile mask and record the commit #source-code 🛫 2026-12-23 📅 2026-12-29 %%[parent:: aa110002]%%

---
[[00 Start Here|Home]] · [[Your First Kernel]] · [[Reading Papers Closely]] · [[Capstone]]