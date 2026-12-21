---
tags: [GPGPU, engineering]
---
# Toolchain and Troubleshooting

## Choose a tool by symptom
```mermaid
flowchart TD
 A[Does output match reference?] -->|No| B[Shrink input and locate bad coordinate]
 B --> C[Check bounds, races, synchronization]
 A -->|Yes| D[Where does time go on the application timeline?]
 D --> E[Host, submission, copy, and wait]
 D --> F[Hot kernel]
 F --> G[Traffic, resource usage, issue bottleneck]
 E --> H[Change one factor and measure again]
 G --> H
```

|Problem|Evidence|Entry point|
|---|---|---|
|Only non-whole-block inputs fail|First bad coordinate, illegal read/write|[Compute Sanitizer](https://docs.nvidia.com/compute-sanitizer/ComputeSanitizer/) memcheck|
|Shared-memory version intermittently wrong|Shared-memory races, barrier conditions|The same tool's racecheck and synccheck|
|Kernel is fast but program is slow|CPU gaps, memory copies, stream dependencies|[Nsight Systems](https://docs.nvidia.com/nsight-systems/UserGuide/index.html) timeline|
|One kernel dominates|Grid, registers, memory levels, stalls|[Nsight Compute](https://docs.nvidia.com/nsight-compute/NsightCompute/index.html)|
|AMD device bandwidth ceiling|Supported architecture's performance charts and hierarchy|[ROCm Compute Profiler](https://rocm.docs.amd.com/projects/rocprofiler-compute/en/develop/conceptual/rdna/roofline.html)|

For the `add` compiled in [[Your First Kernel]], try these in order on a development machine where you have permission. Check the local help for the installed version; when performance-counter permissions are missing, record what was blocked instead of filling gaps with guesses.

```sh
nvidia-smi
nvcc --version
compute-sanitizer --tool memcheck ./add
nsys profile --trace=cuda -o trace-add ./add
ncu --set basic ./add
```

This example is intentionally tiny, good for inspecting call order but not for ranking hardware. If reported time exceeds actual runtime, check instrumentation and replay. Keep an uninstrumented baseline; use sampled runs only to explain why.

- [ ] 🎯 Circle submission and synchronization gaps on the timeline #tools [start:: 2026-12-21] [due:: 2026-12-27] %%[parent:: aa110002]%%

---
[[00 Start Here|Home]] · [[Your First Kernel]] · [[Measurement Protocol]] · [[Experiment Log Template]]

## Advanced · From source to instructions
Compile the same `add.cu` from [[Your First Kernel]] twice: once emitting only PTX, once producing a native executable. See [nvcc compilation stages](https://docs.nvidia.com/cuda/archive/12.9.0/cuda-compiler-driver-nvcc/index.html) and [CUDA Binary Utilities](https://docs.nvidia.com/cuda/cuda-binary-utilities/). Choose a machine-code target supported by the toolchain and matching the device. The commands below assume the local compiler can identify an NVIDIA GPU.

```sh
nvcc -O3 -ptx add.cu -o add.ptx
nvcc -O3 -arch=native -lineinfo -Xptxas=-v add.cu -o add
cuobjdump --dump-sass add > add.sass
```

PTX expresses virtual instructions, while SASS is machine code for a specific target. The default virtual target and native target of these commands may differ. For a strict comparison, specify the same generation for both. First locate address arithmetic and the bounds check, then the two loads, one add, and one store. The compiler may predicate invalid lanes or branch instead. Do not require each C++ line to map exactly to one instruction.

**Verify spilling.** Compare two unroll factors, record the register count and spill loads/stores reported by ptxas, then inspect actual local memory traffic and kernel time. Even when register count falls, added traffic can make the kernel slower. If the compiler eliminates the unrolled loop, the experiment did not change the intended variable.

## Advanced · Double buffering and pipelining
Following [CUDA asynchronous execution semantics](https://docs.nvidia.com/cuda/archive/13.3.1/cuda-programming-guide/02-basics/asynchronous-execution.html), submit each independent data block to one stream in order. Before reusing a buffer, wait for the previous iteration's last consumer. Host asynchronous copies need attention to page-locked memory, copy engines, and stream dependencies. A function named Async does not prove two operations actually overlap.

|Teaching slot|Transfer in|Compute|Transfer out|
|---|---|---|---|
|0|A|—|—|
|1|B|A|—|
|2|C|B|A|
|3|D|C|B|
|4|—|D|C|
|5|—|—|D|

Full overlap of all three stages requires independent buffer lifetimes. With only two in-place buffers, C cannot overwrite A before A's output has finished transferring. Use separate input/output rings or a third buffer. Assuming each stage is 1 ms for four data blocks, fully serialized work takes 12 ms while an ideal pipeline takes 6 ms. If transfer in and out share one engine, that ideal lower bound is usually unreachable. Mark each actual overlap interval on the system timeline.
