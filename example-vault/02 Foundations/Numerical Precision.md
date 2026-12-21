---
tags: [GPGPU, foundations]
---
# Numerical Precision

## Write the error contract first
Decimal 0.1 usually has no finite binary representation. Add rounding in floating-point addition, and changing the summation order can change the result. In FP32, for example, adding 1 to a number of magnitude 1e8 may lose the small value. Adding 1 after large positive and negative values cancel can instead produce 1.

For each element require `abs(got-ref) ≤ atol + rtol × abs(ref)`. When the reference is near zero, the absolute term matters; at large magnitudes the relative term dominates. Report NaN, Inf, and the first failing coordinate separately. Filtering out NaN and then reporting only the maximum error would hide bad results.

|Format|Exponent bits|Explicit mantissa bits|What to guard against|
|---|---:|---:|---|
|FP32|8|23|Long accumulation chains and cancellation|
|FP16|5|10|Overflow and loss of tiny values|
|BF16|8|7|Wide spacing between adjacent values at the same magnitude|

FP16 and BF16 both occupy two bytes; BF16 gives more bits to the exponent. Low-precision inputs with high-precision accumulation reduce intermediate rounding, but cannot recover information lost when the input was quantized. Matrix multiplication must also check whether TF32 is used, whether fast math is allowed, and whether multiply-add is fused. [Volta Tensor Core programming notes](https://developer.nvidia.com/blog/programming-tensor-cores-cuda-9/) and [Hopper architecture notes](https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/) show mixed-precision paths across generations.

## One acceptance run
First verify indexing exactly with small integers and the identity matrix. Then try cancellation, different scales, and random inputs. Record maximum absolute error, relative-error quantiles, and the fraction of failures by dimension, with tolerances fixed in advance. For training jobs, also compare convergence steps at the same validation metric; do not report only time per step.

- [ ] 🎯 Construct a sample whose value changes when accumulation order changes #numerics 🛫 2026-12-20 📅 2026-12-25 %%[parent:: aa110002]%%

---
[[00 Start Here|Home]] · [[Boundary Validation]] · [[Online Attention]] · [[Reading Benchmarks]]
