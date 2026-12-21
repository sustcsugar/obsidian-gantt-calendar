---
tags: [GPGPU, industry]
---
# Market Ledger

![[Data Center Revenue.svg]]

> [!summary] The denominator determines the question
> How many GPUs enter PCs? How many data-center products did vendors sell? How much does one training run cost? Those three questions require shipment, financial-report, and workload data respectively.

## Annual window · All figures in billions of US dollars
|Primary disclosure|Earlier fiscal year|Middle fiscal year|Latest full fiscal year|Latest growth|
|---|---:|---:|---:|---:|
|[NVIDIA 10-K, Data Center by end market](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000021/nvda-20260125.htm)|FY24 47.525|FY25 115.186|FY26 193.737|68.2%|
|[AMD 10-K, Data Center segment](https://ir.amd.com/financial-information/sec-filings/content/0000002488-26-000018/amd-20251227.htm)|—|2024 12.6|2025 16.6|about 32%|

NVIDIA's table is reported in millions; 193,737 divided by 1,000 gives 193.737. Its fiscal year ends on 2026-01-25. AMD's 2025 fiscal year ends on 2025-12-27; using the disclosed rounded figures, 16.6 ÷ 12.6 − 1 ≈ 31.75%. The two rows' year definitions differ. NVIDIA's Data Center line in the end-market table is also not the same field as its Compute & Networking reporting segment.

## Quarterly window · Keep each period separate
NVIDIA's [2026-11-17 announcement](https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-third-quarter-fiscal-2027) reports company revenue of 115.8 billion and data-center revenue of 107.6 billion for the quarter ended October 25, up 110% year over year. The segment is about 92.9% of company revenue. [AMD's quarterly press release](https://ir.amd.com/news-events/press-releases/detail/1303/amd-reports-third-quarter-2026-financial-results) and [same-quarter 10-Q](https://ir.amd.com/financial-information/sec-filings/content/0000002488-26-000191/amd-20260926.htm) cover the quarter ended September 26: total revenue about 13.4 billion and data-center revenue about 8.5 billion, up 97% year over year, including EPYC CPUs and Instinct GPUs. 8.5 ÷ 13.4 is about 63.4%. Recalculating 8.5 against the prior year's roughly 4.3 gives 97.7%; the difference comes from rounding, so cite the disclosed growth rate.

Those two percentages each measure concentration within a company. Dividing 107.6 by the sum of the two would omit other suppliers, mix in CPUs and networking, and share one denominator across different periods. It cannot estimate GPU market share.

## PC market · Millions of units
[JPR's second quarter](https://www.jonpeddie.com/news/pc-gpu-shipments-increased-10-4-q-q-up-1-1-y-y/) reported 75.5 million, up 10.4% quarter over quarter and 1.1% year over year. The [third quarter](https://www.jonpeddie.com/news/pc-gpu-shipments-declined-3-6-quarter-to-quarter-and-5-0-year-to-year/) reported 72.8 million, down 3.6% quarter over quarter and 5.0% year over year. Recalculating gives (72.8−75.5)÷75.5 = −3.58%. This is a research firm's global PC GPU estimate, includes integrated graphics, and is neither a count of discrete graphics boards nor a count of GPUs that ran general-purpose kernels.

## Turning the market into a purchasing question
Suppose instance A costs $4 per hour and instance B costs $6. If the same qualified training job takes 90 and 50 minutes respectively, their costs are $6 and $5. If B also requires 20 minutes of exclusive preprocessing, B becomes $7. These prices are teaching assumptions. In practice, list storage, networking, failed retries, engineering migration, and idle time separately.

- [ ] 🎯 Recalculate Q3 PC shipment growth and state the denominator #industry 📅 2026-12-22
- [ ] 🎯 Check the next report's data-center definition #industry 🔁 every 3 months 📅 2027-03-19

---
[[00 Start Here|Home]] · [[Hardware Atlas]] · [[Evidence and Recalculation]] · [[Reading Benchmarks]]
