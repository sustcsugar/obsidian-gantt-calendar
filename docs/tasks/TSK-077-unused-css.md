# TSK-077 清理无引用 token 与样式

Status: open
Priority: P1
Area: 样式
Aliases: T29
Verification: needs-regression
Related: TSK-050

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 旧清单里的无引用变量和工具栏样式可删。
- 观察与依据 · toolbar.css 中仍有 view-toggle-group、date-mode-btn。样式存在不能证明未使用，历史 26 个变量与约 250 行未复算。
- 下一步 · 展开 BEM 动态类与 CSS 变量引用，对照桌面和窄屏各状态的实际 DOM，逐项确认可删范围。
- 去重 · 与 TSK-050 相关，验收目标独立。

## 迁移来源 · 2026-12-15

> **168** T29 P1 减法版 T8：先删 26 个零引用 token 与约 250 行死 CSS（`toolbar.css` 的 view-toggle/date-mode/today 等），再按原值替换间距/字号
