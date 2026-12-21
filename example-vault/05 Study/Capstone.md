---
tags: [GPGPU, course]
---
# Capstone

## Project A: What made matrix multiplication slow?
Build four versions: CPU cross-check, reference library, naive kernel, and shared-memory tiling. Fix M and N, and vary K across 15, 16, 17, 127, 128, and 129. Add one very thin matrix as well. Test the three explanations separately: tail-tile waste, memory reuse, and scheduling overhead. Only test tile sizes 8, 16, and 32 within valid resource limits. If a device cannot support a configuration, record the exact constraint.

## Project B: How many requests can one GPU serve?
Estimate a KV upper bound using [[Inference Capacity Planning]]. Fix one permitted model, context, and decoding configuration, then replay short requests and long-tail requests separately. Plot time to first token, steady-state throughput, and occupancy as request count rises. Explain the gap between the model prediction and allocator measurements. Without real hardware, you may submit a paging simulation, but limit the conclusion to capacity.

## Project C: Port or rewrite?
Choose vector reduction and one real small operator, and preserve the same error bounds and input layout on two backends. List reusable parts, platform dependencies, missing operators, and engineering time. If the two devices differ, do not attribute every difference to the language. You may compare two valid backends on the same device.

## Defense rubric
|Points|Deliverable|Example of failure|
|---:|---|---|
|30|Element-wise correctness, boundaries, negative cases, and error explanation|Testing only nice dimensions|
|25|Hardware, code revision, raw samples, and reproduction command|Posting only one screenshot of the fastest run|
|20|Pre-registered prediction and at least one counterexample|Reporting a peak as a measured result|
|15|Migration and end-to-end cost|Ignoring transfers and queuing|
|10|Independent cross-review and revision history|Posting the same result twice|

If correctness fails, do not publish a performance ranking. With only simulation, defend the methodology first; hardware claims require real-device data later. For a research extension, try the simulator branch in [[Open Source Reading Map]] and give maintainers a minimal reproducible example.

- [ ] 🎯 Choose the topic and acceptance metrics #capstone 🛫 2027-01-12 📅 2027-01-18 %%[parent:: aa110000]%%
- [ ] 🎯 Build a reference implementation and freeze the environment #capstone 🛫 2027-01-19 📅 2027-02-01 %%[parent:: aa110000]%%
- [ ] 🎯 Deliver the counterexample and raw data #capstone 🛫 2027-02-02 📅 2027-02-26 %%[parent:: aa110000]%%
- [ ] 🎯 Peer review and final defense #capstone 🔺 🛫 2027-03-01 📅 2027-03-12 %%[parent:: aa110000]%%

---
[[00 Start Here|Home]] · [[Learning Map]] · [[Experiment Log Template]] · [[End-to-End Selection]]