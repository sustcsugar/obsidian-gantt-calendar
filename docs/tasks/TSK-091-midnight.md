# TSK-091 复现任务视图跨零点失效

Status: needs-triage
Priority: unknown
Area: 视图

## 下一步与验收

先按下方记录复现并补充影响范围与验收条件。

## 迁移来源 · 2026-12-15

> **I29** - `TaskView` 排序后又用内联比较器排一次；`new Date()` 在 memo 内跨零点冻结。
