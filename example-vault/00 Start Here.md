---
tags: [GPGPU, navigation]
---
# 00 Start Here

![[Compute Map.svg]]

> [!abstract] Flow Lab / From one pixel to a compute cluster
> Why can a single graphics card both draw images and train models? Start with that question. Along the way you will run a small experiment, read a chip specification sheet, and write a performance report for your own application that can be disproved.

|Time available today|Start here|What you will take away|
|---|---|---|
|10 minutes|[[From Pixels to Parallelism]] → [[Experiments Without a GPU]]|Compute your first matrix tile and find the deliberately omitted tail block|
|30 minutes|[[GPGPU Survey]] → [[Timeline]]|Separate research prototypes, platform releases, and commercial products|
|One afternoon|[[Hardware Atlas]] → [[Market Ledger]] → [[Evidence and Recalculation]]|Recalculate a number from the news and explain what it does not prove|
|One semester|[[Learning Map]] → [[Capstone]]|Move from a small program to a repeatable experiment and defense|

## Knowledge map
```mermaid
flowchart LR
 A[History of graphics computing] --> B[Parallel execution]
 B --> C[Threads and memory]
 C --> D[Matrix multiplication lab]
 D --> E[Performance models]
 E --> F[Attention and inference]
 E --> G[Multi-GPU and supercomputing]
 F --> H[Products and selection]
 G --> H
```

## What you can do today
Open [[2026-12-19]] and separate the two overlapping experiments. Then inspect implementation, validation, and milestones under [[Release Train]]. The course schedule lives in [[Learning Map]], and operating instructions are in [[Plugin Tour]]. All experiment schedules, statuses, and grade examples here are synthetic. Research dates, units, and links are independent of the demo clock.

**Quick lookup** [[Glossary]] · [[Books and Courses]] · [[Open Source Reading Map]] · [[Reading Papers Closely]] · [[Experiment Log Template]] · [[Review Cards]]

---
[[Learning Map]] · [[GPGPU Survey]] · [[Plugin Tour]]
