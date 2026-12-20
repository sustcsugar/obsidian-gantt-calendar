# TSK-195 手机紧凑任务行与零缩进

Status: partial
Priority: P1
Area: 移动端
Related: TSK-145,TSK-146,TSK-147,TSK-182,TSK-186
Verification: needs-regression

## 目标与来源

手机紧凑任务行与零缩进

来源 · 移动端紧凑工作区增量规格 · Q1 Q2 Q8 Q9 · REQ-1 REQ-2 · AC-1 AC-2

## 验收

两种手机主模式任务行最多两行、最小可见高 44px、背景贴合行盒；所有层级复选框标题日期统一左缘，无深度缩进、引用竖线或左侧箭头槽，父项箭头移至行尾且折叠、长按、递归、筛选上下文与写回语义保持；桌面、侧栏、平板、手机右侧栏和共享 MobileRow 不回归

## 进展

- 2026-12-20 登记。

- 2026-12-20 · needs-triage → ready-for-agent · 拆票完成：两种手机主模式共享紧凑任务行，所有层级统一左缘并可验收；无新硬前置，分项写入范围与回归边界见专项交接。

## 专项实施交接 · 2026-12-20

- 规格与覆盖 · [移动端紧凑工作区与标题栏入口实施规格（增量）](../plans/2026-12-20-mobile-compact-workspace-spec.md) · Q1 Q2 Q8 Q9 · REQ-1 REQ-2 · AC-1 AC-2。Q1 限定改动为手机主工作区的日历模式与任务库模式，其余区域只回归。
- 结果 · 两种手机主模式共享同一紧凑行表达，日历与任务库中任意层级都统一左缘。任务行高度和背景由真实行盒决定，层级数据与触控语义不因视觉扁平化而丢失。
- 写入范围 · `src/ui/mobile/TaskRows.tsx`（新增仅手机主工作区使用的紧凑行变体或作用域，保留共享 `MobileRow` 在手机右侧栏和平板的当前行为）；`src/ui/mobile/MobileAgenda.tsx`、`src/ui/mobile/MobileLibrary.tsx`（接入紧凑行；任务库层级列表接入零缩进口径）；`src/ui/mobile/MobileWorkspace.tsx`（仅在需要传递主工作区作用域或行变体时改接线，不改标题行入口）；`src/ui/components/TreeList.tsx`（仅手机主工作区变体的行槽位、零缩进与行尾箭头结构，桌面任务视图/侧栏输出不变）；`src/styles/components/mobile.css`、`src/styles/base.css`（仅手机主工作区行列规则，不改桌面/侧栏/平板/手机右侧栏选择器）；`src/i18n/locales/zh.json`、`src/i18n/locales/en.json`（新增或调整可访问名称）；对应的移动端、树形与样式测试。构建脚本同步 `styles.css`，实施时不得回退当前工作区已存在的 `TreeList`/`TaskCard`/`TaskView`/`base.css` 改动。
- 公开测试入口 · `tests/mobileWorkspace.test.ts`、`tests/mobileV3.test.ts`（手机主工作区日历/任务库与行渲染）、`tests/calendarHierarchy.test.ts`（树结构与共享 `TreeList` 回归）、`tests/listProjection.test.ts`（层级/筛选/排序语义）、`npm run test:visual`（390×844 改前/改后行盒与可见数量）、`npm run verify`；按 [验证清单](../agents/validation.md) 在真实 Obsidian 手机端补 320/390/430、横竖屏、安全区与触控证据。Chrome 模拟不能替代原生设备验收。
- 可观察验收 · AC-1：390×844 下用同一组合成任务对比改前基线，两种模式行盒最小高度 44px，背景完整贴合行盒，无旧 `min-height: 54px`、45px 级内层按钮、额外上下 padding 或 `flex-wrap` 造成的空白带；最多两行信息，标题单行截断，有日期/时间时第二行小字，无日期/时间时单行垂直居中；旗帜和标签在行内右侧且不换行；相同视口与数据下完整可见任务数多于基线；勾选、标题、旗帜、标签热区不重叠。AC-2：父→子→孙、8 层、跨文件父项、长标题下，所有层级复选框/标题/日期左缘同一基线（允许 1px 误差），不存在按深度缩进、父子引用/连接线或左侧 44px 箭头空槽；父项箭头位于行尾且标题加粗，叶子不预留箭头位置；展开/折叠仍改变可见行；长按路径、递归操作、筛选上下文弱化、父项进度、状态色保留；操作前后笔记字节与行号不变。
- 真实前置 · 无 `Depends-On`，拆票完成即可实施。复用 TSK-145/146/147/182/186 已存在或正在实现的移动壳、日程、任务库与树组件，不把它们各自的 partial 历史缺口当作本票硬前置。与 TSK-145/147/186 共享 `TreeList`/`TaskRows`/`mobile.css`，属于并行写入冲突，按实际合入顺序串行并重跑回归；业务上用 `Related` 关联。TSK-186 最终行尾触控验收依赖本票落地。
- 剩余阻塞及解除 · 无已知产品待决项，自动化与 Chrome 可先做；真实设备布局/触控证据属于最终验收条件。实施时必须同步修订 [ADR-003](../adr/ADR-003.md)，记录手机主工作区零缩进、无父子引用/树线、无左侧箭槽、父项箭头行尾的范围例外，并明确桌面、侧栏、平板与手机右侧栏维持原规则。本轮只登记任务票，不修改 ADR 或实现。
- 第一动作 · 先补 AC-1/AC-2 的失败行为/样式测试，确认现有 54px 行高、缩进、引用/树线和 44px 左槽分别由哪条断言捕获，再在现有未提交改动上增量实现。

- 2026-12-20 · ready-for-agent → partial · 本会话实现已合入 `master` 未提交工作区：日历模式与任务库模式共享紧凑任务行，行盒最小 44px、背景贴合、无多余内层 padding 与缩进；所有层级复选框、标题和日期共用左缘，不画树线、不保留左侧箭头槽，父项箭头移到行尾、叶子不占位，桌面/侧栏/平板/手机右侧栏继续使用原规则；ADR-003 已同步加入手机主工作区例外。`npm run verify` 沙箱外 12 步全通过（73 suites / 952 tests；lint 0 error / 67 warning；build、test:visual、bench:gantt、bench:browser 均通过）。保持 partial / needs-regression：真实 Obsidian 手机端 320/390/430、横竖屏、安全区、可读性与触控热区验收尚未完成。
