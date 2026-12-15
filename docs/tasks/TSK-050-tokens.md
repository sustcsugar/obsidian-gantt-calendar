# TSK-050 减少硬编码颜色

Status: open
Priority: unknown
Area: 样式
Aliases: T8
Verification: needs-regression
Related: TSK-075, TSK-077

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 硬编码色应从历史 169 处降至 20 以下。
- 观察与依据 · 以 `rg -o --no-filename '^[^/]*#[a-fA-F0-9]{3,8}\b' src/styles` 粗筛命中 63 行。包含变量定义且一行可有多个色值，不能和旧计数直接比较。
- 下一步 · 明确 token 定义与回退色豁免，按声明复算，再用亮暗主题截图核对替换。
- 去重 · 与 TSK-075, TSK-077 相关，验收目标独立。

[原改进计划](../plans/2026-10-12-full-improvement.md)

## 迁移来源 · 2026-12-15

> **115** T8 CSS token 落地清扫（硬编码色 169 → <20）
