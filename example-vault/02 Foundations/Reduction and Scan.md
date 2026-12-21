---
tags: [GPGPU, algorithms]
---
# Reduction and Scan

## The same numbers, three output contracts
Input: 3, 1, 4, 2. Reduction produces only the sum 10. An inclusive scan produces 3, 4, 8, 10; an exclusive scan produces 0, 3, 4, 8. When packing valid records in parallel, each valid position needs an exclusive write address, which the second form provides.

|Original record|A|B|C|D|E|
|---|---:|---:|---:|---:|---:|
|Keep flag|1|0|1|1|0|
|Exclusive prefix|0|1|1|2|3|
|Write|0|skip|1|2|skip|

The last prefix plus the last flag is the output length. An atomic counter can also allocate positions, but the result order is not necessarily stable. Scan preserves the original order at the cost of propagating prefixes.

## Hierarchical design
First reduce within each block, then run an exclusive scan over block sums, and finally add the block offset back onto local prefixes. If each block handles 256 items and the input has 1000, the second stage has only four block sums. Fill invalid tail elements with the operator's identity: 0 for sum, while using 0 for maximum would break an all-negative array.

A pairwise tree can first reduce upward, then propagate offsets downward, achieving logarithmic depth with linear total work. Repeatedly updating every element at strides 1, 2, 4, … also finishes in logarithmically many rounds but does more total work. For very short arrays, fewer stages may be cheaper. See [PMPP, 4th edition](https://www.educate.elsevier.com/book/details/9780323912310).

> [!question]- How do you test a packing algorithm?
> Try empty input, all zeros, all ones, every other item kept, and only the last item kept. Check the length, order, and every write address. Then test reduction with floating-point values, separating numerical differences from duplicated or skipped elements.

- [ ] 🎯 Compact five records with an exclusive scan #algorithms 📅 2026-12-24 %%[parent:: aa110002]%%

---
[[00 Start Here|Home]] · [[Synchronization and Correctness]] · [[Application Workload Map]] · [[Open Source Reading Map]]
