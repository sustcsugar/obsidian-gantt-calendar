# 文档导航与技术复核

2026-12-15 · 对照基线 `7f2f32b`。日常开发从[项目约定](../AGENTS.md)、[开发导航](agents/development.md)、[验收清单](agents/validation.md)和[当前任务](../TODO.md)进入。产品能力见[中文说明](../README_zh.md)。

## 顶层报告复审 · 2026-12-15

两轮共复审 13 份 report、性能实测和数据链路审查。飞书同步与 UI 指南见下方时间线。先登记缺项，再归档旧基线。下表列出本轮去向。新登记项需要分诊，原报告的可选方案不代表当前承诺。

| 报告 | 结论与未结项 |
|---|---|
| [弹窗性能](archive/report-modal-open-perf-2026-09-17.md) | 归档。原文 §7.6 已确认修复，motion.ts 的弹窗仍为透明度过渡。焦点管理另见 [TSK-052](tasks/TSK-052-focus.md)。 |
| [启动阻塞](archive/report-startup-layout-block-2026-09-23.md) | 归档。异步挂载、批量首扫、失败兜底与窗口预筛已有测试。冷启动计时 [TSK-014](tasks/TSK-014-engine-qa.md)，标签剪枝 [TSK-089](tasks/TSK-089-prune.md)，农历重复转换 [TSK-102](tasks/TSK-102-lunar.md)。 |
| [全量审查](archive/report-full-review-2026-12-13.md) | 归档。§8 的缓存键、Collator、行索引、窗口化、CI 已有实现。排序计数 [TSK-061](tasks/TSK-061-sort.md)、拖动预览 [TSK-007](tasks/TSK-007-drag-preview-in-react-state.md)、自定义状态 [TSK-065](tasks/TSK-065-custom-status.md)、可达性与样式 [TSK-050](tasks/TSK-050-tokens.md) 至 [TSK-052](tasks/TSK-052-focus.md) 和 [TSK-074](tasks/TSK-074-accessibility.md) 至 [TSK-077](tasks/TSK-077-unused-css.md)、设置与列表 [TSK-048](tasks/TSK-048-settings.md)、[TSK-049](tasks/TSK-049-virtual-list.md)。工程和交互缺项 [TSK-109](tasks/TSK-109-bundle-size.md) 至 [TSK-115](tasks/TSK-115-rescan.md)、[TSK-119](tasks/TSK-119-write-coverage.md) 至 [TSK-121](tasks/TSK-121-tooltip-runtime.md)。同步 [TSK-056](tasks/TSK-056-sync-tests.md)、[TSK-057](tasks/TSK-057-sync-engine.md)、[TSK-066](tasks/TSK-066-sync-safety.md)、[TSK-116](tasks/TSK-116-sync-retry.md) 至 118，触屏 [TSK-085](tasks/TSK-085-gesture-qa.md)。 |
| [性能实测](archive/perf-100x-2026-12-13.md) | 归档。未窗口化的判断已过时。月视图重复遍历 [TSK-008](tasks/TSK-008-month-model-per-week-rescan.md)，负缓存 [TSK-009](tasks/TSK-009-parse-no-mtime-gate-no-negative-cache.md)，行号漂移 [TSK-005](tasks/TSK-005-line-drift-event-storm.md)，写回复核 [TSK-001](tasks/TSK-001-writeback-base-cached-object.md) 至 [TSK-003](tasks/TSK-003-undo-content-as-description.md)。 |
| [数据链路](archive/review-data-pipeline-2026-12-13.md) | 归档。写回已经引入最新行重读和符号透传，需专项确认。余项复用 [TSK-001](tasks/TSK-001-writeback-base-cached-object.md) 至 [TSK-003](tasks/TSK-003-undo-content-as-description.md)、[TSK-007](tasks/TSK-007-drag-preview-in-react-state.md)、[TSK-009](tasks/TSK-009-parse-no-mtime-gate-no-negative-cache.md)、[TSK-010](tasks/TSK-010-residual-second-store-commit.md)、[TSK-061](tasks/TSK-061-sort.md)、[TSK-088](tasks/TSK-088-lookup.md) 至 092。旧报告负缓存编号以 [TSK-009](tasks/TSK-009-parse-no-mtime-gate-no-negative-cache.md) 为准。 |
| [甘特交互研究](archive/report-gantt-hierarchy-ux-review-2026-12-15.md) | 归档。保留竞品出处与设计依据。原先的显式端点优先建议已被范围并集取代，拖动改挂、组移动等只作 [TSK-108](tasks/TSK-108-rollup-options.md) 候选。 |
| [一期验收](archive/report-gantt-hierarchy-ux-validation-2026-12-15.md) | 归档。保留复现步骤。末尾是首轮发现，按正文复验结果判断。设备、键盘和跨窗测试见 [TSK-014](tasks/TSK-014-engine-qa.md)、[TSK-015](tasks/TSK-015-hierarchy-qa.md)、[TSK-017](tasks/TSK-017-tree-qa.md)。 |
| [引擎](archive/report-gantt-engine-2026-12-15.md) | 归档。保留当前排期与定位契约。随机编辑等价性 [TSK-012](tasks/TSK-012-gantt-incremental-insertion.md)，宿主体验 [TSK-014](tasks/TSK-014-engine-qa.md)，建模和全文搜索 [TSK-106](tasks/TSK-106-branch-update.md)、[TSK-107](tasks/TSK-107-search-cost.md)。 |
| [字段](archive/report-task-fields-2026-12-15.md) | 归档。保留现行格式。统一规则、行列诊断和局部无损写回分别为 [TSK-103](tasks/TSK-103-field-table.md)、[TSK-104](tasks/TSK-104-field-errors.md)、[TSK-105](tasks/TSK-105-field-range.md)。 |
| [工程验收](archive/report-project-2026-12-15.md) | 归档。保留迁移指纹、预算和反例。远端 CI 与 Linux 性能校准见 [TSK-124](tasks/TSK-124-linux-budgets.md)，设备验收见 [TSK-017](tasks/TSK-017-tree-qa.md)、[TSK-085](tasks/TSK-085-gesture-qa.md)，产品决定见 [TSK-079](tasks/TSK-079-derivative.md)、[TSK-080](tasks/TSK-080-cascade.md)、[TSK-084](tasks/TSK-084-scheduled-default.md)。 |

## 方案时间线

首列优先采用文件名或正文标注的方案日期，无明确日期时采用该路径首次入库日期。第二列为 Git 首次记录该路径的日期，可能晚于原稿。最早三份资料中的日期差异保留原样。README 和流程文件以现行版本为准。

基线共 176 份文档、记录与图示。下表列出 75 份，另有 99 个任务详情及[归档导航](tasks/README.md)、[编号登记簿](tasks/ids.txt)。历史方案收入 archive，保留文件名、正文和相互引用。历史命令、旧工单状态及发布授权仅对应当时。本轮追加归档五份报告、飞书算法和 UI 指南。核对范围为本地实现与测试，未连接飞书或复测真机。

| 方案日期 | 入库 | 文档 | 技术主题 | 当前核对与依据 |
|---|---|---|---|---|
| 2020-10-25 | 2020-10-25 | [README.md](../README.md) | 使用说明与路线图 | 保留。验证命令、显式关系、按根筛选与日期示例同中文对照。 [check-docs.mjs](../scripts/check-docs.mjs) |
| 2024-12-26 | 2026-01-06 | [plan-task-parser-refactor.md](archive/plan-task-parser-refactor.md) | 四步解析、格式判别与迁移 | 历史。step1–4 仍被调用。单行和批量解析共用入口，旧兼容入口不再适用。 [main.ts](../src/tasks/taskParser/main.ts) |
| 2024-12-26 | 2026-01-06 | [plan-task-status-system.md](archive/plan-task-status-system.md) | 自定义状态、符号、颜色 | 部分。设置与写回可配置，未识别符号可保留，解析映射仍有 TSK-065。 [checkboxSymbolRoundTrip.test.ts](../tests/checkboxSymbolRoundTrip.test.ts) |
| 2025-12-25 | 2026-01-06 | [plan-debug-priority-unchanged.md](archive/plan-debug-priority-unchanged.md) | 选择不更改时优先级变文字 | 已变更。旧优先级也经过 getPriorityEmoji，Dataview 走独立分支，旧弹窗已替换。 [taskSerializer.ts](../src/tasks/taskSerializer.ts) |
| 2025-12-26 | 2026-01-06 | [plan-bem-refactoring.md](archive/plan-bem-refactoring.md) | BEM 映射与迁移 | 部分。常量表已建，仍有硬编码，存量按表达式登记。 [lint-debt.json](../scripts/lint-debt.json) |
| 2025-12-26 | 2026-01-06 | [ref-refactoring-summary.md](archive/ref-refactoring-summary.md) | BEM 完成总结与工具栏尾项 | 历史。工具栏已由 React 接管，样式和类名仍有存量。 [Toolbar.tsx](../src/ui/components/Toolbar.tsx) |
| 2025-12-26 | 2026-01-06 | [report-regex-analysis.md](archive/report-regex-analysis.md) | 链接、文本、日期与状态正则收口 | 部分。集中规则和 lint 已落地，129 处历史表达式仍在基线。 [project-rules.mjs](../scripts/project-rules.mjs) |
| 2025-12-26 | 2026-01-06 | [report-task-card-refactor-v2-summary.md](archive/report-task-card-refactor-v2-summary.md) | 卡片样式方案 B | 历史。现用 gc-task-card 样式与视图预设，旧选择器和统计不能直接复用。 [task-card.css](../src/styles/components/task-card.css) |
| 2025-12-28 | 2025-12-28 | [plan-2025-12-28-toolbar-components-refactoring.md](archive/plan-2025-12-28-toolbar-components-refactoring.md) | 工具栏命令式拆分 | 替代。按钮、筛选和视图切换改由 React Toolbar 组织。 [Toolbar.tsx](../src/ui/components/Toolbar.tsx) |
| 2025-12-29 | 2025-12-29 | [ref-gantt-design-report2025-12-29.md](archive/ref-gantt-design-report2025-12-29.md) | 甘特图库与框架比选 | 历史。当前为自研 SVG，未引入候选甘特库。 [svgGanttRenderer.ts](../src/gantt/wrappers/svgGanttRenderer.ts) |
| 2025-12-29 | 2025-12-29 | [ref-task-genius2025-12-29.md](archive/ref-task-genius2025-12-29.md) | Task Genius 架构与交互研究 | 参考。当前项目有独立解析与视图装置，竞品建议不代表已接入外部实现。 [App.tsx](../src/ui/App.tsx) |
| 2025-12-30 | 2025-12-31 | [plan-gantt-improve-2025-12-30.md](archive/plan-gantt-improve-2025-12-30.md) | 复选框、点击跳转与日期拖动 | 部分。勾选与拖动仍在，有排期的标题改为定位，条体打开笔记。 [calendarHierarchy.test.ts](../tests/calendarHierarchy.test.ts) |
| 2026-01-06 | 2026-01-06 | [diagram-base-calendar-renderer.drawio](archive/diagram-base-calendar-renderer.drawio) | 基类三页架构图 | 替代。继承关系随旧基类退出，原图同报告保留。 [App.tsx](../src/ui/App.tsx) |
| 2026-01-06 | 2026-01-06 | [plan-debug-task-rebuild-strategy.md](archive/plan-debug-task-rebuild-strategy.md) | 以对象重建任务行 | 已演进。重建保留，写回前按最新行解析并检查冲突。撤销字段语义另见 TSK-003。 [taskUpdater.ts](../src/tasks/taskUpdater.ts) |
| 2026-01-06 | 2026-01-06 | [plan-task-card-component-design.md](archive/plan-task-card-component-design.md) | 卡片统一接口与预设 | 已演进。多视图共享 React 卡片，配置仍按视图拆分。 [presets](../src/components/TaskCard/presets) |
| 2026-01-08 | 2026-01-08 | [cache-refactoring-and-sync-plan.md](archive/cache-refactoring-and-sync-plan.md) | 缓存分层、多源与双向同步 | 部分。仓库、事件、数据源已分层，旧飞书引擎和统一编排仍并存，见 TSK-057、066。 [data-layer](../src/data-layer) |
| 2026-01-10 | 2026-01-11 | [report-tooltip-2026-01-10.md](archive/report-tooltip-2026-01-10.md) | 悬浮遮挡、缓存、重复悬停与失效引用 | 部分。共享内容与定位，命令式管理器仍检查节点存活。现有 Chrome 覆盖展示，未覆盖全部历史竞态。 [tooltipManager.ts](../src/utils/tooltipManager.ts) |
| 2026-01-11 | 2026-01-11 | [dataview-indexing-analysis.md](archive/dataview-indexing-analysis.md) | Dataview 式索引与增量解析 | 部分。现有 mtime 跳过在扫描环节，modify 逐行路径和空文件负缓存仍需 TSK-004、009。 [MarkdownDataSource.ts](../src/data-layer/MarkdownDataSource.ts) |
| 2026-01-12 | 2026-01-12 | [global-filter-analysis-report.md](archive/global-filter-analysis-report.md) | 全局标记的前缀与任意位置匹配 | 已核。当前对去空白内容做 startsWith，任意位置匹配未采用。 [step2.ts](../src/tasks/taskParser/step2.ts) |
| 2026-01-24 | 2026-04-30 | [code-review-analysis-2026-01-24.md](archive/code-review/code-review-analysis-2026-01-24.md) | Promise、异步、弃用与社区规则 | 历史。实跑当前 ESLint 无错误，旧扫描计数不再适用。未复跑当年的外部审查器。 [eslint.config.mjs](../eslint.config.mjs) |
| 2026-01-25 | 2026-01-25 | [fix-global-filter-loss-real-solution.md](archive/fix-global-filter-loss-real-solution.md) | 编辑丢失全局标记 | 已变更。序列化会从设置读取标记并重新拼入。未逐项复测每个宿主入口。 [taskSerializer.ts](../src/tasks/taskSerializer.ts) |
| 2026-04-29 | 2025-12-27 | [BaseCalendarRenderer-分析报告.md](archive/BaseCalendarRenderer-分析报告.md) | 日历视图基类 | 替代。BaseCalendarRenderer 和 BaseViewRenderer 均无现行类定义，React 挂载壳已接管。 [GCMainView.ts](../src/GCMainView.ts) |
| 2026-04-29 | 2025-12-29 | [frappe-gantt-implementation-summary.md](archive/frappe-gantt-implementation-summary.md) | 早期 SVG 引擎接口与待实现项 | 替代。未使用 Frappe，交互、窗口化和日期定位已有新测试，旧接口表失效。 [ganttViewport.test.ts](../tests/ganttViewport.test.ts) |
| 2026-04-29 | 2026-01-06 | [plan-task-card-style-system-refactoring.md](archive/plan-task-card-style-system-refactoring.md) | 卡片样式优先级与分层 | 历史。方案 B 已有实施总结，当前规则以卡片样式文件为准。 [task-card.css](../src/styles/components/task-card.css) |
| 2026-04-29 | 2026-01-06 | [report-task-card-render.md](archive/report-task-card-render.md) | 基类渲染文本、Wiki 与链接 | 替代。旧基类已退场，React 卡片和 SVG 左栏分别处理描述。链接交互仍需按视图验收。 [TaskCard.tsx](../src/ui/components/TaskCard.tsx) |
| 2026-04-29 | 2026-01-06 | [report-task-card-rendering-analysis.md](archive/report-task-card-rendering-analysis.md) | 各视图卡片数据流 | 替代。旧 TaskCacheManager 和渲染器链路退出，现由 TaskStore 与视图状态驱动。 [calendarStore.ts](../src/ui/store/calendarStore.ts) |
| 2026-04-29 | 2026-01-06 | [report-task-manager.md](archive/report-task-manager.md) | TaskCacheManager 缓存架构 | 替代。当前无该类定义，扫描、订阅、更新和清理已分层。 [TaskStore.ts](../src/TaskStore.ts) |
| 2026-04-29 | 2026-04-29 | [feishu-sync-algorithm.md](archive/feishu-sync-algorithm.md) | 飞书推拉、冲突与删除 | 归档。GUID 与标题匹配、清理孤立 GUID 仍在。现行 v2 指纹纳入日期精度。方向限制、删除保护见 TSK-066，重试、匹配、字段清空见 TSK-116 至 TSK-118。 [FeishuTaskSync.ts](../src/data-layer/feishu-sync/FeishuTaskSync.ts) |
| 2026-04-30 | 2026-04-30 | [2026-04-30-cache-mechanism-opt.md](archive/plans/2026-04-30-cache-mechanism-opt.md) | 缓存失效、扫描与批量事件 | 部分。初扫批处理、缓存键迁移有测试，行号漂移事件仍需 TSK-005。 [taskRepositoryKeyMigration.test.ts](../tests/taskRepositoryKeyMigration.test.ts) |
| 2026-04-30 | 2026-04-30 | [2026-04-30-claude-code-review-deepseek-v4-pro.md](archive/code-review/2026-04-30-claude-code-review-deepseek-v4-pro.md) | 重复、废弃导出、监听与同步缺陷 | 混合。旧视图生命周期已重构，类型和清理有修复，遗留重复与同步风险见专项复核。 [TaskStore.ts](../src/TaskStore.ts) |
| 2026-04-30 | 2026-04-30 | [2026-04-30-i18n.md](archive/plans/2026-04-30-i18n.md) | 国际化选型与键校验 | 已演进。现用本地 i18n 和双语键检查，动态键和宿主热切换仍需人工确认。 [i18nKeyIntegrity.test.ts](../tests/i18nKeyIntegrity.test.ts) |
| 2026-04-30 | 2026-04-30 | [CODE_QUALITY_REPORT.md](archive/code-review/CODE_QUALITY_REPORT.md) | 格式判断、优先级、筛选重复 | 混合。determineTaskFormat 只找到一个函数定义，筛选状态集中，图标收口仍见 TSK-051。 [taskUpdater.ts](../src/tasks/taskUpdater.ts) |
| 2026-04-30 | 2026-04-30 | [code-quality-review-report.md](archive/code-review/code-quality-review-report.md) | 类名并存、未用样式、敏感配置 | 混合。新规则可拦截类名增量，未证明所有死样式或凭证风险已消除。不读取个人数据。 [lint-debt.json](../scripts/lint-debt.json) |
| 2026-04-30 | 2026-04-30 | [code-review-report-kimi2.6.md](archive/code-review/code-review-report-kimi2.6.md) | UI、状态色、重复映射与旧依赖 | 混合。前端主链已迁移，旧依赖表不再适用，样式对比度与重复图标留 TSK-075、051。 [package.json](../package.json) |
| 2026-04-30 | 2026-05-04 | [consolidated-code-quality-review.md](archive/code-review/consolidated-code-quality-review.md) | 四月综合审查与修复排期 | 混合。原五份输入一并保存。测试、CI、生命周期和同步分项见下文，评分不沿用。 [verify.mjs](../scripts/verify.mjs) |
| 2026-05-04 | 2026-05-04 | [DESIGN-apple.md](archive/DESIGN-apple.md) | Apple 视觉样式参考 | 参考。外部风格素材，现行视图基于项目样式体系。保留原文用于设计溯源。 [main.css](../src/styles/main.css) |
| 2026-05-08 | 2026-05-08 | [test-cases.md](../tests/test-cases.md) | 解析、同步、视图与农历回归清单 | 保留。旧类名与甘特操作有差异，手测矩阵仍有价值。不能由 Jest 通过推断外部同步和设备通过。 [validation.md](agents/validation.md) |
| 2026-05-21 | 2026-05-21 | [README_zh.md](../README_zh.md) | 中文使用说明与路线图 | 保留。核对双语命令和功能状态，显式引用与缩进识别分开。 [README.md](../README.md) |
| 2026-07-02 | 2026-07-03 | [2026-07-02-fix-lint-any-warnings.md](archive/superpowers/plans/2026-07-02-fix-lint-any-warnings.md) | 清理 any 与 lint 提示 | 历史。当前严格类型检查通过，5 条存量警告需按本次输出判断。 [tsconfig.json](../tsconfig.json) |
| 2026-08-20 | 2026-08-20 | [plan-react-full-refactor.md](archive/plan-react-full-refactor.md) | 全量 React 分期迁移 | 已演进。主视图、侧栏、弹窗已有 React 挂载层，设置和甘特 SVG 保留命令式边界。 [App.tsx](../src/ui/App.tsx) |
| 2026-08-21 | 2026-08-21 | [2026-08-21-ui-optimization-design.md](archive/superpowers/specs/2026-08-21-ui-optimization-design.md) | 令牌、动效与主题适配 | 部分。已有 motion 与主题样式。减少动态效果与硬编码清理留 TSK-076、050。 [main.css](../src/styles/main.css) |
| 2026-08-27 | 2026-08-27 | [code-review-2026-08-27-full-audit.md](archive/code-review-2026-08-27-full-audit.md) | 写回、飞书、缓存和 UI 的八月审查 | 混合。逐项复核见下文，旧文件行号已漂移。未覆盖的宿主问题继续保留。 [ganttWriteback.test.ts](../tests/ganttWriteback.test.ts) |
| 2026-08-28 | 2026-01-04 | [gantt-view-interaction-analysis.md](archive/gantt-view-interaction-analysis.md) | 甘特交互状态机与旧增量阈值 | 替代。现按行列窗口渲染，拖动和绘制分离，定位与筛选已有新规则。 [viewport.ts](../src/gantt/wrappers/viewport.ts) |
| 2026-08-28 | 2026-08-28 | [css-bem-review-2026-08-28.md](archive/css-bem-review-2026-08-28.md) | BEM、热图与 flatpickr 清扫 | 部分。依赖清单已无 flatpickr。类名债务和主题对比度仍有记录。 [lint-debt.json](../scripts/lint-debt.json) |
| 2026-08-28 | 2026-09-03 | [code-quality-performance-audit-2026-08-28.md](archive/code-quality-performance-audit-2026-08-28.md) | 身份、甘特虚拟化、侧栏与写回性能 | 部分。稳定身份与窗口化已落地，侧栏按需挂载，列表虚拟化和隐藏面板重算未结案。 [SidebarApp.tsx](../src/ui/sidebar/SidebarApp.tsx) |
| 2026-08-28 | 2026-09-03 | [tag-system-review-2026-08-28.md](archive/tag-system-review-2026-08-28.md) | 标签解析、树与胶囊一致性 | 部分。React 与命令式标签组件仍并存，层级筛选与文本解析分属不同路径，后置显示待 TSK-083。 [TagPillSpan.tsx](../src/ui/components/TagPillSpan.tsx) |
| 2026-09-03 | 2026-09-03 | [modern-ui-research.md](archive/modern-ui-research.md) | 月年视图和现代 UI 候选 | 参考。项目有本地月视图和年视图，外部方案为选型依据。 [MonthView.tsx](../src/ui/views/MonthView.tsx) |
| 2026-09-03 | 2026-09-03 | [plane-ui-research.md](archive/plane-ui-research.md) | Plane 交互与样式参数 | 参考。项目风格指南记录了落地范围，外部数值不作为当前硬性标准。 [ui-style-guide.md](archive/ui-style-guide.md) |
| 2026-09-03 | 2026-09-03 | [ui-style-guide.md](archive/ui-style-guide.md) | 视图风格与令牌 | 归档。圆角和五档混色仍匹配，[令牌表](../src/styles/tokens.css)定义 8 个热力基色，旧稿写 9 个。硬编码与可达性归入 TSK-050、TSK-074 至 TSK-077。 [main.css](../src/styles/main.css) |
| 2026-09-04 | 2026-09-06 | [plan-plugin-rename.md](archive/plan-plugin-rename.md) | 插件改名 | 未采纳。清单仍为 gantt-calendar 和 Gantt Calendar，无改名授权。 [manifest.json](../manifest.json) |
| 2026-09-05 | 2026-09-05 | [merge-report-2026-09-05.md](archive/merge-report-2026-09-05.md) | 合并顺序、分支及遗留项 | 历史。LF 规则、窄窗和触控入口已存在。移动端、同步与标签余项仍需验证。旧推送指令失效。 [.gitattributes](../.gitattributes) |
| 2026-09-11 | 2026-01-24 | [change.txt](../change.txt) | 版本变更记录 | 保留。v1.6.1 的时间画布、移动端与筛选持久化是版本历史。当前版本以清单为准。 [manifest.json](../manifest.json) |
| 2026-09-17 | 2026-09-17 | [report-modal-open-perf-2026-09-17.md](archive/report-modal-open-perf-2026-09-17.md) | 弹窗打开性能 | 归档。已有宿主挂载与性能修复记录，原耗时仅为历史样本，未重测宿主延迟。 [modalHost.ts](../src/ui/modals/modalHost.ts) |
| 2026-09-23 | 2026-10-08 | [report-startup-layout-block-2026-09-23.md](archive/report-startup-layout-block-2026-09-23.md) | 启动布局阻塞 | 归档。主视图先挂载再等待首扫，生命周期测试仍引用此报告。 [viewOnOpen.p0.test.ts](../tests/viewOnOpen.p0.test.ts) |
| 2026-10-12 | 2026-10-16 | [2026-10-12-full-improvement.md](plans/2026-10-12-full-improvement.md) | 十月分阶段改进 | 部分。T1–5、T17 已交付，T12 取消，T6–11、T13–16、T18 见索引。历史授权不延续。 [TODO.md](../TODO.md) |
| 2026-10-16 | 2026-10-16 | [AGENTS.md](../AGENTS.md) | 代理协作入口 | 保留。命令与链接通过现行文档检查。 [check-docs.mjs](../scripts/check-docs.mjs) |
| 2026-10-16 | 2026-10-16 | [TODO.md](../TODO.md) | 当前任务索引 | 保留。由详情生成，不直接修改。 [tasks.mjs](../scripts/tasks.mjs) |
| 2026-11-27 | 2026-11-27 | [2026-11-27-task-hierarchy.md](plans/2026-11-27-task-hierarchy.md) | 关系契约、聚合与写入 | 部分。显式 tid 与 parent 生效，旧摘要端点和完成筛选规则已更新。 [calendarHierarchy.test.ts](../tests/calendarHierarchy.test.ts) |
| 2026-12-13 | 2026-12-14 | [2026-12-13-gantt-incremental-insertion-spec.md](plans/2026-12-13-gantt-incremental-insertion-spec.md) | 增量插入规格 | 未完。已窗口化，插入随机等价性和滚动锚点仍由 TSK-012 跟踪。 [ganttRenderer.render.test.ts](../tests/ganttRenderer.render.test.ts) |
| 2026-12-13 | 2026-12-14 | [2026-12-13-perf-100x-data-pipeline-spec.md](plans/2026-12-13-perf-100x-data-pipeline-spec.md) | 性能管线规格 | 部分。阶段验收见 TSK-011，重复排序计数待 TSK-061。 [pipeline.bench.ts](../tests/bench/pipeline.bench.ts) |
| 2026-12-13 | 2026-12-14 | [perf-100x-2026-12-13.md](archive/perf-100x-2026-12-13.md) | 大规模数据链路实测 | 归档。阶段记录，100 倍为目标，窗口预筛有等价测试。 [timelineWindowPrefilter.test.ts](../tests/timelineWindowPrefilter.test.ts) |
| 2026-12-13 | 2026-12-14 | [report-full-review-2026-12-13.md](archive/report-full-review-2026-12-13.md) | 十二月全量审查 | 归档。缓存键、行索引、状态符号、CI 已变化，写回与同步余项保留。 [TODO.md](../TODO.md) |
| 2026-12-13 | 2026-12-14 | [review-data-pipeline-2026-12-13.md](archive/review-data-pipeline-2026-12-13.md) | 数据链路审查 | 归档。窗口预筛与单次提交已有改动，命令和表单路径仍需 TSK-010。 [eventStorm.test.ts](../tests/eventStorm.test.ts) |
| 2026-12-14 | 2026-12-14 | [domain.md](agents/domain.md) | 领域文档约定 | 保留。词汇表与 ADR 为按需建立，缺失时按约定继续。 [AGENTS.md](../AGENTS.md) |
| 2026-12-14 | 2026-12-14 | [task-tracker.md](agents/task-tracker.md) | 任务流程 | 保留。新建、更新、归档、重开和冲突由工具测试覆盖。 [check-tools.mjs](../scripts/check-tools.mjs) |
| 2026-12-14 | 2026-12-14 | [triage-labels.md](agents/triage-labels.md) | 分诊标签 | 保留。状态词与任务工具对照，外部标签未改。 [tasks.mjs](../scripts/tasks.mjs) |
| 2026-12-15 | 2026-12-15 | [2026-12-15-gantt-hierarchy-ux-spec.md](plans/2026-12-15-gantt-hierarchy-ux-spec.md) | 甘特一期用户故事 | 保留。开发验收已有测试，触屏和多窗口留 TSK-017。 [calendarHierarchy.test.ts](../tests/calendarHierarchy.test.ts) |
| 2026-12-15 | 2026-12-15 | [development.md](agents/development.md) | 开发导航 | 保留。代码入口链接校验通过。 [check-docs.mjs](../scripts/check-docs.mjs) |
| 2026-12-15 | 2026-12-15 | [migration-20261215.txt](../scripts/migration-20261215.txt) | 旧编号与来源映射 | 保留。受迁移脚本消费，不能按旧计划清理。 [migrate.mjs](../scripts/migrate.mjs) |
| 2026-12-15 | 2026-12-15 | [report-gantt-engine-2026-12-15.md](archive/report-gantt-engine-2026-12-15.md) | 引擎与交互实测 | 归档。视口、分栏与搜索已实现。增量更新、稀有词性能和实机验证见 TSK-106、TSK-107、TSK-014，当前性能口径见浏览器脚本。 [browser.mjs](../scripts/browser.mjs) |
| 2026-12-15 | 2026-12-15 | [report-gantt-hierarchy-ux-review-2026-12-15.md](archive/report-gantt-hierarchy-ux-review-2026-12-15.md) | 甘特产品对照 | 归档。独立勾选已落地，父条取计划与后代并集。折叠缩影和拖动改挂见 TSK-108，未重新调查外部产品。 [report-gantt-engine-2026-12-15.md](archive/report-gantt-engine-2026-12-15.md) |
| 2026-12-15 | 2026-12-15 | [report-gantt-hierarchy-ux-validation-2026-12-15.md](archive/report-gantt-hierarchy-ux-validation-2026-12-15.md) | 甘特一期验收 | 归档。主题、触屏和跨文件验收见 TSK-015、TSK-017，摘要变化与联动已有后续回归。 [calendarHierarchy.test.ts](../tests/calendarHierarchy.test.ts) |
| 2026-12-15 | 2026-12-15 | [report-project-2026-12-15.md](archive/report-project-2026-12-15.md) | 八项工程验收 | 归档。八项交付为当次快照，现行入口见[验收清单](agents/validation.md)，迁移对账依赖历史指纹。 [check-history.mjs](../scripts/check-history.mjs) |
| 2026-12-15 | 2026-12-15 | [report-task-fields-2026-12-15.md](archive/report-task-fields-2026-12-15.md) | 解析字段与别名 | 归档。解析入口、时间精度和隐藏字段已有测试。字段规则统一、行列诊断与局部改写见 TSK-103 至 TSK-105。 [taskFieldContract.test.ts](../tests/taskFieldContract.test.ts) |
| 2026-12-15 | 2026-12-15 | [validation.md](agents/validation.md) | 验收清单 | 保留。自动化可复跑，设备与宿主步骤另验。 [verify.mjs](../scripts/verify.mjs) |

## 重点缺陷复核

证据分为当前代码路径、自动化结果和待复现。静态看到风险不等于稳定复现，旧代码被替换也不能证明用户看到的症状消失。下列编号沿用[八月全量审查](archive/code-review-2026-08-27-full-audit.md)，并合并四月多份报告里的相同观察。

| 原项 | 核查与证据 | 剩余验证 |
|---|---|---|
| 1 行号漂移 | [最新行重读](../src/tasks/taskUpdater.ts) 与[漂移测试](../tests/lineDrift.test.ts)已覆盖位移与冲突保护 | 相同文本的任务不要按描述猜测，编辑器并发场景见 TSK-001 |
| 2 同文件竞争 | 写入由 withFileLock 串行化，更新与撤销有测试 | 多窗口和第三方插件同时写仍待验 |
| 3 混合格式 | [往返用例](../tests/serializer-roundtrip.test.ts)和[字段契约](../tests/taskFieldContract.test.ts)通过 | 自定义状态与所有任意混排不在该结论内 |
| 4 推送时间戳 | [同步引擎](../src/data-layer/feishu-sync/FeishuTaskSync.ts)更新分支有 remoteTask.updated_at，另有 feishu.updated_at 分支 | 未连接远端，需分别复验跳过和实际更新 |
| 5 拉取后空哈希 | pullCreate 记录 hashTask(createdTask)，旧空值写法已变化 | 复跑两轮同步检查冗余更新 |
| 6 拉取错行 | 状态键取 createdTask.lineNumber | 多行追加和无尾换行仍需特征测试 |
| 7 删除复活 | 删除墓碑仍列 TSK-066 | 隔离双端验证删除、冲突和重试 |
| 8 最新者优先 | newest-win 比较远端更新时间与 lastSyncAt，未直接比较本次本地编辑时间 | 仍有先后顺序判定风险 |
| 9 状态文件 | [状态持久化](../src/data-layer/feishu-sync/syncState.ts) 直接 adapter.write | 中断恢复和原子替换待办 |
| 10 初始化竞态 | [数据源](../src/data-layer/MarkdownDataSource.ts)有初扫、mtime 跳过与后续事件路径 | 初扫中途修改文件需另测，启动不阻塞不代表无竞态 |
| 11 rename 后缓存 | rename 分支已处理旧路径身份失效，[缓存键回归](../tests/taskRepositoryKeyMigration.test.ts)通过 | 连续重命名叠加编辑待验 |
| 12 月视图 Fragment | [MonthView](../src/ui/views/MonthView.tsx) 已设置 week.weekNumber 键 | 原缺键写法已替换 |
| 13 直接变异状态 | 视图与[状态容器](../src/ui/store/calendarStore.ts)已重构，存在共享任务对象 | 各编辑入口的引用隔离未逐一断言 |
| 14 模态框关闭竞态 | [表单](../src/ui/modals/TaskFormModal.tsx)和挂载宿主管理生命周期 | 退出动画中 Esc 与外部点击并发待验 |
| 15 甘特无位移双触发 | [拖动控制器](../src/gantt/wrappers/taskDragController.ts)与条点击路径分离 | 按下释放、微移、触控和取消时的打开次数需分别验证 |

### 其他易误判的旧结论

- **性能与释放**　[TaskStore.clear](../src/TaskStore.ts) 已清除防抖定时器。TaskCard 有 memo，月周日视图先裁剪再排序。旧基类和工具栏 destroy 路径已经替换。事件风暴、跨日缓存、隐藏面板开销分别见 TSK-005、091、092。旧报告中每次更新都创建完整甘特图的结论已不适用。
- **视图与样式**　窗口化限于甘特。周视图预览仍用状态，侧栏列表仍逐项渲染，设置变更仍可通过 settingsVersion 改 key。CSS 有令牌但未完成存量清理。标签树、文本标签识别、胶囊颜色要分开验。窄窗布局与长按创建有新路径，触屏旋转、跨画布拖动与精调仍需设备。
- **旧工具链与检查**　TypeScript 严格模式、双语 README 和 CI 均已存在。lint 的现行基线见[规则说明](agents/development.md)。旧审查的 Promise、any、重复类名和死代码数量不作现时统计。未重做完整安全审查、OAuth 流程、分页与限流验证，未对接线上服务。
- **验证范围**　归档前本地完整检查 10 步通过。Jest 58 套件 667 例、甘特结构基准 3 例、Chrome 三组视觉与三档性能检查通过，ESLint 有 5 条历史警告。未重新验收旧文档的全部性能数字、竞品行为或人工测试表。未确认的资料只归档，未删除或据此关闭缺陷。

## 维护方式

现行规范和实施中的规格留在原处。历史方案、旧技术选型、特定版本审查与过期分支操作移入 [archive](archive/)，按上表日期检索。归档时保留原始正文，文中的旧源码路径及行号仅供追溯。本文为基线快照，新任务以任务索引为准。

## 任务详情逐项对照

按稳定编号列出基线任务。历史结论保留原状态，表中的测试通过只涵盖实际用例。新建的 [TSK-100](tasks/TSK-100-document-audit.md) 跟踪本轮整理。

| 任务 | 核查结果 | 当前入口 |
|---|---|---|
| [TSK-001 写回基准用缓存对象，编辑器里的完成态被覆盖](tasks/TSK-001-writeback-base-cached-object.md) | 最新行重读已出现，缓存竞态仍需针对性回归 | [taskUpdater.ts](../src/tasks/taskUpdater.ts) |
| [TSK-002 甘特写回丢失 checkboxSymbol，自定义状态被抹平](tasks/TSK-002-gantt-writeback-checkbox-symbol.md) | 已透传 checkboxSymbol，待拖动自定义符号实测 | [taskDataAdapter.ts](../src/gantt/adapters/taskDataAdapter.ts) |
| [TSK-003 撤销把原文当描述写回，标签与日期重复](tasks/TSK-003-undo-content-as-description.md) | 逆向更新仍按同键取旧值，描述与整行混用风险保留 | [taskUndo.ts](../src/tasks/taskUndo.ts) |
| [TSK-004 modify 路径逐行扫描，代码块里的任务行被误纳](tasks/TSK-004-modify-path-scans-code-fences.md) | 修改路径仍逐行构造列表，代码围栏待复现 | [MarkdownDataSource.ts](../src/data-layer/MarkdownDataSource.ts) |
| [TSK-005 行号漂移让一次插行产生 k−1 条更新事件](tasks/TSK-005-line-drift-event-storm.md) | 有事件测试，上方插行的整段位移需单验 | [eventStorm.test.ts](../tests/eventStorm.test.ts) |
| [TSK-006 甘特全量渲染没有窗口化，节点与监听器数量与任务数线性增长](tasks/TSK-006-gantt-full-render-no-windowing.md) | 视口窗口已落地 | [ganttViewport.test.ts](../tests/ganttViewport.test.ts) |
| [TSK-007 拖拽落点预览放在 React state，每跨一个吸附点整网格重渲](tasks/TSK-007-drag-preview-in-react-state.md) | dropPreview 仍经 useState 管理 | [WeekTimelineGrid.tsx](../src/ui/views/week/WeekTimelineGrid.tsx) |
| [TSK-008 月模型每个周行重扫全部任务，W×N](tasks/TSK-008-month-model-per-week-rescan.md) | 月模型仍逐周遍历 anchored 与 spans | [timelineModel.ts](../src/ui/views/week/timelineModel.ts) |
| [TSK-009 解析入口无 mtime 门闩，无任务文件没有负缓存](tasks/TSK-009-parse-no-mtime-gate-no-negative-cache.md) | 重扫有 mtime 检查，空文件与 modify 不能据此关闭 | [MarkdownDataSource.ts](../src/data-layer/MarkdownDataSource.ts) |
| [TSK-010 命令与表单路径仍残留一次多余提交](tasks/TSK-010-residual-second-store-commit.md) | 需量测命令和表单提交次数 | [TaskFormModal.tsx](../src/ui/modals/TaskFormModal.tsx) |
| [TSK-011 数据链路性能改造（100× 目标）](tasks/TSK-011-perf-100x-data-pipeline.md) | 窗口预筛有等价验证 | [timelineWindowPrefilter.test.ts](../tests/timelineWindowPrefilter.test.ts) |
| [TSK-012 甘特增量插入与身份一致性收口](tasks/TSK-012-gantt-incremental-insertion.md) | 仍欠随机编辑与完整 DOM 等价证明 | [ganttRenderer.render.test.ts](../tests/ganttRenderer.render.test.ts) |
| [TSK-013 甘特父子任务独立勾选、树形列表与摘要条](tasks/TSK-013-gantt-hierarchy-ux.md) | 开发验收与宿主验收分列 | [ganttHierarchy.render.test.ts](../tests/ganttHierarchy.render.test.ts) |
| [TSK-014 甘特引擎与跨视图真机验收](tasks/TSK-014-engine-qa.md) | 自动化覆盖关系及筛选，真机、写入契约与跨窗项按原页保留 | [calendarHierarchy.test.ts](../tests/calendarHierarchy.test.ts) |
| [TSK-015 跨文件三级关系与性能验收](tasks/TSK-015-hierarchy-qa.md) | 自动化覆盖关系及筛选，真机、写入契约与跨窗项按原页保留 | [calendarHierarchy.test.ts](../tests/calendarHierarchy.test.ts) |
| [TSK-016 复核父子关系访问器与写入契约](tasks/TSK-016-hierarchy-audit.md) | 自动化覆盖关系及筛选，真机、写入契约与跨窗项按原页保留 | [calendarHierarchy.test.ts](../tests/calendarHierarchy.test.ts) |
| [TSK-017 树形列表、键盘与移动端真机验收](tasks/TSK-017-tree-qa.md) | 自动化覆盖关系及筛选，真机、写入契约与跨窗项按原页保留 | [calendarHierarchy.test.ts](../tests/calendarHierarchy.test.ts) |
| [TSK-018 父子契约与聚合落地并合入主线](tasks/TSK-018-hierarchy.md) | 关系索引存在 | [taskHierarchy.ts](../src/tasks/hierarchy/taskHierarchy.ts) |
| [TSK-019 八项改进实施提示词](tasks/TSK-019-prompt.md) | 历史交付过程记录，八项实施另有验收 | [report-project-2026-12-15.md](archive/report-project-2026-12-15.md) |
| [TSK-020 甘特重构复盘](tasks/TSK-020-retro.md) | 历史交付过程记录，八项实施另有验收 | [report-project-2026-12-15.md](archive/report-project-2026-12-15.md) |
| [TSK-021 修复宽屏横线缺失](tasks/TSK-021-grid.md) | 横线已改整像素平铺，Chrome 回归通过 | [gantt.css](../src/styles/views/gantt.css) |
| [TSK-022 父条取并集与按根筛选](tasks/TSK-022-rollup.md) | 父条并集、按根筛选通过 | [calendarHierarchy.test.ts](../tests/calendarHierarchy.test.ts) |
| [TSK-023 跨视图快捷关联、统一菜单与悬浮卡](tasks/TSK-023-quick-actions.md) | 快捷关联入口存在，旧计划刻线已移除 | [HierarchyActions.tsx](../src/ui/modals/HierarchyActions.tsx) |
| [TSK-024 字段与解析器审查](tasks/TSK-024-fields.md) | 字段别名与精度测试通过 | [taskFieldContract.test.ts](../tests/taskFieldContract.test.ts) |
| [TSK-025 树形列表一期规格](tasks/TSK-025-tree-spec.md) | 规格仍被引用 | [2026-12-15-gantt-hierarchy-ux-spec.md](plans/2026-12-15-gantt-hierarchy-ux-spec.md) |
| [TSK-026 竞品与层级交互审查](tasks/TSK-026-tree-research.md) | 研究保留，竞品未重新调查 | [report-gantt-hierarchy-ux-review-2026-12-15.md](archive/report-gantt-hierarchy-ux-review-2026-12-15.md) |
| [TSK-027 合并前基线与议题盘点](tasks/TSK-027-baseline.md) | 历史审查，提交状态仅对应当时 | [report-full-review-2026-12-13.md](archive/report-full-review-2026-12-13.md) |
| [TSK-028 全量工程审查](tasks/TSK-028-review.md) | 历史审查，提交状态仅对应当时 | [report-full-review-2026-12-13.md](archive/report-full-review-2026-12-13.md) |
| [TSK-029 外部反馈监控](tasks/TSK-029-github-monitor.md) | 后备脚本存在，外部定时任务未核 | [check_github_issues.py](../scripts/check_github_issues.py) |
| [TSK-030 长按创建与滑动手势](tasks/TSK-030-touch.md) | 触控入口在，设备另验 | [useCanvasTouchDrag.ts](../src/ui/views/week/useCanvasTouchDrag.ts) |
| [TSK-031 单日期任务锚定链与筛选边界](tasks/TSK-031-anchor.md) | 日期回退逻辑存在 | [types.ts](../src/types.ts) |
| [TSK-032 飞书日期与时间精度](tasks/TSK-032-precision.md) | 时间精度编码保留，未实连 | [feishuTimeCodec.ts](../src/data-layer/feishu-sync/feishuTimeCodec.ts) |
| [TSK-033 TypeScript 严格模式](tasks/TSK-033-strict.md) | 当前严格模式，构建通过 | [tsconfig.json](../tsconfig.json) |
| [TSK-034 删除确认与文件锁](tasks/TSK-034-delete.md) | 删除用例通过 | [deleteTask.test.ts](../tests/deleteTask.test.ts) |
| [TSK-035 首扫批量事件](tasks/TSK-035-batch.md) | 首扫测试通过 | [taskRepositoryInitialLoad.test.ts](../tests/taskRepositoryInitialLoad.test.ts) |
| [TSK-036 状态栏统计防抖](tasks/TSK-036-stats.md) | 状态栏测试通过 | [statusBar.test.ts](../tests/statusBar.test.ts) |
| [TSK-037 撤销属性变更与删除](tasks/TSK-037-undo.md) | 撤销测试通过，不覆盖全部描述逆写 | [taskUndo.test.ts](../tests/taskUndo.test.ts) |
| [TSK-038 统一换行符](tasks/TSK-038-lf.md) | LF 规则存在 | [.gitattributes](../.gitattributes) |
| [TSK-039 首扫后保留视图](tasks/TSK-039-remount.md) | 首扫保留挂载测试通过 | [mainCacheInitNoRemount.test.ts](../tests/mainCacheInitNoRemount.test.ts) |
| [TSK-040 异步首扫与骨架屏](tasks/TSK-040-startup.md) | 异步启动测试通过 | [viewOnOpen.p0.test.ts](../tests/viewOnOpen.p0.test.ts) |
| [TSK-041 移动导航与窄窗日视图](tasks/TSK-041-dock.md) | 窄窗测试通过 | [dayViewNarrowLayout.test.ts](../tests/dayViewNarrowLayout.test.ts) |
| [TSK-042 双语启动与导航说明](tasks/TSK-042-docs-dock.md) | 双语入口保留 | [README_zh.md](../README_zh.md) |
| [TSK-043 初版会话规范](tasks/TSK-043-protocol.md) | 旧双写流程已由新入口替换 | [AGENTS.md](../AGENTS.md) |
| [TSK-044 初版进度追踪](tasks/TSK-044-tracking.md) | 手写清单已改生成索引 | [tasks.mjs](../scripts/tasks.mjs) |
| [TSK-045 发布 1.6.2](tasks/TSK-045-release-162.md) | 清单记录版本与最低宿主版本，未复核外部发布 | [manifest.json](../manifest.json) |
| [TSK-046 移除旧版设置兼容层](tasks/TSK-046-compat.md) | 清单记录版本与最低宿主版本，未复核外部发布 | [manifest.json](../manifest.json) |
| [TSK-047 弹窗打开提速](tasks/TSK-047-modal-lag.md) | 修复有记录，耗时未重测 | [report-modal-open-perf-2026-09-17.md](archive/report-modal-open-perf-2026-09-17.md) |
| [TSK-048 将设置迁入 store](tasks/TSK-048-settings.md) | settingsVersion 仍用于 key | [App.tsx](../src/ui/App.tsx) |
| [TSK-049 列表虚拟化与日期范围索引](tasks/TSK-049-virtual-list.md) | 侧栏仍遍历结果，甘特窗口化不能替代 | [TaskListPanel.tsx](../src/ui/sidebar/TaskListPanel.tsx) |
| [TSK-050 减少硬编码颜色](tasks/TSK-050-tokens.md) | 类名存量与颜色预算分开，颜色需再量测 | [lint-debt.json](../scripts/lint-debt.json) |
| [TSK-051 统一优先级图标](tasks/TSK-051-icons.md) | 文本写回仍有 emoji，界面图标需独立核查 | [taskSerializer.ts](../src/tasks/taskSerializer.ts) |
| [TSK-052 限制模态框焦点](tasks/TSK-052-focus.md) | 需宿主 Tab 焦点闭环验收 | [Modal.tsx](../src/ui/components/Modal.tsx) |
| [TSK-053 快捷键体系](tasks/TSK-053-shortcuts.md) | 有视图命令，完整快捷键体系未验收 | [common.ts](../src/commands/common.ts) |
| [TSK-054 轻量自然语言日期识别](tasks/TSK-054-dates.md) | 字段解析不能证明自然语言输入已支持 | [step4.ts](../src/tasks/taskParser/step4.ts) |
| [TSK-055 拖动边缘自动滚动](tasks/TSK-055-autoscroll.md) | 拖动入口存在，边缘滚动需按视图验收 | [taskDragController.ts](../src/gantt/wrappers/taskDragController.ts) |
| [TSK-056 同步特征测试与口径修复](tasks/TSK-056-sync-tests.md) | 独立引擎仍在，未做在线同步 | [FeishuTaskSync.ts](../src/data-layer/feishu-sync/FeishuTaskSync.ts) |
| [TSK-057 迁移旧同步引擎](tasks/TSK-057-sync-engine.md) | 独立引擎仍在，未做在线同步 | [FeishuTaskSync.ts](../src/data-layer/feishu-sync/FeishuTaskSync.ts) |
| [TSK-058 统一验证、CI 与发布前检查](tasks/TSK-058-verify.md) | CI 配置存在，未触发远端 | [verify.yml](../.github/workflows/verify.yml) |
| [TSK-059 空库首次安装引导](tasks/TSK-059-onboarding.md) | 空库引导交互未验收 | [App.tsx](../src/ui/App.tsx) |
| [TSK-060 修复缓存键分叉](tasks/TSK-060-cache-key.md) | 缓存键迁移测试通过 | [taskRepositoryKeyMigration.test.ts](../tests/taskRepositoryKeyMigration.test.ts) |
| [TSK-061 核实日周月单次排序与等价性](tasks/TSK-061-sort.md) | Collator 已用，三视图各有一次显式排序，完整调用计数待验 | [taskSorter.ts](../src/tasks/taskSorter.ts) |
| [TSK-062 稳定周视图卡片回调](tasks/TSK-062-memo.md) | 卡片已有 memo，拖动预览另列 | [TaskCard.tsx](../src/ui/components/TaskCard.tsx) |
| [TSK-063 消除增量全表查询](tasks/TSK-063-row-lookup.md) | 增量查询回归通过 | [ganttRenderer.render.test.ts](../tests/ganttRenderer.render.test.ts) |
| [TSK-064 保留未知符号并归一化大写完成符号](tasks/TSK-064-symbols.md) | 符号往返通过 | [checkboxSymbolRoundTrip.test.ts](../tests/checkboxSymbolRoundTrip.test.ts) |
| [TSK-065 接入自定义状态映射](tasks/TSK-065-custom-status.md) | 自定义映射全链仍需验证 | [step4.ts](../src/tasks/taskParser/step4.ts) |
| [TSK-066 同步方向、原子写入和删除墓碑](tasks/TSK-066-sync-safety.md) | 直接写状态文件仍在 | [syncState.ts](../src/data-layer/feishu-sync/syncState.ts) |
| [TSK-067 补齐国际化键并建立检查](tasks/TSK-067-locale.md) | 语言键检查通过 | [i18nKeyIntegrity.test.ts](../tests/i18nKeyIntegrity.test.ts) |
| [TSK-068 稳定内存身份](tasks/TSK-068-identity.md) | 身份匹配回归通过 | [taskIdentity.test.ts](../tests/taskIdentity.test.ts) |
| [TSK-069 按身份复用甘特行](tasks/TSK-069-reuse.md) | 行复用回归通过 | [ganttRenderer.render.test.ts](../tests/ganttRenderer.render.test.ts) |
| [TSK-070 网格底纹与悬停带](tasks/TSK-070-background.md) | CSS 网格仍在，半像素已替换 | [gantt.css](../src/styles/views/gantt.css) |
| [TSK-071 增量与重扫等价性](tasks/TSK-071-identity-test.md) | 仓库重扫等价通过 | [incrementalMatchesRescan.prop.test.ts](../tests/incrementalMatchesRescan.prop.test.ts) |
| [TSK-072 放弃向笔记写入 GUID](tasks/TSK-072-guid.md) | 沿用内存身份，写盘方案取消 | [taskIdentity.ts](../src/data-layer/taskIdentity.ts) |
| [TSK-073 渲染测试装置](tasks/TSK-073-harness.md) | 渲染装置仍由基准使用 | [ganttHarness.ts](../tests/harness/ganttHarness.ts) |
| [TSK-074 键盘焦点与可达性](tasks/TSK-074-accessibility.md) | 键盘和对比度要求待专项验收 | [TaskCard.tsx](../src/ui/components/TaskCard.tsx) |
| [TSK-075 标签与甘特条对比度](tasks/TSK-075-contrast.md) | 键盘和对比度要求待专项验收 | [TaskCard.tsx](../src/ui/components/TaskCard.tsx) |
| [TSK-076 遵循减少动态效果偏好](tasks/TSK-076-motion.md) | 仍需整体减少动画验收 | [App.tsx](../src/ui/App.tsx) |
| [TSK-077 清理无引用 token 与样式](tasks/TSK-077-unused-css.md) | 未复算未引用样式，保留清理项 | [main.css](../src/styles/main.css) |
| [TSK-078 取消月格双击快速创建](tasks/TSK-078-double-click.md) | 已记录取消，不重新立项 | [2026-10-12-full-improvement.md](plans/2026-10-12-full-improvement.md) |
| [TSK-079 #47 派生版授权条件待维护者确认](tasks/TSK-079-derivative.md) | 外部授权决定保留给维护者 | [manifest.json](../manifest.json) |
| [TSK-080 #46 评估依赖日期级联](tasks/TSK-080-cascade.md) | 父子引用不能代替依赖级联 | [taskHierarchy.ts](../src/tasks/hierarchy/taskHierarchy.ts) |
| [TSK-081 #44 文件列表目录缩进漂移](tasks/TSK-081-indent.md) | 目录缩进需宿主对照复现 | [main.css](../src/styles/main.css) |
| [TSK-082 #43 任务标签显示开关](tasks/TSK-082-tag-options.md) | 旧显示设置按历史验收记录保留 | [TaskView.tsx](../src/ui/views/TaskView.tsx) |
| [TSK-083 #43 与 #35 验证标签后置](tasks/TSK-083-tag-order.md) | 标签后置仍需端到端复验 | [TaskCard.tsx](../src/ui/components/TaskCard.tsx) |
| [TSK-084 #43 确认计划日回填方式](tasks/TSK-084-scheduled-default.md) | 默认回填策略待确认 | [TaskFormModal.tsx](../src/ui/modals/TaskFormModal.tsx) |
| [TSK-085 触屏长按创建手势验收](tasks/TSK-085-gesture-qa.md) | 缺设备实测 | [useCanvasTouchDrag.ts](../src/ui/views/week/useCanvasTouchDrag.ts) |
| [TSK-086 #35 分视图打开命令](tasks/TSK-086-commands.md) | 分视图命令已注册 | [common.ts](../src/commands/common.ts) |
| [TSK-087 #35 增加保持原顺序选项](tasks/TSK-087-original-sort.md) | 排序选项仍无 original | [taskSorter.ts](../src/tasks/taskSorter.ts) |
| [TSK-088 核实重复查找与取消过滤](tasks/TSK-088-lookup.md) | 取消过滤仍在，跨视图合并收益待测 | [DayView.tsx](../src/ui/views/DayView.tsx) |
| [TSK-089 复核标签剪枝循环分配](tasks/TSK-089-prune.md) | 标签循环中仍有 Array.from | [calendarStore.ts](../src/ui/store/calendarStore.ts) |
| [TSK-090 复核任务视图重复排序](tasks/TSK-090-virtual-sort.md) | 虚拟实例合并后另有 sort，重复代价待量测 | [TaskView.tsx](../src/ui/views/TaskView.tsx) |
| [TSK-091 复现任务视图跨零点失效](tasks/TSK-091-midnight.md) | memo 内取当前日期，跨零点需复现 | [TaskView.tsx](../src/ui/views/TaskView.tsx) |
| [TSK-092 测量侧栏隐藏面板重算](tasks/TSK-092-hidden.md) | 已访问面板保持挂载，隐藏后成本待测 | [SidebarApp.tsx](../src/ui/sidebar/SidebarApp.tsx) |
| [TSK-093 真实 Chrome 视觉回归](tasks/TSK-093-visual.md) | Chrome 三组通过 | [browser.mjs](../scripts/browser.mjs) |
| [TSK-094 默认筛选与侧栏联动](tasks/TSK-094-default-filter.md) | 默认和显式筛选通过 | [calendarHierarchy.test.ts](../tests/calendarHierarchy.test.ts) |
| [TSK-095 隔离验收库与宿主验收](tasks/TSK-095-fixture.md) | 合成库生命周期通过，未重跑宿主 | [vault.mjs](../scripts/vault.mjs) |
| [TSK-096 分阶段性能预算](tasks/TSK-096-budgets.md) | 三档结构与浏览器预算通过 | [gantt.bench.ts](../tests/bench/gantt.bench.ts) |
| [TSK-097 统一代理指引与双语说明](tasks/TSK-097-guides.md) | 指引与双语入口检查通过 | [check-docs.mjs](../scripts/check-docs.mjs) |
| [TSK-098 机械约定自动检查](tasks/TSK-098-lint.md) | 规则样例通过 | [check-rules.mjs](../scripts/check-rules.mjs) |
| [TSK-099 任务归并、历史核对与归档](tasks/TSK-099-archive.md) | 历史指纹检查通过 | [check-history.mjs](../scripts/check-history.mjs) |
