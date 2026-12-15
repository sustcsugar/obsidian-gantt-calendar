# TSK-048 将设置迁入 store

Status: open
Priority: unknown
Area: 设置
Aliases: T6
Verification: unverified
Related: TSK-010

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · 设置应统一迁入 store。
- 观察与依据 · calendarStore.ts 保存 settingsVersion，App.tsx 在视图 key 中使用该版本，TaskView.tsx 仍读 plugin.settings。缺少迁移后哪些状态应重置的产品约定。
- 下一步 · 先选定修改排序或布局时需保留的滚动、焦点和筛选，记录重挂载次数，再定迁移范围。
- 去重 · 与 TSK-010 相关，验收目标独立。

[原改进计划](../plans/2026-10-12-full-improvement.md)

## 迁移来源 · 2026-12-15

> **111** T6 settingsVersion 退场：设置进 store
