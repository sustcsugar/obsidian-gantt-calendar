---
tags: [GPGPU, performance]
---
# Roofline by Hand

> [!abstract] Count traffic at whichever memory boundary you use, with that boundary's bandwidth.
> The model comes from [Williams, Waterman, and Patterson, 2009](https://escholarship.org/uc/item/5tz795vq). The figure below uses a hypothetical machine; every number can be recalculated on paper.

Let P be the compute ceiling at one precision, B the sustained bandwidth, and I the number of floating-point operations divided by bytes crossing the chosen boundary. The achievable throughput upper bound is **min(P, B × I)**. Set P = 12 TFLOP/s and B = 600 GB/s = 0.6 TB/s; the ridge point is 20 FLOP/B.

```mermaid
xychart-beta
 title "Hypothetical machine performance ceiling (linear axes)"
 x-axis "FLOP/B" [0,5,10,15,20,25,30,35,40]
 y-axis "TFLOP/s" 0 --> 13
 line [0,3,6,9,12,12,12,12,12]
```

|Operator and assumption|Intensity FLOP/B|Bandwidth ceiling|Then apply compute ceiling|
|---|---:|---:|---:|
|Vector add, two reads and one FP32 write|1/12|0.05|0.05 TFLOP/s|
|Order-16 tile, ignoring amortized writeback|4|2.4|2.4 TFLOP/s|
|Order-1024 square matrix, ideal one read/write each|about 170.67|102.4|12 TFLOP/s|

**Why do the two matrix-multiplication entries differ?** A T×T output tile working along K needs to load 2T² FP32 elements and produces about 2T³ operations, giving about T/4. If the entire order-N problem is imagined with each of A and B read once and C written once, then 2N³/(12N²) = N/6. The first is a tile-load model; the second is ideal total traffic. Cache reuse means both estimates will differ from counters.

## Counterexamples and sensitivity
If sustained bandwidth is only 400 GB/s, the ridge point moves to 30 and vector-add throughput falls to 33.3 GFLOP/s. Raising peak compute does not raise that slanted line. If a point lies below both lines, check parallelism, dependencies, synchronization, tail waves, and measurement boundaries. If a point lies above the roof, first check whether the bytes are logical or actual DRAM bytes, whether FMA is counted as two operations, and whether a sparse peak was mixed in. See also [ROCm's hierarchical analysis example](https://rocm.docs.amd.com/projects/rocprofiler-compute/en/develop/conceptual/rdna/roofline.html).

- [ ] 🎯 Recompute the ridge point when bandwidth drops from 600 to 400 #performance 🛫 2026-12-18 📅 2026-12-23 %%[parent:: aa110001]%%

---
[[00 Start Here|Home]] · [[Memory Budget]] · [[Measurement Protocol]] · [[Tiled Matrix Multiplication]]
