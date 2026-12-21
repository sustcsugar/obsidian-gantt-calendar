---
tags: [GPGPU, history]
---
# Timeline

> [!note] Three distinct timelines
> Multiple processing units executing similar work, researchers borrowing graphics chips for general computation, and vendors providing general-purpose development platforms happened in different eras. Assigning GPGPU a single birthday would hide those differences.

## 1966–2004 · From parallel ideas to computation on graphics hardware
The [Computer History Museum](https://www.computerhistory.org/tdih/september/7/) records that ILLIAC IV was contracted in 1966 and ran only in 1972. It is used here to show that array-style parallelism existed long before modern GPUs; there is no evidence that it was a direct hardware ancestor of the modern GPU.

[Larsen and McAllister, SC 2001](https://www.cs.cmu.edu/afs/cs/academic/class/15869-f11/www/readings/larsen01_matmat.pdf#page=1) explored matrix multiplication on GeForce3. Two arrays were encoded as sampleable data, and the graphics process was interpreted as a numerical transformation. That proved a class of work was possible, but it did not mean graphics cards of the time could replace general numerical libraries. Try viewing each output pixel as an element of C: it only needs one row of A and one column of B. This is the historical entry point to [[Tiled Matrix Multiplication]].

[Brook, 2004](https://graphics.stanford.edu/papers/brookgpu/) went further. Users wrote kernels applied to elements of a data stream, while the runtime mapped them onto the graphics API. The abstraction saved programmers from learning rendering interfaces, but it did not erase underlying limits. For example, arbitrary threads scattering writes to the same location still require an ordering rule. The [Owens et al. survey](https://escholarship.org/uc/item/9ns2d70c) can trace earlier numerical, database, and simulation cases from this period.

## 2006–2012 · Making general computation an interface
|Date|Primary record|Change|
|---|---|---|
|November 2006|[NVIDIA's 20-year CUDA retrospective](https://blogs.nvidia.com/blog/20-years-cuda/)|Unified-shader-era hardware met a general-purpose development platform|
|2007-06-26|[CUDA 1.0 release post](https://forums.developer.nvidia.com/t/cuda-1-0-released/982)|Traceable software-release evidence, distinct from the previous year's technology announcement|
|2008-12-09|[Khronos announcement](https://www.khronos.org/news/press/the_khronos_group_releases_opencl_1.0_specification)|OpenCL 1.0 was ratified and published, establishing a cross-vendor interface contract|
|2009|[Roofline](https://escholarship.org/uc/item/5tz795vq)|Bounded achievable floating-point performance using operations and traffic|
|2012|[AlexNet paper](https://proceedings.neurips.cc/paper/2012/hash/c399862d3b9d6b76c8436e924a68c-Abstract.html)|GPU convolution implementation joined large-scale data, network design, and regularization to support image classification results|

**Historical counterfactual exercise.** With faster hardware but no programmable interface, users would still rewrite the mapping for every algorithm. With an interface but not enough parallel data, launch overhead could still exceed the benefit. AlexNet's experiment cannot attribute every accuracy change solely to the GPU.

## 2017–2026 · Dedicated matrix units return to general platforms
In 2017, [Volta and CUDA 9](https://developer.nvidia.com/blog/programming-tensor-cores-cuda-9/) let programs describe cooperative multiply-add using matrix fragments. In 2022, [Hopper](https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/) brought lower precision and Transformer Engine into hardware-software co-design. Also in 2022, [FlashAttention](https://proceedings.neurips.cc/paper/2022/hash/67d57c32e20fd0a7a302cb81d36e40d5-Abstract.html) showed that even with fast matrix multiplication, repeatedly reading and writing the attention matrix can still slow down the whole algorithm. In 2023, [FlashAttention-2](https://arxiv.org/abs/2307.08691) further redistributed work across thread groups.

The 2026 [rack specification](https://www.nvidia.com/en-in/data-center/vera-rubin-nvl72/) puts compute, memory, and interconnect in one table. The optimization target has expanded from a single shader to a multi-layer system, but the original question remains: where does the data live, who moves it, and can it be reused?

- [ ] 🎯 Distinguish CUDA announcement from release using two primary records #history 🛫 2026-12-14 📅 2026-12-20 %%[parent:: aa110001]%%

---
[[00 Start Here|Home]] · [[From Pixels to Parallelism]] · [[Hardware Atlas]] · [[Reading Papers Closely]]
