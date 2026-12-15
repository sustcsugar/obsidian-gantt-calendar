# TSK-061 核实日周月单次排序与等价性

Status: partial
Priority: P0
Area: 性能
Aliases: T20
Verification: needs-regression
Related: TSK-011, TSK-090

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 日、周、月各做两次排序。
- 观察与依据 · DayView、WeekView、MonthView 生成虚拟实例后各见一次显式 sortTasks。timelineWindowPrefilter.test.ts 通过，窗口预筛等价性无法证明完整筛选链的排序次数。
- 下一步 · 以同日同名、已取消和跨周重复任务分别记录三视图一次刷新中的排序次数，对照未预筛结果的顺序。任务列表见 TSK-090。
- 去重 · 与 TSK-011, TSK-090 相关，验收目标独立。

## 迁移来源 · 2026-12-15

Collator 与 09f7df7 窗口预筛已落地。三个视图当前各有一次显式 sortTasks。补计数验证过滤链与虚拟实例，确认无需再合并后结项。关联 TSK-011。

> **132** T20 P0 排序提速：Collator 已完成（2026-12-13，2000 条描述排序 88.87ms → 2.79ms，bench 断言 ≤8ms）；**剩余**：合并 Week/Month/Day 三视图各自的两次 `sortTasks`
