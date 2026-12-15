# TSK-102 日历生成时复用当日农历结果

Status: needs-triage
Priority: unknown
Area: 性能
Verification: needs-regression
Related: TSK-014

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 同一天农历可能重复计算。
- 观察与依据 · calendarGenerator.ts 和 dateUtils/week.ts 同时调用 solarToLunar 与 getShortLunarText，后者在 lunarConvert.ts 再次转换。未测整月调用总量。
- 下一步 · 给月首、节气和除夕采样，按自然日统计转换并单列节日判断所需的次日转换，对照短文本与节日结果。
- 去重 · 与 TSK-014 相关，验收目标独立。

## 目标与来源

日历生成时复用当日农历结果

来源 · [report-startup-layout-block-2026-09-23 §4](../archive/report-startup-layout-block-2026-09-23.md)

## 验收

calendarGenerator 和 getShortLunarText 重复调用 solarToLunar。计数验证每日期只转换一次，节气、月首和节日结果不变。

## 进展

- 2026-12-15 登记。
