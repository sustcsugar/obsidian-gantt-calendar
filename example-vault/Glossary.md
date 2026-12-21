---
tags: [GPGPU, index]
---
# Glossary

## Seeing these terms for the first time
|Term|One-sentence explanation|Common confusion|
|---|---|---|
|GPGPU|Using a GPU for general computation outside graphics|It is not a vendor's product name|
|Host / Device|The side submitting work and the device executing it|They may share physical memory, but synchronization is still required|
|Kernel|A device program launched as one batch|Not an operating-system kernel in this context|
|Grid / Block / Thread|A grid, a cooperating thread block, and one logical thread|The number of threads is not the number of hardware cores|
|SM / CU|Computing-resource organization units in different architectures|Do not compare them directly by count|
|SIMD / SIMT|Single instruction, multiple data and thread-based batch execution|Logical threads can follow different control paths|
|Warp / Wavefront|A group of threads scheduled together|Its width depends on the platform|
|Occupancy|The ratio of resident warps to hardware capacity|It is not useful arithmetic-unit utilization|
|Coalescing|Combining nearby thread accesses into fewer transactions|Different from data reuse|
|Bank|A partition of on-chip memory that can be accessed in parallel|Different addresses in the same bank may serialize|
|GEMM|General matrix multiplication with scaling and accumulation|Not element-wise multiplication|
|FMA|Fused multiply-add, often counted as two floating-point operations|One instruction is not the same as its operand count|
|HBM|High-bandwidth memory|Capacity and bandwidth separately govern whether data fits and how fast it is read|
|KV cache|Stored keys and values for earlier positions, reused during decoding|Not the model weights|
|AllReduce|Reduce data across participants and distribute the full result|Total network traffic depends on the algorithm|
|HPL / HPCG|Dense-solve and conjugate-gradient-style system benchmarks|Their results cannot directly predict application speedup|
|GB / GiB|One billion bytes and 2³⁰ bytes|Lowercase b in bandwidth means bits; eight bits make one byte|

For further verification, see the [CUDA programming model](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/programming-model.html), [HIP model](https://rocm.docs.amd.com/projects/HIP/en/latest/understand/programming_model.html), [BLAS interface](https://docs.nvidia.com/cuda/cublas/index.html), and [system benchmarks](https://www.top500.org/lists/top500/2026/11/). Place unfamiliar abbreviations in one of three layers—code, data, or system—to understand them.

---
[[00 Start Here|Home]] · [[From Pixels to Parallelism]] · [[Scheduling and Branching]] · [[Hardware Atlas]]
