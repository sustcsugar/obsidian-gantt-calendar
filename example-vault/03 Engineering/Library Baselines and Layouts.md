---
tags: [GPGPU, experiment]
---
# Library Baselines and Layouts

## The GEMM interface is the experiment contract
Compute C = α op(A) op(B) + β C. If A is M×K and B is K×N, the output is M×N. Start with α=1 and β=0; when β is nonzero, the old value of C is also an input, so do not omit its read traffic. The common 2MNK approximation counts multiply-adds and ignores small edge terms. Check column-major order and leading dimensions in the traditional interface against [cuBLAS Data Layout and gemm documentation](https://docs.nvidia.com/cuda/cublas/index.html).

## You can change the view without moving data
Row-major A with values 1,2,3,4,5,6 in memory can be reinterpreted as three rows and two columns in column-major order: it becomes the transpose of the two-row, three-column A. Using (AB)ᵀ = BᵀAᵀ, pass B as the first input pointer and A as the second. For tightly packed matrices without an extra transpose, use the following mapping.

|Original problem|Value passed to the column-major interface|
|---|---|
|m, n, k|N, M, K|
|First input and leading dimension|B, N|
|Second input and leading dimension|A, K|
|Output and leading dimension|C, N|

If each row has trailing padding, pass the real row stride in elements. A submatrix is not necessarily packed. Deliberately try M=2, N=4, and K=3 with different values in each row. All-ones inputs or square matrices often hide a transposition error.

## Use a baseline to locate the problem
If the library is fast but your kernel is slow, first inspect which input dimension is contiguous, shared-tile reuse, edge ratios, and the matrix path. If both are slow, check small shapes, submission counts, and transfer cost first. For a workload made of many small matrices, evaluate a batched interface first. If the real cost is reading the result back for a later activation, measure fusion first. Compare with [CUTLASS hierarchical GEMM](https://github.com/NVIDIA/cutlass/blob/main/media/docs/cpp/efficient_gemm.md).
- [ ] 🎯 Use a 2×3 by 3×4 case to check the column-major interface #kernel 📅 2026-12-26 %%[parent:: aa110002]%%

---
[[00 Start Here|Home]] · [[Tiled Matrix Multiplication]] · [[Measurement Protocol]] · [[Open Source Reading Map]]