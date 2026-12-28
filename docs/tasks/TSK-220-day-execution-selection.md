# TSK-220 按日期识别当前事项和下一项

Status: done
Priority: P1
Area: 视图
Depends-On: TSK-218
Related: TSK-215
Verification: verified
Closed: 2026-12-27

## 目标与来源

按日期识别当前事项和下一项

来源 · R07 / TSK-215

## 验收

待确认验收范围与复现步骤

## 进展

- 2026-12-25 登记。

- 2026-12-25 · open → in-progress · 集成接线与回归（集成负责人）：TSK-220 的 `DayExecutionSelection` / `useDayExecutionSelection` / `DayExecutionSelectionSlot` / `DayExecutionSelection.css` 模块未改，经统一接线入口 `src/ui/views/dayExecutionWiring.ts` 的 `wireDayExecutionSlots()` 注册；`main.ts` 在 onload 调用一次、onunload 清理；起止字段经 settings 与 DayView 的 ganttStartField / ganttEndField 同源，focus 输入预留给 TSK-222。样式在 `src/styles/main.css` 排在 `day-projects.css` 之后。核对并补齐中断编辑：`main.ts` 原先只有导入与字段、缺少 onload 调用与 onunload 清理，本轮已补齐。证据：新增 `tests/dayExecutionIntegration.test.ts` 8 例（真实 DayView + 合成任务/内存库，覆盖当前与下一项经真实接线挂载、重叠固定、快速随想/日记串联、跨窗口与日期切换等）与 `tests/dayExecutionEntry.test.ts` 1 例（真实插件 onload 注册 / onunload 清理）；`tests/dayExecutionWiring.test.ts` 8 例、`DayExecutionSelection.test.ts`、`DayExecutionSelectionSlot.test.ts` 全通过；tsc、本票及集成文件 lint、check:rules 通过。未做：真实 Obsidian 宿主验收与 R07-A8 跨视图回归；真实专注开始/暂停/完成后的结算由 TSK-222 接入并关闭 R07-A1。故 Verification 记 needs-regression。

- 2026-12-25 · in-progress → in-progress · 修复审查缺陷 D-R07-2（审查报告 `.sugar/outputs/verify/r07-review-938D4ADC/REPORT.md`，与 TSK-221 共同口径）。「今天」一直按配置时区判定，而选择器的 `minutesOfDay` 读系统本地时分：配置时区 ≠ 系统时区且跨日 / 跨午夜时，视图按配置时区的今天渲染，自动当前项、时段进度与下一项却按本地时间判断，偏差可达数小时（审查探针 P2）。修复：`DayExecutionSelection.minutesOfDay` 改为配置时区挂钟分钟（与 `todayOf` 同口径，也与既有 `DayOverview` 的「现在」读法一致——任务时间字符串是用户所在时区的挂钟时间，时间轴画在对应挂钟位置，所以「现在几点」也取配置时区）；`currentTaskFromContext`（TSK-222 复用）与 `dayExecutionTodayKey` 同步统一。配置为跟随系统时结果不变，既有用例全部通过。证据：新增 `src/ui/views/__tests__/DayExecutionTimezone.test.ts` 12 例（改前 11 红；用例以 UTC 绝对时刻 + 配置偏移构造，不依赖运行机器时区）：配置时分、UTC+5:45 非整点偏移、23:59:59.999 / 00:00:00.000 午夜分日、探针 P2（伦敦 01:30 时 09:00 的 A 不被选为当前项）、同一时刻配置为 UTC+8 时仍在进行中、时段进度、跨日（本地 12-26 00:30 而伦敦 12-25 16:30，选中 12-25 仍是今天且当前项为 16:00 的任务）、同一时刻浏览伦敦的明天不推导、Hook 层 `active` / `nowMin` 一致。不改时间线画布 now line（`dayFollowZoom.ts`）等其他视图日期语义。

- 2026-12-25 · in-progress → in-progress · 修复复审残余 D-R07-2（2b / 2m，复审报告 `.sugar/outputs/verify/r07-review-05F5437F/REPORT.md`，与 TSK-221 同一轮）。上一轮把选择器「现在几点」改成配置时区挂钟，与时间线画布现在线（系统本地时分）分属两套基准，配置时区 ≠ 系统时区时同屏两个「现在」：画布现在线穿过 A、面板却说无当前项。裁定依据：日期解析契约——任务时间由 `createDate` 以 `new Date(y,m,d,h,min)` 解析成**系统本地** Date，画布按该 Date 相对选中日本地午夜落点；设置说明只承诺配置时区「影响今天的判定和日历高亮」，不改变解析基准。因此上一轮是单边改面板，本轮撤回并统一：新增 `dayMinuteOf(day, now)`（相对选中日、系统本地时分、不钳制），选择器 hook、`dayExecutionCurrentTask`、`currentTaskFromContext`、`DayOverview` 的「现在」全部改用它；`minutesOfDay` 恢复为纯本地时分。配置时区仍只决定「今天」（`todayOf` / `resolveDayMode`，保留设置与默认跟随系统）；相对选中日使跨日（配置时区的今天 ≠ 系统日期）得到 ≥ 1440 或负值，当日时段自然全部已过 / 未开始，与画布一致。配置为跟随系统时与原始行为逐分钟一致。画布现在线：`DayTimelineCanvas` 新增可选 `nowMinute` 属性，仅桌面日视图传入（选中日为今天才画，分钟相对选中日，整体过去或未到不画），缺省仍为原共享行为，侧栏每日时间线不变；周 / 月 / 甘特视图未改，Markdown 未迁移，全局语义未变。证据：`src/ui/views/__tests__/DayExecutionTimezone.test.ts` 按契约重写为 14 例（真实解析 + 内存 vault 写回重读）；`tests/dayExecutionWiring221222.test.ts` 新增 4 例生产挂载（真实 DayView 读画布现在线像素位置）：2m 配置 UTC+0 / 系统 09:30 画布与面板同为 A、2b 配置 UTC-5 时 12-25 是配置时区的明天则画布不画线且面板不推导、配置 UTC+7 同日偏移一小时同为 09:30 且进度 30/60、跨日半小时偏移（伦敦今天 12-25、系统 12-26 00:30）面板无当前项且待处理列出全部时段，改前 3 红。遗留：真实宿主下配置时区 ≠ 系统时区的核对仍只有 jsdom 证据。

- 2026-12-25 · in-progress → in-progress · 复审 v3 核对（复审报告 `.sugar/outputs/verify/r07-review-84E37D7C/REPORT.md`），本票代码未改。探针 2t 证实上一轮 D-R07-2 同屏分裂已修复：配置 UTC+0、系统 09:30 时面板 570 = 画布现在线 570 = 跟随 570，当前项同为 A；2q / 2r 跨日场景面板无当前项、现在线 null 一致。D-R07-2 标记「修复，宿主未验」。遗留：跨日时跟随仍按本地绝对时分定位而现在线不画，未在宿主验证（A5）。

- 2026-12-27 · in-progress → done · 终验关闭（证据汇总 `.sugar/outputs/verify/r08-d5d7-82F04D29/REPORT.md` §6）。通过条件逐条对证据：重叠保留有效当前项、最近开始、固定覆盖自动、专注 / 暂停优先于固定、结束回固定、跨日期浏览固定仍有效、下一项与空态——真实宿主 `r07-final-F6FFE8CA/exec` W0–W19 与 `a1` 16/16；「遗留：配置时区 ≠ 系统时区只有 jsdom 证据」已由同轮 `tz` 17/17（UTC±14 跨日、UTC+0 / +5:45 同日、现在线与面板同一像素、待处理正确）关闭；真实专注开始 / 暂停触发由 TSK-222 宿主用例覆盖。范围外：自然午夜固定失效无法等待（按本票约定以模拟时钟用例确认）。

规格 · [R07](../plans/2026-12-25-desktop-day-execution-spec.md) · [ADR-004](../adr/ADR-004.md)

## 验收与通过条件

覆盖 R07-02、R07-01 的当前/下一项定位、R07-A1 的自动与手动部分及 R07-A7 的活动过滤。以 A 09:00–10:00、B 09:30–11:00 验证重叠保留有效当前项，否则取最近开始，结束点不再有效。固定可越过时段，完成、取消、解除或午夜时失效；浏览其他日期不清当天固定。下一项选最早有效未来时段并排除固定或已关联事项。时段进度限制在 0 至区间长度，空态及冲突提示可见。

从日视图时间块详情、固定按钮与面板当前及下一项入口操作，扩展 [日视图挂载测试](../../tests/dayViewNarrowLayout.test.ts)和 [时段模型测试](../../src/ui/views/week/__tests__/timelineModel.test.ts)。测试可用模拟时钟和会话输入确认选择契约，真实专注开始/暂停触发由 TSK-222 完成并关闭 R07-A1。

## 实现与写入范围

负责执行面板的选择、固定、重叠、进度和下一项部分，向专注集成提供已关联活动或暂停会话的优先输入。沿用 TSK-218 的详情与定位接口。

## 前置和解除条件

需 TSK-218 提供并验证执行面板及详情的接入点。该票尚待实现，接口通过挂载测试后解除。
