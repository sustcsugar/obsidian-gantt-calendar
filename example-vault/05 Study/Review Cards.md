---
tags: [GPGPU, review]
---
# Review Cards

Say the answer aloud first, then expand the hint. Write every missed question into today's daily note and retry it after one day, one week, and four weeks. You pass only when you can explain it with a different example.

> [!question]- 1,025 elements, 256 threads per block: why can't you launch only four blocks?
> Four blocks contain only 1,024 threads. The remaining 255 threads in the fifth block must mask out-of-bounds work. If there is synchronization, they cannot skip it arbitrarily. Return to [[Your First Kernel]].

> [!question]- Shared memory drops from 24 KiB to 16 KiB. How does the residency limit change for the example SM?
> The shared-memory limit rises from 2 blocks to 4 blocks, and registers also allow 4 blocks, so the result is 4 blocks and 50% theoretical occupancy. This does not guarantee a speedup. See [[Scheduling and Branching]].

> [!question]- Why might one offset read 25% more sectors without taking 25% more time?
> The next group of threads may reuse the edge sector, and other work may hide part of the latency. See [[Memory Hierarchy]].

> [!question]- Can a max reduction over all negative numbers pad the tail with zero?
> No: zero would dominate every negative number. Use the minimum value for the data type or a validity flag. See [[Reduction and Scan]].

> [!question]- Under what conditions can a 12 TFLOP/s machine give only a 50 GFLOP/s ceiling for vector addition?
> Assume sustained 600 GB/s, with two reads and one write per FP32 result crossing the same boundary: 600÷12 = 50. See [[Roofline by Hand]].

> [!question]- With 8 GPUs and 1 GB of gradients per GPU, how much does each GPU send in a ring algorithm?
> Each of two phases takes seven steps and sends one eighth per step, for 1.75 GB total. Receives are counted separately. See [[Multi-GPU and Communication]].

> [!question]- If KV heads increase from 8 to 32, what is the example cache for 8,192 tokens?
> With everything else fixed, it grows from 1 GiB to 4 GiB. See [[Inference Capacity Planning]].

> [!question]- Why can't you divide two companies' financial reports to obtain GPU market share?
> The products, periods, and reported entities differ, and other vendors are missing. See [[Market Ledger]].

---
[[00 Start Here|Home]] · [[Learning Map]] · [[Glossary]] · [[Capstone]]