# TSK-102 日历生成时复用当日农历结果

Status: needs-triage
Priority: unknown
Area: 性能

## 目标与来源

日历生成时复用当日农历结果

来源 · [report-startup-layout-block-2026-09-23 §4](../archive/report-startup-layout-block-2026-09-23.md)

## 验收

calendarGenerator 和 getShortLunarText 重复调用 solarToLunar。计数验证每日期只转换一次，节气、月首和节日结果不变。

## 进展

- 2026-12-15 登记。
