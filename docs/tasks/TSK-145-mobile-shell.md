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
- 写入范围 · `src/ui/mobile/MobileWorkspace.tsx`（手机主工作区标题行容器、左右分组、模式图标按钮（日历/列表双图标、微凹分组底座、当前模式强调色凸起高亮）、创建入口、日历侧 `<YYYY-MM>` 月份标签与左右前/后切换、今天/侧栏入口、移除 dock）；`src/styles/components/mobile.css`（仅标题行、模式组微凹底座与双图标激活态、紧凑按钮间距与不拉伸的月份标签、窄屏压缩、安全区与 dock 移除规则，不改任务行几何）；`src/i18n/locales/zh.json`、`src/i18n/locales/en.json`（入口名称/状态）；对应测试与由构建生成的 `styles.css`。任务模式的筛选、排序、平铺/层级、搜索和 `⋯` 内动作由 TSK-147 接入本票建立的标题行。
- 公开测试入口 · `tests/mobileWorkspace.test.ts`（模式切换、入口顺序、日期与偏好保留、模式组微凹底座、紧凑按钮宽度与月份标签不拉伸）、`tests/mobileV3.test.ts`（日期模型回归）、`npm run test:visual`（320/390/430 布局回归）、`npm run verify`；按 [验证清单](../agents/validation.md) 在真实 Obsidian 手机端记录底栏、安全区和软键盘证据。
- 可观察验收 · 390/430px 下无插件底部 dock；任务常规左组依次为模式图标按钮、创建、筛选、排序、平铺/层级、`⋯`，右组为搜索、侧栏入口；日历常规左组依次为模式图标按钮、创建、`<` 前切换、可点 `YYYY-MM` 月份标签（如 `2026-12`）、`>` 后切换、`⋯`，右组为今天、侧栏入口。模式按钮为单个图标按钮，内并列日历与列表图标，两图标共用轻微凹陷的分组底座，当前模式图标以强调色填充并轻微凸起、另一图标弱化，不再有滑动轨道/滑块；前切换位于月份左侧、后切换位于月份右侧，前后切换沿用现有日期步进语义。标题行按钮紧凑排列、不留额外间距，且不拉伸填充工具栏（剩余宽度留在左右两组之间）：`YYYY-MM` 月份标签按文本宽度自适应（约 54–64px，含少量内边距）并紧邻左右前/后切换，390/430px 下常规图标按钮约 36px 宽、模式按钮约 46px 宽，≤350px（含 320px）时分别压缩至约 30px/42px，高度均保持 44px，日期标签可略缩字号；所有固定入口始终直接显示、不滚动、不重叠、不换行，且不被 Obsidian 原生底栏、Home 指示条或安全区遮挡。模式图标按钮可点按/键盘操作并即时切换，任务模式原“任务”标题被按钮取代；日历创建继承选中日，任务模式创建默认未排期；切换保留当前日期与列表偏好。平板、手机右侧栏与共享 `MobileRow` 保持当前行为并回归。
- 真实前置 · 无新增 `Depends-On`。复用本票已交付的移动隔离入口、独立日期侧栏和模式切换基础作回归；本票既有 partial 设备缺口不构成新专项代码前置。与 TSK-147 在 `MobileWorkspace.tsx`/`mobile.css`、与 TSK-195 在 `mobile.css` 存在同文件写入重叠，按实际合入顺序协调，不视为业务依赖。
- 剩余阻塞及解除 · 无需等待其它票才能开始；自动化与 Chrome 模拟可先做。最终需真实 Obsidian 手机端验证原生底栏、安全区、软键盘与读屏，证据回填本页后关闭本票。本票不修改 ADR-003。

- 2026-12-20 · partial → partial · 本会话实现已合入 `master` 未提交工作区：手机主工作区移除底部 dock，任务模式标题行左组依次为模式开关、创建、筛选、排序、平铺/层级、`⋯`，右组为搜索、侧栏入口；日历模式左组依次为模式开关、创建、可点日期标签、前后切换、`⋯`，右组为今天、侧栏入口。≤350px 图标按钮约 32×44，390/430px 为 44×44；切换保留当前日期与列表偏好。当前 `npm run verify` 沙箱外 12 步全通过（73 suites / 952 tests；lint 0 error / 67 warning；build、test:visual、bench:gantt、bench:browser 均通过）。保持 partial / needs-regression：真实 Obsidian 手机端的底栏遮挡、安全区、软键盘与读屏仍未取证。
- 2026-12-20 · partial → partial · 按用户反馈将标题行模式控件由滑动开关改为单个双图标按钮（日历/列表图标并列，当前模式图标高亮），移除轨道/滑块样式；日历模式左组改为 [模式] [创建] [<] [`YYYY-MM`] [>] [⋯]（前切换在月份左侧、后切换在月份右侧，月份补零如 `2026-12`），右组仍为今天、侧栏入口；任务模式顺序不变。同步修订本页写入范围与验收、[增量规格](../plans/2026-12-20-mobile-compact-workspace-spec.md) 及中英文 README。`npx jest tests/mobileWorkspace.test.ts tests/mobileV3.test.ts --runInBand` 36/36 通过；`npm run verify` 12 步全通过（73 suites / 952 tests；lint 0 error / 67 warning；build、test:visual、bench:gantt、bench:browser 均通过）。仍保持 partial / needs-regression：真实 Obsidian 手机端的标题行布局、触控热区与读屏尚未取证。

- 2026-12-20 · partial → partial · 按用户反馈将标题行模式切换改为与桌面视图选择器同款微凹分组底座（`color-mix` 底色 + inset 阴影），当前模式图标以强调色填充并轻微凸起、另一图标弱化；同时压缩标题行按钮横向间距：390/430px 常规图标按钮约 36px 宽、模式组 46px 宽，≤350px 分别约 30px/42px，高度保持 44px。同步修订本页写入范围与验收、[增量规格](../plans/2026-12-20-mobile-compact-workspace-spec.md) 及中英文 README。`npx jest tests/mobileWorkspace.test.ts tests/mobileV3.test.ts --runInBand` 36/36 通过；`npm run verify` 12 步全通过（73 suites / 952 tests；lint 0 error / 67 warning；build、test:visual、bench:gantt、bench:browser 均通过）。仍保持 partial / needs-regression：真实 Obsidian 手机端的标题行布局、触控热区与读屏尚未取证。

- 2026-12-20 · partial → partial · 按用户反馈修正日历标题行日期与 `<`/`>` 间距过大：左组与月份标签取消可增长，`.gc-mobile__top-left` 改为 `flex:0 1 auto`，月份标签由 `flex:1 1 44px; max-width:120px` 改为 `flex:0 1 auto; min-width:0; max-width:none; padding:0 6px`（≤350px 为 `padding:0 5px; font-size:12px`），按钮与月份标签均不拉伸，剩余宽度留在左右两组之间；按钮宽度保持 36/46px（≤350px 30/42px）。Chrome 实测 320/390/430px 下月份标签宽 58–64px、与左右箭头间距 0、无横向溢出。同步修订本页写入范围与验收、[增量规格](../plans/2026-12-20-mobile-compact-workspace-spec.md)、中英文 README 与 `tests/mobileWorkspace.test.ts`。`npm run verify` 12 步全通过（73 suites / 952 tests；lint 0 error / 67 warning；build、test:visual、bench:gantt、bench:browser 均通过）。仍保持 partial / needs-regression：真实 Obsidian 手机端的标题行布局、触控热区与读屏尚未取证。

- 2026-12-22 · 侧栏顶部年月固定为 YYYY-MM，按钮和月份靠左按内容宽度排列，主工作区不变。日期选择器仍保存完整日期，箭头保持逐日步进。组件测试先观察到 12月31日 而非 2026-12，修复后验证 2026-12-31 → 2027-01-01。Chrome 检查 270/314/390px 侧栏；Windows Obsidian 1.15.1 浅色移动模拟 314px，首个按钮距左边缘 8px，月份宽 66px，最后按钮右侧留 124px。待真机检查。
- 2026-12-22 · 与 TSK-139 同一构建 npm run verify 12 步通过（08c73113-f307-4d18-91a4-06ac5c945369）。本地宿主模拟截图 artifacts/mobile-sidebar-date.png。未接入真机，保留 partial / needs-regression。

- 2026-12-22 · 按最新反馈调整侧栏分组。月份和前后箭头紧靠左侧，今天按钮出现时跟在日期组后；全屏与更多靠右，中间留空。旧布局在 270px 的左右分组测试失败。此前全靠左的截图已失效。
- 2026-12-22 · npm run verify 全部 12 步通过（37498307-eae2-446a-aaeb-246cd0b5c87e，76 套 1001 项）。Chrome 270/314/390px 两种日期状态通过。Windows Obsidian 1.15.1 移动模拟，314px 侧栏左 8px，月份宽 66px，全屏与更多起点分别为 248/277px，右 8px，今天按钮出现后位置不变。截图 artifacts/mobile-sidebar-aligned.png。未做真机触屏验收。
