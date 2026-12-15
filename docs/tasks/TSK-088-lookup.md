# TSK-088 核实重复查找与取消过滤

Status: needs-triage
Priority: unknown
Area: 视图
Verification: needs-regression
Related: TSK-049, TSK-089

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 五个视图都重复线性查找和排除取消项。
- 观察与依据 · DayView.tsx 与 MonthView.tsx 均有 findTaskById 和 dragLookupTasks。未证明五处条件一致，也无合并后的性能对照。
- 下一步 · 在同名、取消及跨日任务上按视图记录命中、扫描数和取消项可见性，再决定是否共享索引。
- 去重 · 与 TSK-049, TSK-089 相关，验收目标独立。

## 迁移来源 · 2026-12-15

> **I27** - 五个视图各有一份 `findTaskById` 线性扫描与 `tasks.filter(!cancelled)` 副本（可合并为 store 级 `Map`）。
