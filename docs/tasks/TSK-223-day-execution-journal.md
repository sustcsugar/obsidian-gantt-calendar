# TSK-223 在执行面板按日速记并按需打开日记

Status: done
Priority: P1
Area: 视图
Depends-On: TSK-218
Related: TSK-215
Verification: verified
Closed: 2026-12-27

## 目标与来源

在执行面板按日速记并按需打开日记

来源 · R07 / TSK-215

## 验收

待确认验收范围与复现步骤

## 进展

- 2026-12-25 登记。

- 2026-12-25 · open → in-progress · 集成接线与回归（集成负责人）：TSK-223 的 `DayExecutionJournal` / `DayExecutionJournalIme` / `DayExecutionJournalPanel` / `DayExecutionJournalQuickMemoSlot` / `day-execution-journal.css` 模块未改；由 `wireDayExecutionSlots()` 注册「快速随想」区块（id `day-execution-journal`，order 90），与 `DayView` 共享接线层持有的同一按日状态实例；`DayView` 在 `panelContent === 'journal'` 时把 `DayExecutionJournalPanel` 与既有 `EmbeddedNoteEditor` 并列渲染，面板打开期间编辑器容器保持挂载、只按 hidden 切换，公共样式补 hidden 覆盖与两区滚动布局；`src/styles/main.css` 引入独立样式 `day-execution-journal.css`。草稿与按日回顾在「执行 ↔ 日记 ↔ 收起」、切日期及跨窗口搬运（context.doc 驱动 IME 重绑）中留在原日期；缺日记不自动创建。证据：`tests/dayExecutionIntegration.test.ts` 8 例（真实 DayView + 合成库/内存 vault：随想经随想服务写入当日 memos、任务不改、按日草稿与回顾、编辑器容器节点保留、抽屉内由快速随想打开日记且焦点移开后 Esc 关闭归还触发按钮、跨窗口不重挂载、缺日记不自动建文件、中英双语文案）；`DayExecutionJournal.test.ts`、`DayExecutionJournalStyles.test.ts`、`tests/memoLocalCapture.test.ts` 通过；tsc、本票及集成文件 lint、check:rules 通过。未做：真实 Obsidian 宿主宽/窄 leaf、IME、分离窗口、深浅主题与焦点实测（R07-A8）；与 TSK-222 的共享专注会话联合验收（同一会话跨执行/日记不中断）；故 Verification 记 needs-regression。

- 2026-12-25 · in-progress → in-progress · 修复审查缺陷 D-R07-5 之一（审查报告 `.sugar/outputs/verify/r07-review-938D4ADC/REPORT.md`）：`DayExecutionJournal.memosOf` 原返回内部数组引用，与已有拷贝的 `snapshot()` 不一致，调用方改动会污染已保存列表（现有调用方只读，未触发）。修复：返回 `slice()` 副本。证据：`DayExecutionJournal.test.ts` 新增 1 例（改前红：清空并伪造后仍读到原列表）。D-R07-5 另两项按证据处理未改：待处理区块对虚拟实例「不显示而非可见只读」属产品确认项（见 TSK-221）；`DayView` 中 `slot.when(executionContext)` 重复解析当前项为性能观察项，n 为任务数、每次渲染一次，无实际影响。

- 2026-12-27 · in-progress → done · 终验关闭（证据汇总 `.sugar/outputs/verify/r08-d5d7-82F04D29/REPORT.md` §6）。通过条件逐条对证据：随想写当日 `## memos` 不建时段、切日不串写、日记宽窗替换 / 窄窗抽屉、Esc 焦点归还、缺日记不自动创建、同一会话跨切日期 / 开关面板 / 日记 / 甘特不变——真实宿主 `r07-final-F6FFE8CA`（exec J1–J14、X1–X3，re218 D3.a–k）；草稿与焦点跨明暗主题保留（本轮 D5 25/25）、跨设置变更保留（D7 19/19 + 真实控件 23/23，`82F04D29`）。范围外：真实 IME 候选窗（合成 CompositionEvent 已验）。残留（非条件项）：popout 内会话跨搬运未单独测（jsdom 跨窗口不重挂载 + 宿主 D2 搬运后抽屉已覆盖）。

规格 · [R07](../plans/2026-12-25-desktop-day-execution-spec.md) · [ADR-004](../adr/ADR-004.md)

## 验收与通过条件

覆盖 R07-07、R07-A6 的随想、日记、草稿和焦点，复核 R07-A8 的随想接入。在选定日输入随想和日记，将日记按需打开、切回执行、缩窄为抽屉、Esc 退出并恢复宽窗。草稿保留在原日期，切日后不会误写。记录随想不创建时段、不绑定任务。缺文件走显式创建或打开。抽屉恢复触发焦点，同一已启动的共享会话不中断。

公开入口为执行面板快速随想、日记按钮、日期导航和窄窗抽屉。扩展 [日视图挂载](../../tests/dayViewNarrowLayout.test.ts)，复跑 [随想本地捕获](../../tests/memoLocalCapture.test.ts)，以合成库及真实 leaf 验证草稿、IME、独立窗口与焦点。现有计时服务可验证切面板保留会话，父票在 TSK-222 后再跑从日视图关联任务的完整场景。

## 实现与写入范围

负责执行面板内按日随想和日记内容的生命周期、宽窗替换和窄窗抽屉，复用 [随想入口](../../src/ui/components/MemoStrip.tsx)与 [日记编辑器](../../src/views/EmbeddedNoteEditor.ts)。不接管随想数据架构或既有计时会话。TSK-213 继续跟踪通用随想功能。

## 前置和解除条件

TSK-218 的面板内容槽、leaf 宽窄与日期契约待验收。需先确认真实编辑器保存和草稿语义，适配现有能力；桌面切换用例通过后才可报告产品验收。
