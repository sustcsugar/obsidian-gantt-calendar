# TSK-090 复核任务视图重复排序

Status: needs-triage
Priority: unknown
Area: 视图
Verification: needs-regression
Related: TSK-061, TSK-087, TSK-091

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 任务列表合并虚拟实例时重复排序。
- 观察与依据 · TaskView.tsx 先 applySort，随后把真实和虚拟项合并并按日期升序排序。尚未实测用户选择优先级或降序后的可见结果。
- 下一步 · 用优先级与截止日相反的两条任务，分别加入或去掉重复实例，比对列表顺序和排序开销。
- 去重 · 与 TSK-061, TSK-087, TSK-091 相关，验收目标独立。

## 迁移来源 · 2026-12-15

> **I29** - `TaskView` 排序后又用内联比较器排一次；`new Date()` 在 memo 内跨零点冻结。
