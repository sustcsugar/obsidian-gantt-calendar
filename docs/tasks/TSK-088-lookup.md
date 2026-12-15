# TSK-088 核实重复查找与取消过滤

Status: needs-triage
Priority: unknown
Area: 视图

## 下一步与验收

先按下方记录复现并补充影响范围与验收条件。

## 迁移来源 · 2026-12-15

> **I27** - 五个视图各有一份 `findTaskById` 线性扫描与 `tasks.filter(!cancelled)` 副本（可合并为 store 级 `Map`）。
