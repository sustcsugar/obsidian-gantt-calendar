---
tags: [GPGPU, research]
---
# Reading Benchmarks

## Why the same machine has two scores
In the [November 2026 TOP500 list and notes](https://www.top500.org/lists/top500/2026/11/), Shenzhen LineShine reports HPL of about 2.198 EFLOP/s and HPCG of 22.00 PFLOP/s. El Capitan uses MI300A, with HPL of 1.809 EFLOP/s and HPCG of 17.41 PFLOP/s. Aurora reports HPL of 1.012 EFLOP/s.

First normalize the units. El Capitan's two numbers are 1,809 and 17.41 PFLOP/s, a difference of about 104×. HPL spends much of its dense linear-system solve in matrix operations. HPCG includes sparse access, neighborhood communication, and synchronization. The ratio reflects differences in both benchmark definitions and workloads; it does not mean the hardware achieves only 0.96%, nor is it a speed ratio between two systems. The list is a set of voluntarily submitted whole-system samples, not sales statistics.

## Which AI result should you cite?
[MLPerf Training](https://mlcommons.org/benchmarks/training/) measures the time needed to reach a target quality. The [November 2026 v6.1 announcement](https://mlcommons.org/2026/11/mlperf-training-v6-1-results/) is the training-version anchor for this report. When filtering, first lock the version, model, dataset, quality target, and division, then check accelerator count, software stack, and availability. Inference cares about request latency and throughput and cannot reuse training rankings directly.

|Hypothetical result|Nodes|Time to reach the same quality|Node-hours|
|---|---:|---:|---:|
|A|8|60 minutes|8|
|B|16|40 minutes|10|

B is 1.5× faster but uses 25% more node-hours. If the deadline is strictly 45 minutes, only B qualifies. If nodes share the same unit price and there is no delivery pressure, A is cheaper. A real bill should also include data loading and failed reruns.

> [!question]- If a marketing page only says "3× faster", what should you ask?
> The baseline version and device; batch size, input distribution, precision, and quality; whether warm-up, transfer, and queuing are included; sample count, tail latency, and failure rate. If any are missing, record it only as a vendor claim.

- [ ] 🎯 Separate node-hours from completion time #industry 📅 2026-12-27 %%[parent:: aa110003]%%

---
[[00 Start Here|Home]] · [[Market Ledger]] · [[Measurement Protocol]] · [[Reading Papers Closely]]
