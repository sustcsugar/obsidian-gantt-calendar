# TSK-051 统一优先级图标

Status: open
Priority: P1
Area: 样式
Aliases: T9, T27
Verification: unverified
Related: TSK-075

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · 优先级图标需要统一为 Lucide。
- 观察与依据 · TaskCard.tsx 与 tooltipSections.ts 分别声明 PRIORITY_ICONS，drawBar.ts 使用优先级颜色。尚无确定的跨组件图标表。
- 下一步 · 确认各级与无优先级的图标和可读名称，对照卡片、悬浮、菜单和甘特展示，保留笔记序列化符号。
- 去重 · 与 TSK-075 相关，验收目标独立。

[原改进计划](../plans/2026-10-12-full-improvement.md)

## 迁移来源 · 2026-12-15

> **116** T9 优先级图标化（emoji → Lucide 单一映射源）
>
> **166** T27 P1 图标收口：`PRIORITY_ICONS` → Lucide 映射，卡片/菜单/甘特共用
