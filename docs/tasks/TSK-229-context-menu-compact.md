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

- 2026-12-28 · 平板回归。Chrome 模拟粗指针时，带 is-mobile 的浮层没有最小高度，合成主菜单和子菜单均为 30px。粗指针改为只排除手机底部面板及其内嵌菜单，复测平板和触屏桌面为 34px，鼠标桌面为 28px，手机面板为 46px。contextMenuCompact 的平板用例先失败后通过。尚未在实体设备点按。

- 2026-12-26 · needs-triage → partial · 2026-12-26 已实现：react-base.css 桌面右键菜单 28px 行高、组距 2px，(pointer: coarse) 显式保持 34px/6px 10px 热区；下拉菜单桌面规则不变。tests/contextMenuCompact.test.ts 3/3。待人工：AC-01 改动前后对比与触屏点选。

- 2026-12-27 · R10 隔离 Obsidian 1.16.2，构建 72B098C6，CDP 桌面验收。Alpha 右键 9 项 3 组，行高 28px，组距上外/内边距各 2px。仅回放旧间距时同结构总高 332.67px，当前 270.67px。桌面启用 CDP 触控、确认 pointer:coarse，再右键 Alpha，9 行仍 28px / 3px 10px，未恢复预期 34px / 6px 10px。六个二级入口模拟点按及再次点按均命中。未跑旧构建和手机真机。另测长按 700ms 显示，抬指后菜单消失。 工作区证据目录 `.sugar/outputs/verify/r10-menu-72B098C6/`，见 groups.json、touch3.json、shots/old-spacing-only.png、shots/menu.png、longpress.json。

- 2026-12-27 · R10 修复复测 · 隔离 Obsidian 1.16.2，00B38B6B，桌面 CDP。复现粗指针规则权重不够后改为与桌面选择器同权。桌面仍 28px / 组距 2px，同结构原间距回放 332.67px，现 270.67px。CDP 模拟粗指针主层 9 行和子层 23 行均 34px、6px 10px，六入口点开与再次点按均命中。长按 700ms 抬指仍消失，未改手势。真机逐项点按及手机底部面板未验。见 after/touch3.json、after/longpress.json。 插件开发树证据目录 `artifacts/r10-fix/`，汇总见 REPORT.md。

- 2026-12-27 · R10 触控专项 · A7AB5FE0 的 700ms 长按松手后，触摸兼容 mousedown 被菜单判外点，拦下该事件的对照可点开子层。1250ms 还会误开笔记。改以新 pointerdown 判外点，按手势抑制松手 click，保留阈值。先红后绿，定向 5 套 30/30。实载 332A62A3，桌面 CDP 粗指针模拟长按后立即点优先级→最高，1 次点击、1 次 modify、仅 Alpha 改动。1250ms 松手仍开，外点关闭，短按开文件，滚动 201px 未弹菜单。桌面 28px、粗指针 34px、六组点按通过。实体触屏与手机底部面板未验。见插件 artifacts/r10-fix/REPORT.md、touch-red/trace.json、touch-final 下 touch.json、selection.json、scroll-position.json、touch3.json、audit-touch.log。
