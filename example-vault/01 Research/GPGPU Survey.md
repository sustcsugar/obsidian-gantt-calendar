---
tags: [GPGPU, research]
---
# GPGPU Survey

> [!abstract] Research conclusion · Sources through 2026-12-19
> If a machine has to perform one million independent additions, the bottleneck is likely to be reading and writing three arrays once. Switch to matrix multiplication and the same numbers participate repeatedly, so the bottleneck can move to multiply-add units. **What determines the value of a GPU is how much useful work each transfer can support and whether other work can hide waiting.** This is the shortest path to understanding everything from programmable graphics to AI racks.

## 01 · Why graphics processors had an opportunity
Adjacent pixels on a screen execute similar shading steps. Graphics hardware could therefore devote more resources to batched arithmetic and data supply. Researchers packed arrays into textures, expressed an update as a shader, and used the rendered result as the next input. This path let scientific computing reuse consumer hardware, while also inheriting limits in numerical precision, write locations, and synchronization. [Owens et al., 2007 survey](https://escholarship.org/uc/item/9ns2d70c) summarizes the algorithms and obstacles of the era. [Brook, SIGGRAPH 2004](https://graphics.stanford.edu/papers/brookgpu/) exposed streams and kernels to C-style programs, showing that general-purpose computation predates CUDA.

The biggest change afterward was **who pays the mapping cost**. In the shader era, application authors managed the rendering process themselves. CUDA exposed grids, thread blocks, intra-block cooperation, and a memory hierarchy. OpenCL put cross-device submission into a standard. Today math libraries and compilers can choose some layouts for users, but sparsity, tail blocks, precision, and cross-device communication still leak through abstractions. See [[Timeline]] and [[Choosing a Programming Path]].

## 02 · From algorithm to machine
```mermaid
flowchart LR
 A[Problem and error budget] --> B[Algorithm and dependency graph]
 B --> C[Library or custom kernel]
 C --> D[Threads and registers]
 D <--> E[On-chip reuse]
 E <--> F[Device memory]
 F <--> G[Host and other devices]
```

Assigning one output to one thread is only the first step. If adjacent threads read columns across rows, access cost rises. If each thread accumulates too many outputs, register use may limit resident blocks. If work is partitioned across GPUs, each step must exchange partial results. First hand-calculate independence in [[From Pixels to Parallelism]], then read [[Memory Hierarchy]] and [[Multi-GPU and Communication]]. Those cause-and-effect claims depend on layout and resources and must be checked with counters.

**A falsifiable claim.** Suppose a vector addition is limited by device memory bandwidth. Doubling useful arithmetic per element while keeping bytes unchanged may leave elapsed time almost unchanged. If elapsed time doubles along with arithmetic, check whether the compiler eliminated computation, whether data remains resident in cache, or whether there is a long dependency chain. High memory utilization alone is not enough to conclude anything. See the derivation in [[Roofline by Hand]].

## 03 · Why matrix multiplication has stayed central
Dense linear algebra lets one small input block contribute to many outputs. Scientific simulation uses it to solve equations, and neural networks use it for linear layers. Dedicated matrix units raise throughput further and force software to schedule data movement more carefully. Attention provides a counterintuitive example. Keeping every intermediate score reduces recomputation but requires writing and reading huge matrices. The original [FlashAttention paper](https://proceedings.neurips.cc/paper/2022/hash/67d57c32e20fd0a7a302cb81d36e40d5-Abstract.html) reduces off-chip traffic with tiling and online normalization. [[Online Attention]] gives a two-step recurrence you can verify by hand.

Not every operator behaves this way. Graph traversal has a fluctuating number of active edges, sparse multiplication must also read indices, and small requests may be dominated by launch overhead. [[Application Workload Map]] breaks these problems down by access pattern, and [[End-to-End Selection]] discusses when to keep a CPU path.

## 04 · Three windows for observing the industry
|Observation target|Verifiable fact|Judgment it can support|
|---|---|---|
|[JPR 2026 Q3](https://www.jonpeddie.com/news/pc-gpu-shipments-declined-3-6-quarter-to-quarter-and-5-0-year-to-year/) estimated 72.8 million PC graphics devices, down 5% year over year|Unit demand was under pressure; cannot directly infer server demand|
|Data-center business|[NVIDIA FY27 Q3](https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-third-quarter-fiscal-2027) $107.6 billion; [AMD 2026 Q3](https://ir.amd.com/financial-information/sec-filings/content/0000002488-26-000191/amd-20260926.htm) $8.5 billion|Both grew year over year, but business boundaries and period ends differ|
|Supercomputers|[TOP500 November 2026](https://www.top500.org/lists/top500/2026/11/) El Capitan HPL of 1.809 EFLOP/s|Describes a specific whole system's result on a dense solve|

Why can the two market curves run in opposite directions? Consumer demand is counted per device, while a training system's revenue also includes interconnect and supporting hardware; prices, deployment density, and accounting periods all change. Estimating a discrete accelerator share would still require same-period, same-region, same-definition shipment or revenue figures from each participant. **This report does not derive a global GPGPU share or future compound growth rate from these figures.** Annual and quarterly source numbers are in [[Market Ledger]].

## 05 · Technology map and choices
NVIDIA places CUDA, libraries, interconnect, and systems on one platform. AMD offers HIP and ROCm; migration depends on the target chip and library coverage. Intel's SYCL path emphasizes device abstraction, while Apple Metal is suitable for practicing scheduling on an existing Mac. Public products and SDKs from domestic vendors can be confirmed; without comparably scoped reruns, they belong only on a candidate list. See [[Vendors and Supply Chain]] and [[Open Source Reading Map]].

One generation's peak only gives an upper bound. For 70 billion parameters stored in two bytes each, raw weights already occupy 140 GB. A nominal 141 GB capacity leaves almost no room to run. Four-bit compression has a theoretical size of 35 GB, but scaling factors, activations, and caches must still be added. [[Inference Capacity Planning]] calculates this separately. The aggregate memory of a large rack also cannot be treated as transparent, equal-speed local memory for one thread.

## 06 · Which conclusions still need validation
- **High confidence**: algorithms in public papers, capacities listed in vendor tables, and segment revenue in filings. Version and units still have to be retained.
- **Conditional**: predictions of arithmetic intensity and scaling efficiency. Cache hits, layout, concurrency, and precision all move the ceiling. Recheck with [[Measurement Protocol]].
- **Unanswered**: actual purchase prices, real cloud-instance queuing, long-run equal-precision behavior of domestic GPUs, and real-device speed of this vault's kernels. This vault does not claim measured GPU results.
- **Acceptance advice**: for three input sizes that matter to you, compare CPU, a mature library, and a custom kernel at the same error, concurrency, and timing boundary. Check failures and tail latency before medians. If there is no clear benefit, keep the more maintainable path.

Start doing the work with [[Learning Map]], or verify key judgments through [[Evidence and Recalculation]]. Use original papers for mechanisms, standards for interfaces, financial filings for revenue, and product pages only for nominal specifications and vendor claims. Multiple pages repeating the same number count as one source.

---
[[00 Start Here|Home]] · [[Timeline]] · [[Market Ledger]] · [[Hardware Atlas]] · [[Evidence and Recalculation]]
