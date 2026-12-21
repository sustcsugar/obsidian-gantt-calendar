---
tags: [GPGPU, decision]
---
# End-to-End Selection

## A constrained procurement discussion
A team runs 1,000 small jobs per day. The CPU version takes 40 ms per job; the GPU kernel takes only 2 ms, but preparation takes 10 ms, copying takes 24 ms, and queuing takes 8 ms. The example serial total is 44 ms, already slower than the CPU. If 10 jobs can be combined, assume 12 ms total preparation, 80 ms copying, 16 ms compute, and 10 ms queuing: 11.8 ms per job. Requests waiting to form a batch might still exceed a 100 ms latency ceiling.

Ask whether users care about one request's wait or the daily total, then decide what to optimize. All numbers here are hypothetical and cannot replace a bill or a real request trace.

## Four candidates
|Candidate|Validate first|When to reject it|
|---|---|---|
|Keep multi-core CPU|Vectorization, parallel libraries, cache locality|Same-precision throughput is insufficient even with enough concurrency|
|Call an existing GPU library|End-to-end cost, residency, batching|Transfer cost cannot be amortized|
|Write or fuse a custom kernel|Hotspot share, removable bytes|Gain is smaller than maintenance and regression cost|
|Multi-GPU or specialized accelerator|Capacity, available operators, interconnect|Collective communication or unsupported fallbacks dominate|

## A decision memo you can fill in
State the p95 target, quality floor, daily request volume, budget, and platform. Keep the current implementation as a baseline. List migration person-days, unit price, effective utilization, power, and maintenance for each option. If a migration costs 60,000 and saves 0.2 per qualified job, it needs at least 300,000 jobs to break even, before the time value of money. Halve utilization and calculate a worst case. Measure p95 with [[Measurement Protocol]] and identify vendor conventions with [[Market Ledger]].

- [ ] 🎯 Write one page on the strongest case for keeping the CPU #decision 🛫 2027-01-02 📅 2027-01-07 %%[parent:: aa110003]%%

---
[[00 Start Here|Home]] · [[Market Ledger]] · [[Reading Benchmarks]] · [[Capstone]]