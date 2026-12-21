# Memory Budget

Look at vector addition from [[Execution Model]]. Contiguous threads reading contiguous FP32 elements usually benefit from coalescing. When the index becomes a strided address, enlarge the allocation and keep useful work fixed. Cache, alignment, and reuse all change the actual transaction count. See [CUDA global memory access](https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html#coalesced-access-to-global-memory).

| Teaching case| Derivation|
| --- | --- |
| One million elements| Two reads and one write: 12 MB logical traffic|
| Assume 0.1 ms| 12,000,000 B ÷ 0.0001 s = 120 GB/s|
| Arithmetic intensity| One addition per element: about 0.083 FLOP/B|

This is a logical-bandwidth estimate, not a device measurement or DRAM throughput. Host-device transfers are separate. See [[Performance Retrospective]].

- [ ] 🎯 #memory Plot stride versus effective bandwidth [start:: 2026-12-19 13:30] [due:: 2026-12-19 15:00]
- [ ] 🎯 Compare bandwidth with a one-element offset #memory [priority:: low] [scheduled:: 2026-12-20]
- [ ] 🎯 Separate read and write bytes #performance ⏳ 2026-12-22
- [ ] 🎯 Draw a cache-hit diagram #teaching