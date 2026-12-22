# TSK-202 补齐排序规则拖拽与键盘无障碍

Status: open
Priority: P1
Area: 移动端
Depends-On: TSK-201
Verification: unverified

## 目标与来源

为规则行补齐触控拖拽、键盘重排、读屏播报和焦点管理，确保不依赖鼠标也能完成规则排序。

来源 · [多规则排序实施规格](../plans/2026-12-22-mobile-multi-rule-sort-spec.md) · Q6、Q17、Q24

## 规格与覆盖

- REQ-10：手柄按钮、`aria-roledescription="sortable"`、立即拖拽、`touch-action:none`、拖起反馈；Space/Enter 拾起、ArrowUp/Down 移动、Space/Enter 放下、Esc 取消；live region “已移到第 N 位”；新增/删除后的焦点落点。
- AC-3：拖拽重排与播报。
- AC-10：键盘与读屏全流程。
- AC-11：减少动态效果、320px 拖拽热区。

## 写入范围

- `SortRulePanel` 行组件与拖拽手柄逻辑（pointer events + 键盘）。
- `src/styles/components/mobile.css`：拖起反馈、减少动态效果、320px 热区。
- `src/i18n/locales/{zh,en}.json`：拾起/移动/落位/取消播报。
- `tests/mobileWorkspace.test.ts`：键盘重排、live region、焦点、Esc 取消。

## 公开测试入口

- `tests/mobileWorkspace.test.ts`
- `npx jest tests/mobileWorkspace.test.ts`
- `npm run test:visual`
- `npm run verify`

## 可观察通过条件

- 手柄可立即拖拽，列表不滚动；拖起有轻微放大/阴影，落位即时重排。
- 键盘 Space 拾起 → ↓ 移动 → Space 放下，顺序改变且播报“已移到第 N 位”；Esc 取消恢复原顺序。
- 新增规则后焦点落到新规则字段下拉；删除后焦点落到 `+` 或相邻规则。
- 读屏可读出手柄角色和当前规则；减少动态效果时无拖起动画。
- 320px 下拖拽热区不与方向/删除重叠。

## 前置与阻塞

- 前置 TSK-201（规则行 UI）。
- 无阻塞；不引入第三方拖拽库。

## 验收

手柄立即拖拽、`touch-action:none`、拖起反馈；键盘 Space/Enter/Arrow/Esc；live region 播报；焦点管理；减少动态效果；测试。

## 进展

- 2026-12-22 登记。

- 2026-12-22 · needs-triage → open · 暂不就绪：前置 TSK-201 未完成；规则行 UI 就位后再补拖拽与键盘无障碍。
