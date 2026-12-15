# TSK-087 #35 增加保持原顺序选项

Status: open
Priority: unknown
Area: 视图
Verification: unverified
Related: TSK-061, TSK-090

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · #35 要求保持原顺序。
- 观察与依据 · taskSorter.ts 的 SORT_OPTIONS 有七项，未列 original。多文件先后次序与重复实例插入点尚不明确。
- 下一步 · 先定义文件间顺序及行号、跨日和虚拟实例的稳定规则，再验切换排序后恢复与重开。
- 去重 · 与 TSK-061, TSK-090 相关，验收目标独立。

## 迁移来源 · 2026-12-15

> **208** GitHub Issue #35 审查结论（2026-10-27，https://github.com/sustcsugar/obsidian-gantt-calendar/issues/35）
>
> **212** 子诉求·排序「保持原样」：SORT_OPTIONS（src/tasks/taskSorter.ts:12）无 original 项，需新增保序选项
