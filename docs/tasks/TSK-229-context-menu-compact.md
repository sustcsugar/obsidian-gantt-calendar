# TSK-229 桌面右键菜单紧凑样式且不缩小触屏热区

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression
Depends-On: TSK-230
Related: TSK-113
SPEC: SPEC-001 R01 · REQ-01 / AC-01

## 目标与来源

桌面右键菜单紧凑样式且不缩小触屏热区

来源 · SPEC-001/002 R01-R06（2026-12-26 主人授权开发 R01–R06）

## 输入与输出

- 输入：桌面 `ContextMenuClasses.item/section` 现有行高与组距；`@media (pointer: coarse)` 触屏规则。
- 输出：桌面行距与组距收紧（建议行高 28px、组距 4px，分隔线保留），组仍可辨；触屏热区维持现有尺寸不变。

## 确切改动文件

- `src/styles/components/react-base.css`（或 `ContextMenuClasses` 实际所在样式文件）：桌面 `.gc-context-menu__item` 行高、`.gc-context-menu__section` 间距。
- `src/styles/components/task-card.css` `@media (pointer: coarse)` 段：确认最小高度 ≥44px 不变，必要时显式覆盖桌面值。
- `tests/contextMenuCompact.test.ts`：样式回归测试（读取 CSS 文本断言桌面值与触屏媒体段值）。

## 禁止范围

不改菜单结构、命令、`MenuSections`、手机底部面板样式；不改通用 `DropdownMenu`。

## 前置依赖

TSK-230（分组定稿后再收紧间距，避免二次调整）。

## 怎样算完成

1. 定向测试通过。
2. 人工：同一合成卡改动前后对比，桌面菜单纵向占用减少、无重叠/裁切/串行；手机逐项点选热区未缩小、邻项未误触。

## 进展

- 2026-12-26 · needs-triage → partial · 2026-12-26 已实现：react-base.css 桌面右键菜单 28px 行高、组距 2px，(pointer: coarse) 显式保持 34px/6px 10px 热区；下拉菜单桌面规则不变。tests/contextMenuCompact.test.ts 3/3。待人工：AC-01 改动前后对比与触屏点选。
