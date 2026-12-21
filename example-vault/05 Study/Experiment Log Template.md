---
tags: [GPGPU, template]
---
# Experiment Log Template

> [!info] How to use this page
> Duplicate this page, rename it "topic · variable · round", and link it from a relevant knowledge note. Write "not run" until something has actually executed. Keep model predictions and measurements in separate columns. Do not paste complete logs containing hostnames, personal paths, or secrets.

## Question and preregistration
- Phenomenon to explain:
- The one factor you are actively changing:
- If the hypothesis is right, which quantity should move and in which direction:
- What result would refute the hypothesis:
- Quality threshold, allowed error, and stopping condition:

## Recoverable environment
|Record|This run|
|---|---|
|Chip, count, topology, available memory|To fill|
|Host, driver, toolchain, build command|To fill|
|Code revision, sample seed, shape, precision, layout|To fill|
|Input source, license, sanitization, storage location|To fill|
|Cold start, warmup, synchronization, sample count, timing scope|To fill|

## Raw results
|Variant|Theoretical bound|Correctness|Kernel p50|End-to-end p50 / p95|Raw-data link|
|---|---|---|---|---|---|
|Baseline|To calculate|Not run|—|—|—|
|Comparison|To calculate|Not run|—|—|—|

## Review
1. Can you recompute the units, ratios, and error from the record?
2. If the direction is opposite to the prediction, which two explanations should you check first?
3. Which conclusions hold only for this input, this revision, and this machine?
4. Which single variable will you change next? Write the action back onto the original project's task line.

---
[[00 Start Here|Home]] · [[Measurement Protocol]] · [[Performance Retrospective]] · [[Evidence and Recalculation]]