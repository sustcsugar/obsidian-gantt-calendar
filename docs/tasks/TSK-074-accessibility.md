# TSK-074 键盘焦点与可达性

Status: open
Priority: P1
Area: 交互
Aliases: T25
Verification: needs-regression
Related: TSK-017, TSK-052

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 年月网格、任务卡和弹窗需可键盘操作。
- 观察与依据 · YearView.tsx 与 MonthView.tsx 使用 tabIndex 为 0 的入口，Modal.tsx 聚焦面板。calendarHierarchy.test.ts 只证明甘特搜索后焦点进入目标行。
- 下一步 · 逐格验证方向键、单一 Tab 入口、卡片激活和退出后的焦点。弹窗内部循环由 TSK-052 跟进。
- 去重 · 与 TSK-017, TSK-052 相关，验收目标独立。

## 迁移来源 · 2026-12-15

> **164** T25 P1 可达性三件套：roving tabindex（年/月）、任务卡可聚焦、Modal 换原生 `<dialog>`
