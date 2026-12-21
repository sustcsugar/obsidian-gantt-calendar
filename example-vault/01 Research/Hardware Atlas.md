---
tags: [GPGPU, industry]
---
# Hardware Atlas

![[Memory Comparison.svg]]

## Read the units before choosing a device
The table below lists single-device configurations from product pages. Capacity limits what data can fit; bandwidth constrains bytes moved per second. Neither predicts achievable model speed. A dash means the item is not compared here.

|Device|Positioning|Nominal memory|Peak local bandwidth|
|---|---|---:|---:|
|[GeForce RTX 5090](https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5090/)|Desktop development|32 GB GDDR7|—|
|[Intel Data Center GPU Max 1550](https://www.intel.com/content/www/us/en/products/sku/232873/intel-data-center-gpu-max-1550/specifications.html)|Scientific computing|128 GB|—|
|[NVIDIA H200](https://www.nvidia.com/en-us/data-center/h200/)|Hopper accelerator|141 GB HBM3e|4.8 TB/s|
|[AMD MI300X](https://www.amd.com/en/products/accelerators/instinct/mi300/mi300x.html)|CDNA 3|192 GB HBM3|5.3 TB/s|
|[AMD MI355X](https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html)|CDNA 4|288 GB HBM3E|8 TB/s|

**Hand-calculate one full read.** For a contiguous 96 GB array, the ideal time lower bounds are 96/4800 = 20 ms, 96/5300 ≈ 18.1 ms, and 96/8000 = 12 ms. Writing an equal-sized result doubles logical traffic. If the read comes from cache, the original assumption does not hold. Host transfer, loading, queuing, and computation are not included.

## The unit trap in boxes and racks
The [DGX B200](https://www.nvidia.com/en-gb/data-center/dgx-b200/) lists 1,440 GB of GPU memory and 64 TB/s aggregate HBM bandwidth. If a small operator runs on only one GPU, it cannot use the whole-system total. The [Vera Rubin NVL72 specification](https://www.nvidia.com/en-in/data-center/vera-rubin-nvl72/) lists rack, module, and GPU figures separately: 288 GB HBM4 and 19.2 TB/s per GPU, and 20.7 TB and about 1,400 TB/s per rack. 72 × 288 GB = 20.736 TB; capacities can be added, but access time depends on partitioning.

[NVIDIA's quarterly report](https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-third-quarter-fiscal-2027) states that Rubin systems have shipped. That only says the vendor reported deliveries; it does not imply availability in every region, transaction prices, or cloud availability. For AMD's later roadmap, see the [MI455X product page](https://www.amd.com/en/products/accelerators/instinct/mi400/mi455x.html). Before purchasing, separately check regional system availability, cooling, and supported software versions.

## Specification checklist
For the same model, check form factor, power limit, precision, whether sparsity is enabled, accumulation type, and scale. If two peak figures differ by exactly 2×, first check whether multiply-add is counted as two operations and whether structured sparsity is enabled. For double-precision simulation, ask about the FP64 path first; for generative models, ask how many concurrent requests fit at the target latency.

- [ ] 🎯 Add an equal-sized writeback to the 96 GB scan #selection [due:: 2026-12-23]

---
[[00 Start Here|Home]] · [[Inference Capacity Planning]] · [[Vendors and Supply Chain]] · [[Reading Benchmarks]]
