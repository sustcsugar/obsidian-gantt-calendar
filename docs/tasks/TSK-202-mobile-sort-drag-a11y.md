# TSK-202 补齐排序规则拖拽与键盘无障碍

Status: done
Priority: P1
Area: 移动端
Closed: 2026-12-22
Depends-On: TSK-201
Verification: verified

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

- 2026-12-22 · open → partial · 基线 fc3ea2d 加工作区 TSK-201 面板。按 REQ-10、AC-3/10/11 实现手柄指针捕获、键盘重排、焦点恢复及双语播报。移动只预览，放下更新 sortRules，Esc、失焦、指针取消或失去捕获时放弃预览。仅手柄禁用触摸滚动，仅允许动态效果时缩放。
- 自动化 · tests/mobileWorkspace.test.ts 使用 demo.md 的 Early、Late 合成任务。依次观察到新增焦点未落位、Space/Enter 拾起播报为空、未捕获指针及缺失触控样式，修复后 mobile sort rule 定向 7 项通过。首次全量 lint 报测试引用未绑定 DOM 方法，已改用独立 mock。
- 桌面浏览器 · 用 Chrome 无头模式加载 SortRulePanel 和 mobile.css，320/390/430px 下用模拟触摸把第二条拖到首位，再用键盘移回，三档顺序及焦点通过。手柄 24×44px，面板无横向溢出、拖动无纵向滚动。320px reduce 下 transform 为 none，390/430px 默认偏好有放大反馈。
- 复验 · npm run verify 全部 12 步通过（artifacts/verify-full.json，运行 85c890c3-401f-4c1b-8abb-ac8e797a99fe）。76 套 1000 项测试全过，lint 0 错误、64 警告，构建、视觉与性能检查通过。体验库三个插件产物与根目录哈希一致。另在上述三档宽度模拟跨三行触控取消及键盘 Esc，顺序和焦点均恢复。全量验证后只补充本条证据。
- 桌面 Obsidian 与真机触屏 · 未执行。由 TSK-203 继续验证宿主快捷键、读屏实听、真实手势、重启持久化及桌面排序回归。

- 2026-12-22 · partial → done · 手柄、键盘、播报文本、焦点与减少动态效果验收通过。真机手势与读屏实听由 TSK-203 继续跟踪。
