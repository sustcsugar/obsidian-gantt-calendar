# TSK-145 移动端 V3 隔离入口和极简任务侧栏

Status: partial
Priority: P1
Area: 移动端
Verification: needs-regression

## 目标与来源

移动端 V3 隔离入口和极简任务侧栏

来源 · V3 设计定稿

## 验收

独立日期、五分钟复位、任务行和主视图定位，窄桌面保持原样

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → partial · 已接入移动入口与独立日期侧栏，待设备验收。

- 2026-12-19 · partial → partial · 2026-12-19 · 合成组件测试验证侧栏切日不改主视图，五分钟及跨日复位边界通过。Chrome 模拟桌面 1140px 依次打开六视图，360px 仍为桌面入口。待 Obsidian 原生右侧栏显隐和手势验收。

## 手机紧凑工作区专项交接 · 2026-12-20

- 规格与覆盖 · [移动端紧凑工作区与标题栏入口实施规格（增量）](../plans/2026-12-20-mobile-compact-workspace-spec.md) · Q1 Q3 Q9 · REQ-3 REQ-9 · AC-3 AC-9（标题行、底部 dock 与宿主遮挡部分）。增量规格覆盖 [V3 规格](../plans/2026-12-19-mobile-v3-spec.md) 中手机主工作区的居中创建与底部三按钮 dock，其余 V3 约定继续有效。
- 写入范围 · `src/ui/mobile/MobileWorkspace.tsx`（手机主工作区标题行容器、左右分组、模式开关、创建入口、日历侧日期与前后/今天/侧栏入口、移除 dock）；`src/styles/components/mobile.css`（仅标题行、安全区与 dock 移除规则，不改任务行几何）；`src/i18n/locales/zh.json`、`src/i18n/locales/en.json`（模式开关与入口名称/状态）；对应测试与由构建生成的 `styles.css`。任务模式的筛选、排序、平铺/层级、搜索和 `⋯` 内动作由 TSK-147 接入本票建立的标题行。
- 公开测试入口 · `tests/mobileWorkspace.test.ts`（模式切换、入口顺序、日期与偏好保留）、`tests/mobileV3.test.ts`（日期模型回归）、`npm run test:visual`（320/390/430 与 390/430 恢复 44px 宽）、`npm run verify`；按 [验证清单](../agents/validation.md) 在真实 Obsidian 手机端记录底栏、安全区和软键盘证据。
- 可观察验收 · 390/430px 下无插件底部 dock；任务常规左组依次为模式开关、创建、筛选、排序、平铺/层级、`⋯`，右组为搜索、侧栏入口；日历常规左组依次为模式开关、创建、可点日期标签、前/后、`⋯`，右组为今天、侧栏入口。≤350px（含 320px）时图标按钮横向约 32px、高度 44px，日期标签可略缩字号；所有固定入口始终直接显示、不滚动、不重叠、不换行，且不被 Obsidian 原生底栏、Home 指示条或安全区遮挡。模式开关可点按/键盘操作并即时切换，任务模式原“任务”标题被开关取代；日历创建继承选中日，任务模式创建默认未排期；切换保留当前日期与列表偏好。平板、手机右侧栏与共享 `MobileRow` 保持当前行为并回归。
- 真实前置 · 无新增 `Depends-On`。复用本票已交付的移动隔离入口、独立日期侧栏和模式切换基础作回归；本票既有 partial 设备缺口不构成新专项代码前置。与 TSK-147 在 `MobileWorkspace.tsx`/`mobile.css`、与 TSK-195 在 `mobile.css` 存在同文件写入重叠，按实际合入顺序协调，不视为业务依赖。
- 剩余阻塞及解除 · 无需等待其它票才能开始；自动化与 Chrome 模拟可先做。最终需真实 Obsidian 手机端验证原生底栏、安全区、软键盘与读屏，证据回填本页后关闭本票。本票不修改 ADR-003。

- 2026-12-20 · partial → partial · 本会话实现已合入 `master` 未提交工作区：手机主工作区移除底部 dock，任务模式标题行左组依次为模式开关、创建、筛选、排序、平铺/层级、`⋯`，右组为搜索、侧栏入口；日历模式左组依次为模式开关、创建、可点日期标签、前后切换、`⋯`，右组为今天、侧栏入口。≤350px 图标按钮约 32×44，390/430px 为 44×44；切换保留当前日期与列表偏好。当前 `npm run verify` 沙箱外 12 步全通过（73 suites / 952 tests；lint 0 error / 67 warning；build、test:visual、bench:gantt、bench:browser 均通过）。保持 partial / needs-regression：真实 Obsidian 手机端的底栏遮挡、安全区、软键盘与读屏仍未取证。
