---
tags: [GPGPU, foundations]
---
# Scheduling and Branching

## Separate logical coordinates from physical execution
In CUDA, a grid consists of multiple blocks. An ordinary block receives the resources it needs to reside on one SM, and threads inside it are grouped into warps of 32. Different blocks have no dependable scheduling order. HIP offers a similar grid abstraction, but wavefront width must be checked for the target architecture; do not hard-code masks and widths when porting. See [CUDA](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/programming-model.html) and [HIP](https://rocm.docs.amd.com/projects/HIP/en/latest/understand/programming_model.html).

|What the program sees|Resource constraint|Common misreading|
|---|---|---|
|Thread|Registers and private state|Thread ID equals physical core ID|
|Block|Shared memory and intra-block synchronization|Fewer blocks than SMs always means faster|
|Warp|Active lanes and dispatchable instructions|Residency means work every cycle|
|Grid|Total blocks and tail wave|Enough data always fills the device|

## A residency budget
Imagine an SM with 65,536 32-bit registers, 64 KiB allocatable shared memory, a limit of 2,048 threads, and 16 block slots. Each block has 256 threads, 64 registers per thread, and 24 KiB shared memory. The four limits give 4, 2, 8, and 16 blocks; the minimum is 2. So 512 threads are resident, or 25% of the thread limit. Real allocation also includes granularity and reserved amounts. Reducing registers to 32 is still limited by shared memory and may cause spilling.

## A divergence budget
Suppose the first half of a warp executes six instructions and the second half executes two. If the two mutually exclusive paths run under masks, ignoring control overhead, the useful lane fraction is (16×6+16×2)/(32×8) = 50%. This is a simplified model of one warp. If conditions agree within each warp but differ across warps, path divergence can decrease, yet tail-wave imbalance can increase. Evaluate sorting and scatter costs before regrouping.

> [!tip] Order of observation
> Count work blocks first, then active and dispatchable warps, and finally distinguish data waits, barriers, and execution-pipeline congestion. Use [Nsight Compute](https://docs.nvidia.com/nsight-compute/NsightCompute/index.html) to compare resources and time for two configurations of the same kernel. Occupancy is a diagnostic signal, not an optimization target.

- [ ] 🎯 Recalculate the residency limit after reducing shared memory to 16 KiB #architecture 🛫 2026-12-16 📅 2026-12-21 %%[parent:: aa110001]%%

---
[[00 Start Here|Home]] · [[Execution Model]] · [[Memory Hierarchy]] · [[Synchronization and Correctness]]
