---
tags: [GPGPU, method]
---
# Evidence and Recalculation

## How to review this vault
The evidence window closes on 2026-12-19. The English text is an independent synthesis; primary sources are linked next to each page's paragraphs. Sources are selected purposefully around specific questions, covering early graphics computing, parallel models, commercial hardware, operator research, and representative market metrics. This is not a full bibliometric survey, and it does not claim to cover every vendor. Some vendor pages may require scripts, regional access, or may have been redesigned.

|Claim|Primary record and location|Cross-check|Unsupported extension|
|---|---|---|---|
|Software release date|[Date of the announcement's first post](https://forums.developer.nvidia.com/t/cuda-1-0-released/982)|[Vendor retrospective](https://blogs.nvidia.com/blog/20-years-cuda/) separates platform announcement from release|The world's first general-purpose computation|
|Annual data-center revenue|[10-K, search 193,737](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000021/nvda-20260125.htm)|Recalculate year-over-year growth from 115,186|Discrete GPU card sales|
|AMD quarterly scope|[10-Q, search Data Center net revenue](https://ir.amd.com/financial-information/sec-filings/content/0000002488-26-000191/amd-20260926.htm)|[Press release](https://ir.amd.com/news-events/press-releases/detail/1303/amd-reports-third-quarter-2026-financial-results) is the same source, not an independent sample|Dividing two vendors gives market share|
|One card's memory bandwidth|[MI355X Peak Memory Bandwidth](https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html)|An eight-card platform page may give an aggregate|Measured performance of arbitrary code|
|Whole-system throughput|[TOP500 HPL and HPCG](https://www.top500.org/lists/top500/2026/11/)|Lock the list edition and units|Single-chip compute|
|Training quality and speed|[MLPerf Training results](https://mlcommons.org/benchmarks/training/)|Check submission conditions and rules|Serving tail latency|

## Local recalculation
```python
from math import isclose
growth = lambda new, old: 100 * (new / old - 1)
print(round(growth(193737, 115186), 1))
print(round(growth(72.8, 75.5), 2))
assert isclose(72*288/1000, 20.736)
print(round(1809/17.41, 2))
```

## How to extend the ledger
On a quarterly update, preserve this edition and separately record fiscal year, period end, publication date, table name, currency, units, access date, and any restatement. For product pages, identify the exact SKU and power mode; for GitHub tutorials, record the commit used in the experiment. Do not overwrite an old measurement basis with a new result. Record raw observations, estimates, and conclusions in separate columns in [[Experiment Log Template]], and return counterexamples to the relevant knowledge page.

When sources conflict, first compare units, denominators, precision, and sampling period, then compare the sources themselves. For example, a small difference in quarterly growth may be resolved by finding an unrounded figure. If none is available, keep the disclosed value and your recalculation side by side. Do not guess missing data or numbers behind paywalls.

---
[[00 Start Here|Home]] · [[Market Ledger]] · [[Timeline]] · [[Measurement Protocol]]
