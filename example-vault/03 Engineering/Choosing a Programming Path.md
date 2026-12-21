---
tags: [GPGPU, engineering]
---
# Choosing a Programming Path

## Choose the abstraction layer first
For standard matrix multiplication, establish a strong baseline with a framework or [cuBLAS](https://docs.nvidia.com/cuda/cublas/index.html) first. For fused element-wise operations, try [Triton tiled programs](https://github.com/triton-lang/triton/blob/main/python/tutorials/03-matrix-multiplication.py). Consider a handwritten device kernel when you need explicit control over shared memory and intra-block cooperation. If you already have a high-performance C++ codebase, write a minimal migration checklist first instead of rewriting all business logic for another backend.

|Path|How work is expressed|Good fit|Migration risk|
|---|---|---|---|
|[CUDA](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/programming-model.html)|Grid, block, thread, stream|Fine control on NVIDIA|Platform-specific primitives, libraries, and compiler targets|
|[HIP](https://rocm.docs.amd.com/projects/HIP/en/latest/understand/programming_model.html)|Similar host and kernel structure|Moving CUDA-style code to AMD|Warp masks, intrinsics, library coverage|
|[SYCL](https://www.intel.com/content/www/us/en/docs/oneapi/programming-guide/2024-0/thread-hierarchy.html)|Queue, work-group, sub-group|Single-source C++ multi-backend projects|Device selection, memory model, compiler support|
|[OpenCL](https://www.khronos.org/news/press/the_khronos_group_releases_opencl_1.0_specification)|Platform, context, queue, kernel|Controlling different device capabilities and runtimes|Specification versions and optional features differ|
|[Metal](https://developer.apple.com/documentation/metal/performing-calculations-on-a-gpu)|Compute pipeline, command buffer, threadgroup|Native acceleration on Apple platforms|Resource storage modes and submission synchronization|
|[Triton](https://github.com/triton-lang/triton/blob/main/python/tutorials/03-matrix-multiplication.py)|One program processes one tensor tile|Custom deep-learning operators|Masks, strides, compilation, and shape specialization|

## Discuss portability using one vector addition
Write only n, element type, stride, permitted aliasing, and error in the shared contract. CUDA uses a global thread index, SYCL uses a work-item ID, and Metal obtains an index from the grid position. All three must handle n not being a multiple of the group size. Triton has one program compute a range of offsets and uses a mask to suppress out-of-range items.

Choose sample sizes 0, 1, 31, 32, 33, 1025, and a large array. First fix the output, then compare compile time, warm start, median elapsed time, and peak usage. Compiling only proves the front end accepted the code. If a backend is faster, check whether it silently changed the arithmetic precision.

- [ ] 🎯 Write a cross-backend test contract for vector addition #tools 🛫 2026-12-19 📅 2026-12-26 %%[parent:: aa110002]%%

---
[[00 Start Here|Home]] · [[Open Source Reading Map]] · [[Toolchain and Troubleshooting]] · [[Your First Kernel]]
