---
tags: [GPGPU, beginner]
---
# From Pixels to Parallelism

## A tiny 4 × 4 image
Add 10 to every grayscale value and clamp anything above 255. Pixel (2,3) does not need to know the output of (2,2). You can give 16 workers one cell each, or four workers one row each. Those workers are logical threads; the machine may schedule them in batches. **Parallelism is the overlap a problem allows; throughput is the number of results the machine actually delivers per second.**

```mermaid
flowchart LR
 A[Input 12  180  250  0] --> B[Four independent adds and clamps]
 B --> C[Output 22  190  255  10]
 C --> D[Find the maximum]
 D --> E[Compare each pair]
 E --> F[Compare again to get 255]
```

Switch to finding the maximum and four workers cannot write the same cell without coordination. Compare 22 with 190 and 255 with 10, then compare the two winners. The work is three comparisons and the dependency depth is two. For 1024 numbers, a binary tree needs 1023 comparisons and 10 levels. This is the entry point to [[Reduction and Scan]].

## What CPUs and GPUs trade
When a request must follow a chain of pointers to find the next address, the next read depends on the previous result. Large caches, branch prediction, and out-of-order execution help a CPU hide part of the wait. GPUs more often fill gaps with other ready thread groups. If there are a million independent chains at once, a problem that looked unsuitable may suddenly have useful concurrency. Address clustering and branch similarity still matter.

The [CUDA programming model](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/programming-model.html) calls one batched invocation a kernel launch. The host submits work and the device executes it. Launches cost time: if transfer-in, launch, and transfer-out each take 5, 2, and 5 ms while the CPU needs only 8 ms, even an infinitely fast kernel cannot win. Keeping ten operations on the device and transferring in and out once gives a reason to compare again. These numbers are assumptions.

> [!question]- Exercise · Replace grayscale with the average of three neighbors. Can you overwrite the input directly?
> Not safely. One thread may read a neighbor's newly written value. Keep a read-only input and a separate output, then swap buffers. A barrier inside one thread block cannot protect the boundary of another block.

- [ ] 🎯 Draw the maximum-comparison tree for 8 pixels #beginner 🛫 2026-12-15 📅 2026-12-19 %%[parent:: aa110001]%%

---
[[00 Start Here|Home]] · [[Execution Model]] · [[Scheduling and Branching]] · [[End-to-End Selection]]
