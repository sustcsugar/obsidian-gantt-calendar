# TSK-061 核实日周月单次排序与等价性

Status: partial
Priority: P0
Area: 性能
Aliases: T20

## 下一步与验收

按下方目标核对行为与验收条件，记录复现或验证结果。

## 迁移来源 · 2026-12-15

Collator 与 09f7df7 窗口预筛已落地。三个视图当前各有一次显式 sortTasks。补计数验证过滤链与虚拟实例，确认无需再合并后结项。关联 TSK-011。

> **132** T20 P0 排序提速：Collator 已完成（2026-12-13，2000 条描述排序 88.87ms → 2.79ms，bench 断言 ≤8ms）；**剩余**：合并 Week/Month/Day 三视图各自的两次 `sortTasks`
