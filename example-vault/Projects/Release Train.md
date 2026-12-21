# Release Train

The goal is to deliver an explainable FP32 matrix-multiplication kernel. Fix the reference result first, then iterate on the memory-access strategy. Arrows show reading order; parent-child links only show ownership and do not automatically delay successors.

- [/] 🎯 Deliver the streaming compute kernel #project 🔺 ➕ 2026-12-05 🛫 2026-12-08 ⏳ 2026-12-19 📅 2027-01-08 %%[tid:: aaaabbbb]%%
- [x] 🎯 Freeze the row-major interface #project 📅 2026-12-09 ✅ 2026-12-09
- [ ] 🎯 Review public samples and licenses #release 🛫 2026-12-28 📅 2027-01-04
- [ ] 🎯 Demo-day sign-off #release 🔺 📅 2027-01-08

| Work package| Exit condition|
| --- | --- |
| [[Execution Model]]| Extra threads never go out of bounds|
| [[Tiled Matrix Multiplication]]| Tail tiles are zero-padded and barrier paths agree|
| [[Boundary Validation]]| Compare with a CPU double-precision reference and keep failing inputs|
| [[Performance Retrospective]]| Report kernel and end-to-end time separately|

If results differ, use an identity matrix first to isolate layout problems. If only non-multiple tile sizes fail, check the final K-dimension load first.