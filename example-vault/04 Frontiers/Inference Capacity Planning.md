---
tags: [GPGPU, application]
---
# Inference Capacity Planning

## Split it into two phases first
Prefill processes the input sequence at once, and its matrix multiplications often have substantial reuse. Autoregressive decode generates one new position per round, repeatedly reading weights and the historical key-value cache for a single request. Increasing the batch size can reuse weights, but it increases cache occupancy and queuing time. Whether a phase is bandwidth-bound depends on actual memory traffic and arithmetic intensity.

## Calculate a lower bound that does not mislead
If a model has 70×10⁹ parameters at two bytes each, the weights alone take 140 GB, about 130.4 GiB. Ideal 4-bit compression takes 35 GB; quantization group scales and layers kept at higher precision must be added separately. Mixing decimal GB with binary GiB can silently inflate the budget.

Suppose there are 32 layers, 8 KV heads per layer, 128 dimensions per head, and 2 bytes per element. Keys and values for each token need 2×32×8×128×2 = 131,072 B, or 128 KiB. A sequence of 8,192 tokens needs 1 GiB, and 16 equal-length requests need about 16 GiB. This is a standalone calculation for a hypothetical model and does not map directly to the 70B example above.

```mermaid
flowchart LR
 T[Total available memory] --> W[Weights and quantization parameters]
 T --> K[KV pages for active requests]
 T --> A[Temporary activations and operator workspaces]
 T --> R[Context fragmentation and headroom]
```

[PagedAttention, 2023](https://arxiv.org/abs/2309.06180) maps logical sequence blocks to physical pages, reducing the waste of reserving the maximum length and allowing some sharing. Paging does not change the number of bytes per real key or value element. Throughput gains reported in the paper depend on its baseline, request distribution, and matching latency constraints.

**Report these separately in production**: time to first token, inter-token latency, total tokens per second, request throughput, failure rate, and p95. Use short-prompt/long-output and long-prompt/short-output cases so a mixed average does not hide prefill or decode problems.
- [ ] 🎯 Recalculate per-request capacity after changing KV heads to 32 #inference [due:: 2027-01-02] %%[parent:: aa110003]%%

---
[[00 Start Here|Home]] · [[Online Attention]] · [[Hardware Atlas]] · [[End-to-End Selection]]