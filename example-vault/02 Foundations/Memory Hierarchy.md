---
tags: [GPGPU, foundations]
---
# Memory Hierarchy

![[Address Sectors.svg]]

## A journey along an array
```mermaid
flowchart LR
 H[Host memory] <-->|Copy or map| D[Device memory]
 D <--> L[L2]
 L <--> C[On-chip cache]
 C --> R[Registers]
 R <--> S[Shared memory within a block]
 R --> F[Multiply-add]
 F --> R
```
This is a data-reuse sketch. Some architectures have direct asynchronous copy paths, and unified-memory migration may happen implicitly. Registers usually hold thread-private accumulators; shared memory lets threads in the same block exchange data; caches are managed by hardware; global memory can be addressed across blocks. If local variables spill to local memory, their physical cost may sit in the device memory hierarchy.

## An address diagram beats slogans
Assume 32 active threads read FP32, each sector is 32 B, the start is aligned, and caches are ignored. The table below counts only **sectors covered by one read instruction**; it does not predict actual DRAM transactions.
|Thread i address|Useful bytes|Sectors covered|Useful fraction|
|---|---:|---:|---:|
|4i|128|4|100%|
|4i + 4|128|5|80%|
|32i|128|32|12.5%|

Why does an offset of one element add a sector? The last value starts at byte 128. A neighboring warp may use the same edge sector again, so measured bandwidth will not necessarily drop to 80%. See [coalesced access and shared memory in the best-practices guide](https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/).

## Why transposes often add a column
Assume 32 banks of 4 B each, indexed by word address modulo 32. A two-dimensional FP32 shared array stored row-major is read down a fixed column c; row i maps to bank (32i+c) mod 32, so all threads read different words from the same bank. Changing to 33 columns gives (i+c) mod 32 and spreads the accesses. Broadcast of the same word, vector accesses, and other hardware modes need separate analysis.

**A reproducible experiment**: implement direct transpose, a 32×32 shared-memory tile, and a 32×33 padded tile. Keep input and output sizes fixed, test boundaries at 1024, 1025, and 4093, and verify element by element that transposing twice restores the original matrix. Compare shared-memory conflicts and global traffic. If there is no improvement, first check whether the bottleneck is already global writes.

- [ ] 🎯 Hand-calculate sector coverage for a 4-byte offset #memory 🛫 2026-12-17 📅 2026-12-22 %%[parent:: aa110001]%%

---
[[00 Start Here|Home]] · [[Memory Budget]] · [[Tiled Matrix Multiplication]] · [[Roofline by Hand]]
