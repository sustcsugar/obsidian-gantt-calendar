# TSK-054 轻量自然语言日期识别

Status: open
Priority: unknown
Area: 解析
Aliases: T13
Verification: unverified
Related: TSK-103

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · 支持轻量自然语言日期。
- 观察与依据 · step4.ts 的 parseTasksDates 处理显式字段。哪些语种、相对日期和输入场景允许自动转换仍待决定。
- 下一步 · 先约定“明天”、下周及跨年歧义、时区和撤销，验证普通标题与代码片段保持原文。
- 去重 · 与 TSK-103 相关，验收目标独立。

[原改进计划](../plans/2026-10-12-full-improvement.md)

## 迁移来源 · 2026-12-15

> **121** T13 自然语言日期轻解析
