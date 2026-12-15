# TSK-089 复核标签剪枝循环分配

Status: needs-triage
Priority: unknown
Area: 性能
Verification: needs-regression
Related: TSK-088

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 标签剪枝在循环内重复分配全集。
- 观察与依据 · calendarStore.ts 的 pruneTagFilters 对需要匹配子标签的候选调用 Array.from(tagSet).some。实际触发频率取决于精确匹配比例。
- 下一步 · 以大量精确命中、仅子标签命中和已删除标签分组，记录刷新时的分配量及剪枝结果。
- 去重 · 与 TSK-088 相关，验收目标独立。

## 迁移来源 · 2026-12-15

> **I28** - `pruneTagFilters` 在循环内 `Array.from` 标签全集。
