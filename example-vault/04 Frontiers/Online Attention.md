---
tags: [GPGPU, paper]
---
# Online Attention

## Why recomputing can be faster
Attention first computes QKᵀ/√d, then applies row-wise softmax, and finally multiplies by V. At length 8,192, a single-head score matrix has 67,108,864 entries; at two bytes each, that is exactly 128 MiB. Writing that table and reading it back alone costs 256 MiB of traffic, before the other tensors. Can it be processed in tiles without keeping the whole table?

The key idea in [FlashAttention, NeurIPS 2022](https://proceedings.neurips.cc/paper/2022/hash/67d57c32e20fd0a7a302cb81d36e40d5-Abstract.html) is to combine tiling and online normalization in one pass. Backward computation can also trade storage for recomputation using saved statistics. Dense exact attention still needs to consider every unmasked pair, so this does not make total arithmetic linear.

## Hand-calculate two scores
For one row, maintain maximum m, exponent sum l, and unnormalized vector sum u. After adding a new block maximum, obtain m'. Rescale the old sum by exp(m−m'), then add exp(s−m') for each new score s and its product with v. The final output is u/l.

|Stage|m|l|u|
|---|---:|---:|---:|
|First entry s=0, v=2|0|1|2|
|Second entry s=ln 2, v=8|ln 2|1/2+1|1+8|

The result is 9/1.5 = 6, the same as computing (1×2+2×8)/3 in one pass. Process vectors component by component. The first valid block needs explicit initialization, and a fully masked row needs a defined output to avoid division by zero. Mathematical equivalence does not guarantee bitwise equality under a different floating-point order.

## How to read the paper's numbers
The original abstract reports a 15% end-to-end improvement for BERT-large at length 512 and a reported 3× for GPT-2 at length 1K, with different baselines. Do not move 3× to an arbitrary model. [FlashAttention-2](https://arxiv.org/abs/2307.08691) further reduces non-matrix operations and adjusts work distribution among thread blocks and warps. Reproductions should fix the mask, head dimension, length, batch, precision, and forward or backward scope.
- [ ] 🎯 Hand-calculate online normalization and verify it with the direct formula #paper 🛫 2026-12-24 📅 2026-12-31 %%[parent:: aa110003]%%

---
[[00 Start Here|Home]] · [[Numerical Precision]] · [[Inference Capacity Planning]] · [[Reading Papers Closely]]