---
tags: [GPGPU, application]
---
# Application Workload Map

## Replace the industry name with a data-access pattern
|Workload|Unit of parallelism|Common limit|First comparison|
|---|---|---|---|
|Image filtering|Pixel or small tile|Overlapping neighborhood reads|Direct reads vs. shared halo|
|Fluid finite differences|Grid point|Boundary exchange, time-step dependency|Single-step vs. multi-step reuse|
|Molecular simulation|Particle pair|Variable neighbor counts, force reduction|Bucketing by neighbor count|
|Graph traversal|Active vertex or edge|Random reads/writes and load imbalance|Vertex-parallel vs. edge-parallel|
|Linear algebra|Matrix output tile|Precision and layout|Library vs. custom kernel|
|Recommendation retrieval|Candidate vector|Embedding-table traffic and top-k|Batched vs. one-by-one queries|

This is a hypothesis table for choosing an experiment direction. For early application categories, see the [Owens survey](https://escholarship.org/uc/item/9ns2d70c); for counterexamples in modern systems, see [[Reading Benchmarks]].

## Case one: two-dimensional five-point stencil
Each interior point reads its center and four neighbors and writes a value for the next time step. A direct implementation needs five logical reads. Producing 16×16 outputs from one 18×18 block with a border requires reading 324 values to produce 256 results, or about 1.27 input loads per output; the four corners may be unused. Caches may already capture reuse, and adding two barriers may cost more than the saved logical reads.

## Case two: sparse matrix-vector multiplication
CSR stores the nonzeros of each row contiguously, uses row pointers to locate a range, and uses column indices to look up the vector. Suppose each nonzero has an FP32 value and a 32-bit index, plus one uncached vector read: 12 B per multiply-add, about 1/6 FLOP/B, before row pointers and output. Assigning one thread to each row is badly imbalanced when one very long row coexists with many short rows. Plot the row-length histogram before deciding whether to split rows for reduction.

> [!question]- Why not turn every problem into a dense matrix?
> A regular layout may buy better library support, but zero elements still consume memory and computation. Measure the crossover on a real sparse distribution and include format-conversion time.

- [ ] 🎯 Derive halo traffic for a 32-wide output tile #application 📅 2027-01-03 %%[parent:: aa110003]%%

---
[[00 Start Here|Home]] · [[Reduction and Scan]] · [[Online Attention]] · [[End-to-End Selection]]