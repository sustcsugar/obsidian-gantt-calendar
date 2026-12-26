# TSK-221 处理已过时段并保存重排或延长

Status: in-progress
Priority: P1
Area: 视图
Depends-On: TSK-218
Related: TSK-215
Verification: needs-regression

## 目标与来源

处理已过时段并保存重排或延长

来源 · R07 / TSK-215

## 验收

待确认验收范围与复现步骤

## 进展

- 2026-12-25 登记。

- 2026-12-25 · open → in-progress · 集成接线与回归（集成负责人）：`DayExecutionSchedulePanel` 经统一接线入口 `wireDayExecutionSlots()` 注册为 `day-execution-schedule`（order 30，仅今天执行模式），`main.ts` onload 接线、onunload 清理；`src/styles/main.css` 在 `day-projects.css` 之后引入 `day-execution-schedule.css`。完成入口在写回成功后经 `onCompleted` 回调结算关联专注会话（失败不回调）；待处理项标题补为可点的「详情」入口（R07-01，复用 `DayExecutionContext.openItem`，只读/虚拟项保持纯文本，不新增写回路径）。证据：定向 `tests/dayExecutionWiring221222.test.ts` 10 例（真实 DayView 下四区块顺序、待处理面板渲染与三入口、写回成功/失败/其他任务与重复回调结算语义、dispose 后无残留）、`src/ui/views/__tests__/DayExecutionSchedulePanel.test.ts` 新增标题打开详情用例；全量 Jest 133 套件 1593 例通过；`tsc`、`eslint .`（0 错误 / 49 警告基线）、`check:rules` 通过。未做：真实 Obsidian 宿主 1.15.1/1.16.2 的 R07-A3/A4/A7 与完整 R07-A8（午夜延长与 day/time 转换边界、可写失败提示、触控、分离窗口），故 Verification 记 needs-regression。

- 2026-12-25 · in-progress → in-progress · 修复审查缺陷 D-R07-2 / D-R07-4（审查报告 `.sugar/outputs/verify/r07-review-938D4ADC/REPORT.md`）。D-R07-2（中）：待处理与延长 / 重排的「现在」读系统本地时间，而「今天」按配置时区判定（与 TSK-220 同一问题）。修复：`buildDayScheduleModel` 的「今天」改为配置时区日键比较，`isToday` 不再因本地日期不同而误判；「已过」改为比较挂钟分钟（任务结束相对当日午夜的分钟 vs 配置时区「现在」分钟），不再用本地时间戳相减；延长基准取 `max(现在, 原结束)` 的挂钟分钟；重排默认起点与「不早于现在」校验均按配置时区挂钟。配置为跟随系统时结果不变。证据：`src/ui/views/__tests__/DayExecutionTimezone.test.ts` 中待处理与午夜 / 延长 / 重排用例（伦敦 23:50 延长 15 分钟 → 次日 00:05；10:20:30 向上取整到 10:25；23:59 起点落在当日最后一分钟），改前全红。D-R07-4（低）：`findScheduleConflicts` 同任务排除条件与注释相反，原条件只在双方都不是虚拟实例时才排除，恰好把「周期实例与本体」这一注释描述的情况漏掉；探针证实重排周期任务本体跨入次日时会把它自己次日的虚拟实例报为冲突。修复：同文件同行即视为同一事项，不再附加虚拟实例条件。生产接线 `context.tasks` 不含虚拟实例，故此前不触发，属潜在误报。证据：`DayExecutionSchedule.test.ts` 新增 2 例（改前 1 红，另 1 例为不同行真实任务仍正常报冲突的对照）。遗留：规格 R07-05「周期虚拟实例遵守既有只读限制」——待处理区块当前对虚拟实例是「不显示」而非「可见但只读」，需产品确认是否为预期，本轮未改。

- 2026-12-25 · in-progress → in-progress · 修复复审残余 D-R07-2（2d–2k 延长 / 重排，复审报告 `.sugar/outputs/verify/r07-review-05F5437F/REPORT.md`，与 TSK-220 同一轮）。上一轮把「已过」、延长基准、重排起点改成配置时区挂钟，而非整点或跨日偏移下与任务时间（系统本地 Date）错位数小时（探针 2e / 2g / 2h / 2i / 2j：UTC+5:45 延长 15 预期 10:35 得 08:20）。按日期解析契约撤回：「已过」、延长基准 `max(现在, 原结束)`、重排「不早于现在」与默认起点全部恢复为系统本地绝对时间戳 / 时分（任务与「现在」同一基准，即原始已验收实现）；只保留「今天」按配置时区日键判定（面板仅在执行模式渲染，待处理的 isToday 须与之一致）。证据：`DayExecutionTimezone.test.ts` 新增写回重读用例——10:20 延长 15 预览 10:35、提交后重读 10:35（配置 UTC+5:45 不影响读数）；23:50 延长 15 → 次日 00:05 写回含 `2026-12-26 00:05`；10:20:30 重排默认 10:25、写回失败不半写（文件原样）、成功后重读起止一致；23:59 起点落在当日最后一分钟；待处理「已过」按绝对时间戳（进行中与未开始不进入）。跨日半小时偏移见 TSK-220。全局语义与其他视图未改。

- 2026-12-25 · in-progress → in-progress · 复审 v3 核对 2r 与虚拟项只读（复审报告 `.sugar/outputs/verify/r07-review-84E37D7C/REPORT.md`），代码未改。2r：选中日是配置时区的今天、系统已跨到 12-26 00:30 时，面板无当前项、画布不画现在线，而待处理列出当日全部时段。用实际本地时间戳核对已结束条件：待处理用 `block.end.getTime() > now.getTime()`，任务与「现在」都是 `createDate` 解析出的系统本地 Date，09:00 与 18:00 的段在系统 12-26 00:30 的确都已结束，逾期分钟按实际时间差（A 为 870 分钟）——符合 R07-04「今天已结束且未完成、未取消的时段单列待处理」；复审已自行勘误「B 尚未到」是挂钟思维的预期错误。行为符合规格，**仅记录，不扩大时区改造**。证据：`DayExecutionTimezone.test.ts` 新增 2 例（2r 全部已过 + 同日对照，未来段不进入）。虚拟项只读保持：`proposeExtension` / `proposeReschedule` 对虚拟实例返回拒绝、本体可延长且预览正确、生产接线的 `context.tasks` 不含虚拟实例故待处理只可能有本体；新增 1 例锁定。遗留：execution 模式下待处理与当前项对「现在」的解读不同（本地 00:30 vs 配置挂钟 16:30）是「今天按配置时区、几点按系统本地」的必然结果，不违反设置承诺；虚拟实例在待处理中「不显示而非可见只读」仍为产品裁定项。

规格 · [R07](../plans/2026-12-25-desktop-day-execution-spec.md) · [ADR-004](../adr/ADR-004.md)

## 验收与通过条件

覆盖 R07-04、R07-05、R07-01 的待处理入口，R07-A3、R07-A4 及 R07-A7 的待处理状态。今天已过且未完成/未取消的时段有完成、重排和延长入口。10:20 将 09:00–10:00 延长 15 分钟，预览 09:00–10:35，检测原结束至新结束之间的冲突。10:35 紧邻无冲突，冲突需显式确认，预览失效、取消或失败无半写。整块拖至 16:00 保留至 17:00，检查原 Markdown 起止，计划日期无新增。缩放端点、全天转换、自定义字段、虚拟周期、不可写任务及刷新其他视图均核对。

公开入口为日视图待处理项/时间块详情、变更确认及实际画布拖放。用合成笔记和 [时间线手势](../../tests/timelineGestures.test.ts)、[日视图挂载](../../tests/dayViewNarrowLayout.test.ts)、[任务写回](../../tests/taskUpdater.test.ts)、[甘特写回](../../tests/ganttWriteback.test.ts)验证写回、重开和错误恢复。完整 R07-A8 由父票验收。

## 实现与写入范围

负责待处理、重排/延长对话框与日视图排程提交，复用 [DayTimelineCanvas](../../src/ui/views/week/DayTimelineCanvas.tsx)和 [任务写回服务](../../src/tasks/taskUpdater.ts)。普通完成沿用现有任务动作，关联专注由 TSK-222 验证实际写回结果。与 TSK-219 都触及画布时按独立变更顺序合并，重跑两套画布验收。

## 前置和解除条件

TSK-218 尚未提供已验证的详情和执行面板。另需用合成笔记确认午夜延长及 day/time 转换允许范围和不可写提示，原型仅演示 08:00–20:00。当前字段与行为无法推出统一跨午夜规则；确定边界及可观测失败提示后，完整验收才可关闭。
