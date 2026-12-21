---
tags: [GPGPU, systems]
---
# Multi-GPU and Communication

## How one training iteration is split
Data parallelism gives different samples to different devices and then aggregates gradients. Tensor parallelism splits matrices within a layer, which may create communication at every layer. Pipeline parallelism splits consecutive layers so microbatches flow through different stages. The three can be combined, often keeping communication-heavy parts inside a high-bandwidth domain. See the [Megatron large-scale training paper](https://arxiv.org/abs/2104.04473).

```mermaid
flowchart LR
 A[GPU 0 gradients] --> R[Reduce Scatter]
 B[GPU 1 gradients] --> R
 C[GPU 2 gradients] --> R
 D[GPU 3 gradients] --> R
 R --> S[Each holds one summed shard]
 S --> G[All Gather]
 G --> O[Every GPU gets the full result]
```

## Byte accounting for ring AllReduce
Suppose p equally fast participants each hold an S-byte vector. Each of the two phases has p−1 steps, and each step sends S/p bytes. Each GPU sends 2(p−1)S/p bytes and receives the same. With 8 GPUs and 1 GB of gradients per GPU, each sends 1.75 GB. At an effective one-way bandwidth of 50 GB/s, the bandwidth term alone is about 35 ms. Add 14 step-start latencies. When sends and receives overlap, do not mechanically add both twice. See the [NCCL developer guide](https://docs.nvidia.com/deeplearning/nccl/archives/nccl_235/pdf/NCCL-Developer-Guide.pdf#page=3) for collective semantics; this ring model does not guarantee that a runtime selects that algorithm.

## The ceiling on strong scaling
With fixed total work, one GPU takes 800 ms and eight GPUs ideally take 100 ms. If each round adds 35 ms of non-overlapped communication, speedup is 800/135 ≈ 5.93× and efficiency is about 74%. If 25 ms overlaps, the critical path is 110 ms. Check whether the last bucket of gradients arrives late, and inspect topology, slow GPUs, and the input pipeline. Weak scaling keeps work per GPU fixed; do not compare two experiments with different total work directly.

- [ ] 🎯 Compare ring traffic for four and eight GPUs #systems 🛫 2026-12-27 📅 2027-01-04 %%[parent:: aa110003]%%

---
[[00 Start Here|Home]] · [[Measurement Protocol]] · [[Reading Benchmarks]] · [[Capstone]]