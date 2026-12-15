# TSK-091 核实任务列表跨零点是否及时刷新

Status: needs-triage
Priority: unknown
Area: 视图
Verification: needs-regression
Related: TSK-090

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 任务列表跨零点可能停留在昨天。
- 观察与依据 · TaskView.tsx 在记忆化计算中取 new Date() 决定日范围。没有持续挂载跨日的结果，其他刷新可能触发重算。
- 下一步 · 日范围放入今天和明天各一条任务，从 23:59 推进到次日 00:01，不操作后再手动刷新，比较可见集合。
- 去重 · 与 TSK-090 相关，验收目标独立。

## 迁移来源 · 2026-12-15

> **I29** - `TaskView` 排序后又用内联比较器排一次；`new Date()` 在 memo 内跨零点冻结。
