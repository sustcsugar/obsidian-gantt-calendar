---
tags: [GPGPU, foundations]
---
# Synchronization and Correctness

## A seemingly harmless early exit
The final block has only some valid outputs. Someone adds `if (row>=M || col>=N) return;` at the start of shared-memory matrix multiplication. The remaining threads still need to read A or B loaded by threads that exited. Even if the program does not hang, required input may be lost. Handle input coordinates separately, write zero for out-of-range positions, let all collaborators pass the same synchronization points, and check output bounds only at the final writeback.

```mermaid
sequenceDiagram
 participant A as Thread A
 participant B as Thread B
 A->>A: Load tile t
 B->>B: Load tile t or pad with zero
 A->>B: Whole block finished loading
 B->>A: Shared tile is readable
 A->>A: Compute partial sum
 B->>B: Compute partial sum
 A->>B: All consumers finished reading
 B->>B: Safe to overwrite with next tile
```

Arrows express stage conditions, not two point-to-point messages implementing a barrier. The first barrier prevents reading unfinished data; the second prevents fast threads from overwriting an old tile that slow threads still need. See [CUDA's hierarchy and cooperation model](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/programming-model.html).

## The division of labor among three mechanisms
- Atomic add orders multiple updates to the same address, but it cannot replace a producer-consumer protocol for other addresses. The order of floating-point atomic accumulation can still vary.
- A memory fence constrains access order; it does not make all threads arrive at one location. An intra-block barrier also does not wait for other ordinary blocks.
- Consecutive kernels in the same stream can form a global phase boundary; events establish dependencies across streams. Do not let an already-resident block busy-wait for another block that may not have been scheduled.

## How to check
First make the smallest matrix fail, then consult the [Compute Sanitizer documentation](https://docs.nvidia.com/compute-sanitizer/ComputeSanitizer/) and use memcheck for out-of-bounds access, racecheck for shared-memory risks, and synccheck for synchronization misuse. A clean tool run still needs CPU comparison, non-whole-tile sizes, and repeated runs. Never report instrumented time as performance.

- [ ] 🎯 Draw the missing input caused by early exit #validation 📅 2026-12-21 %%[parent:: aa110002]%%

---
[[00 Start Here|Home]] · [[Boundary Validation]] · [[Reduction and Scan]] · [[Measurement Protocol]]
