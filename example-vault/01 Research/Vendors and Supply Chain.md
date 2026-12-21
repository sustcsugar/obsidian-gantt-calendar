---
tags: [GPGPU, industry]
---
# Vendors and Supply Chain

## First determine which layer you are comparing
```mermaid
flowchart TB
 A[Algorithms and applications] --> B[Frameworks, compilers, math libraries]
 B --> C[Runtimes, drivers, communication libraries]
 C --> D[GPU compute chips]
 H[High-bandwidth memory] --> E[Packaging and boards]
 D --> E
 E --> F[Servers and in-node interconnect]
 F --> G[Racks, networking, power, and cooling]
```

When memory capacity is the bottleneck, making the compute chip faster does not help. Packaging has to connect compute and memory, while the complete system also needs power, cooling, and interconnect. A purchasing order should therefore list available models, software versions, maintainable lifetime, and system-level constraints together. The table below selects representatives by use case; it is not a sales ranking.

|Participant|Verifiable path|Questions to ask during validation|
|---|---|---|
|NVIDIA|[Hopper](https://www.nvidia.com/en-us/data-center/h200/), [Blackwell systems](https://www.nvidia.com/en-gb/data-center/dgx-b200/), [Rubin racks](https://www.nvidia.com/en-in/data-center/vera-rubin-nvl72/), and CUDA|Which shapes do existing libraries cover, and where is the loss from one GPU to many?|
|AMD|[Instinct](https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html) and [HIP](https://rocm.docs.amd.com/projects/HIP/en/latest/understand/programming_model.html). A 2026 Q3 [announcement](https://ir.amd.com/news-events/press-releases/detail/1303/amd-reports-third-quarter-2026-financial-results) mentions the MI450 series launch|Do the target drivers and frameworks support the required sparsity, low precision, and communication paths?|
|Intel|[Max 1550](https://www.intel.com/content/www/us/en/products/sku/232873/intel-data-center-gpu-max-1550/specifications.html) and the [SYCL hierarchy in oneAPI](https://www.intel.com/content/www/us/en/docs/oneapi/programming-guide/2024-0/thread-hierarchy.html)|Do subgroup width, local memory, and numerical libraries match?|
|Apple|[Metal compute sample](https://developer.apple.com/documentation/metal/performing-calculations-on-a-gpu)|How does an existing Mac submit work and wait for completion, and is a discrete accelerator really necessary?|
|Moore Threads|[MTT S4000](https://en.mthreads.com/product/S4000), [MUSA SDK](https://www.mthreads.com/product/MUSASDK)|Are the target operators natively supported, and what are the error and performance after migration?|
|Iluvatar CoreX|[Tiangai 100 application cases](https://www.iluvatar.com/app)|Do the cases disclose batch size, resolution, and precision, and can they be reproduced?|

A vendor case study can prove that the path has been demonstrated publicly; it cannot prove that every model can migrate. At minimum, split the acceptance sheet into five gates: compiles, correct result, stable on one GPU, scales across a cluster, and maintainable in production. Include engineering time and downtime risk in [[End-to-End Selection]] when replacing a system.

## A constraint that is often forgotten
Suppose eight GPUs each draw a sustained 700 W, so the devices alone need 5.6 kW. At 4,000 utilization hours per year, that is 22,400 kWh. This budget excludes idle time, CPUs, networking, and cooling. In practice, integrate the rack power meter rather than treating rated power as actual energy per second. Dividing total energy by qualified jobs is more suitable for operational comparison than peak operations per watt.

---
[[00 Start Here|Home]] · [[Market Ledger]] · [[Choosing a Programming Path]] · [[End-to-End Selection]]
