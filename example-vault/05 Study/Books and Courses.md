---
tags: [GPGPU, resources]
---
# Books and Courses

## Two core textbooks, two reading strategies
**[Programming Massively Parallel Processors, 4th edition](https://www.educate.elsevier.com/book/details/9780323912310)** by Hwu, Kirk, and El Hajj. It suits readers who can already follow arrays and loops. Start with data parallelism, memory, and tiling, then read reduction, scan, and sparse computation. For each chapter, draw the inputs and outputs first, then write a case that does not divide evenly. When you reach matrix multiplication, use [[Library Baselines and Layouts]] to check whether you can recognize the transpose problem. The publisher page provides bibliographic details; the full text may require purchase or a library.

**[Computer Architecture: A Quantitative Approach, 6th edition](https://shop.elsevier.com/books/computer-architecture/hennessy/978-0-12-811905-1)** by Hennessy and Patterson. Use it as an architecture reference, focusing on quantitative design, the memory hierarchy, and data-level parallelism. Read [[Roofline by Hand]] first, then return to the book for the distinctions among bandwidth, latency, and parallelism. Given an on-chip memory budget, write down a path where increasing the tile size makes performance worse. The edition predates current hardware, so use vendor SKU pages for product specifications.

## How to choose a public course
|Course|Prerequisites and focus|Evidence that you completed one pass|
|---|---|---|
|[Stanford CS149, Fall 2025](https://gfxcourses.stanford.edu/cs149/fall25/courseinfo)|C/C++ basics; decomposition, SIMD, scheduling, and locality|Explain cross-core, vector, and GPU parallelism with the same loop|
|[CMU 15-418/618 syllabus](https://www.cs.cmu.edu/~15418/syllabus/syllabus.pdf#page=1)|Architecture, parallel algorithms, and performance analysis|Choose a project, draw a speedup curve, and locate the saturation point|
|[GPU MODE lecture materials and code](https://github.com/gpu-mode/lectures)|After running one kernel, choose a topic in profiling, CUDA, or Triton|Reproduce an experiment first, then change a shape to find a counterexample|

Course pages, lecture materials, and formal enrollment are different things; check each semester's entry page for video and assignment availability. Without a GPU, watch with a "read one section → pause for a calculation → compare with the notes" rhythm. Do not install three toolchains at once on the first day.

## Four reading sessions
1. Read Brook. Translate graphics terminology into today's array operations.
2. Read Roofline. Use a seemingly anomalous point to inspect the byte definition.
3. Read FlashAttention. Derive only the online update for two scores.
4. Read PagedAttention. Draw the moment when three requests sharing a prefix add one new page.

- [ ] 🎯 Choose one main course and write down the first question #study 📅 2026-12-19

---
[[00 Start Here|Home]] · [[Reading Papers Closely]] · [[Open Source Reading Map]] · [[Learning Map]]