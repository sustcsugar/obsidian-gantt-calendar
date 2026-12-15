# TSK-089 复核标签剪枝循环分配

Status: needs-triage
Priority: unknown
Area: 性能

## 下一步与验收

先按下方记录复现并补充影响范围与验收条件。

## 迁移来源 · 2026-12-15

> **I28** - `pruneTagFilters` 在循环内 `Array.from` 标签全集。
