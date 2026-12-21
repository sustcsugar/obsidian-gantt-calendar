---
tags: [GPGPU, curriculum]
---
# Learning Map

> [!info] Twelve weeks is a suggested pace; assess ability through work
> If you are starting from zero, first practice Python lists, loops, and indexing, then learn C++ arrays and pointers. Without a GPU you can still do paper-and-pencil budgets, CPU cross-checks, and paper reviews. Real-device performance and cross-platform conclusions require separate experiments.

## An executable syllabus
|Week|Read and do|Exit criteria|
| --- | --- | --- |
|01|[[Timeline]], [[From Pixels to Parallelism]]|Draw a dependency graph for independent operations and reduction|
|02|[[Experiments Without a GPU]], [[Execution Model]]|Compute the last thread's coordinate and create the first failing sample|
|03|[[Your First Kernel]], [[Synchronization and Correctness]]|Explain whether an error appears at submission or while waiting|
|04|[[Scheduling and Branching]], [[Memory Hierarchy]]|Hand-calculate the residency limit and sector count|
|05|[[Reduction and Scan]], [[Numerical Precision]]|Stably compact an array and write an error contract|
|06|[[Tiled Matrix Multiplication]], [[Library Baselines and Layouts]]|Verify every output value for a non-square matrix|
|07|[[Memory Budget]], [[Roofline by Hand]]|Predict different bottlenecks for two kernels|
|08|[[Toolchain and Troubleshooting]], [[Measurement Protocol]]|Submit a timeline and a raw sample table|
|09|[[Online Attention]], [[Inference Capacity Planning]]|Derive normalization and calculate the cache for one request|
|10|[[Multi-GPU and Communication]], [[Reading Benchmarks]]|Distinguish strong and weak scaling, elapsed time, and node-hours|
|11|[[Choosing a Programming Path]], [[Open Source Reading Map]]|Try another backend or provide the smallest counterexample that prevents migration|
|12|[[Reading Papers Closely]], [[End-to-End Selection]]|Cross-review a classmate's report and propose an experiment that could change its conclusion|

## Semester project
The schedule below treats 2026-12-19 as the demo day. The core work for the first weeks is compressed into a demo sprint; stretch it according to the table above when studying for real. Tasks in other notes roll up here through parent IDs.

- [/] 🎯 From pixels to compute systems #curriculum 🔺 🛫 2026-12-12 📅 2027-03-12 %%[tid:: aa110000]%%
- [/] 🎯 Build parallel intuition #intro 🛫 2026-12-14 📅 2026-12-23 %%[tid:: aa110001]%%
- [ ] 🎯 Deliver repeatable experiments #engineering 🛫 2026-12-19 📅 2027-01-01 %%[tid:: aa110002]%%
- [ ] 🎯 Review systems and papers #research 🛫 2026-12-24 📅 2027-01-09 %%[tid:: aa110003]%%
- [ ] 🎯 Friday retrospective on a claim overturned by an experiment #review 🔁 every week on Friday 📅 2026-12-25

## Staying oriented
If a term blocks you, return to [[Glossary]]. If a result blocks you, start with [[Boundary Validation]]. If speed blocks you, read [[Performance Retrospective]] first. Copy [[Experiment Log Template]] each week and write down one claim you still do not believe in a sentence. Research-level skill requires multiple real projects and peer review; finishing the reading only proves that you read it.

---
[[00 Start Here|Home]] · [[Books and Courses]] · [[Review Cards]] · [[Capstone]]
