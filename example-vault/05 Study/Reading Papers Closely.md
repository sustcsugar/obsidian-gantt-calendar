---
tags: [GPGPU, paper]
---
# Reading Papers Closely

## Bring one counterexample to every paper
Read the experiment table headers and method diagram before the abstract. Record inputs, hardware, comparisons, and the key variable. Return to the conclusion last and remove every qualified extrapolation that the experiment does not support.

|Work|What the authors changed|If I were a reviewer|
|---|---|---|
|[Larsen 2001](https://www.cs.cmu.edu/afs/cs/academic/class/15869-f11/www/readings/larsen01_matmat.pdf#page=1)|Used graphics hardware for numerical matrix work|For high precision, is the original representation sufficient?|
|[Brook 2004](https://graphics.stanford.edu/papers/brookgpu/)|Provided language abstractions with streams and kernels|Which write patterns cannot be expressed?|
|[Roofline 2009](https://escholarship.org/uc/item/5tz795vq)|Placed compute and traffic on one upper-bound plot|If the point comes from L2, is a DRAM roof appropriate?|
|[AlexNet 2012](https://proceedings.neurips.cc/paper/2012/hash/c399862d3b9d6b76c8436e924a68c-Abstract.html)|Combined large-scale image classification with GPU convolutions and other techniques|Which ablations are needed to separate hardware and algorithm contributions?|
|[Megatron 2021](https://arxiv.org/abs/2104.04473)|Combined data, tensor, and pipeline parallelism|With a slower network, which split fails first?|
|[FlashAttention 2022](https://proceedings.neurips.cc/paper/2022/hash/67d57c32e20fd0a7a302cb81d36e40d5-Abstract.html)|Reduced off-chip reads and writes through tiling|For short sequences, could scheduling cost outweigh the gain?|
|[FlashAttention-2 2023](https://arxiv.org/abs/2307.08691)|Split parallel work further and reduced non-matrix computation|Can it be compared under the same data layout and head dimension?|
|[PagedAttention 2023](https://arxiv.org/abs/2309.06180)|Managed waste and sharing in dynamic KV caches|How much remains when all requests have the same length?|

## A sample review comment
"Paging made the service 2–4× faster" omits three constraints. The original abstract reports a throughput improvement over its chosen baseline at matching latency; the model and request-length distribution determine memory utilization; if the application is already compute-bound, freeing capacity need not yield a proportional gain.

**Smallest counterexample**: Fix the GPU count, weights, and sampling parameters. Compare constant-length and long-tail lengths, and record tokens per second, p95, concurrent requests, allocated bytes, and actually used bytes separately. If only the long-tail distribution benefits, narrow the claim to that workload. Fix or save the request trace across repeated runs.

- [ ] 🎯 Rewrite a performance claim in a paper abstract using one counterexample #paper 📅 2027-01-06 %%[parent:: aa110003]%%

---
[[00 Start Here|Home]] · [[Timeline]] · [[Online Attention]] · [[Multi-GPU and Communication]] · [[Capstone]]