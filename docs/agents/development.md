# 开发导航

从[项目指引](../../AGENTS.md)进入。使用 Node.js 24 或更新版本、npm 和 Chrome。先 `npm ci`，再按需运行 `npm run dev` 或 `npm run build`。构建执行 TypeScript 严格检查和 esbuild 打包，输出 main.js 与 styles.css。查看 [TS 配置](../../tsconfig.json)和[打包脚本](../../esbuild.config.mjs)确认编译目标、依赖与外部模块。Windows Git Bash 丢弃输出用 `2>/dev/null`，避免产生 nul 文件。

用 `npm run context` 查看改动、任务与验证记录，追加 `-- gantt`、`-- sync` 或 `-- tracker` 缩小范围。查[实施规格](../README.md#查任务和实施规格)、[验证范围](validation.md#选择检查范围)、[构建产物与交付核验](validation.md#构建产物与交付核验)、[桌面验收](validation.md#桌面-obsidian)与[移动端验收](validation.md#移动端)。

## 按症状定位

直接打开 [GPGPU 体验库](../../example-vault/00%20Start%20Here.md)，演示日固定为 2026-12-19。`npm run build` 和 `npm run dev` 成功构建后将 main.js、styles.css 和 manifest.json 同步到库内 .obsidian/plugins/gantt-calendar，仅在 data.json 缺失时初始化设置。已打开的库需重载插件。只提交审核过的课程、合成笔记、静态图谱及 community-plugins.json 和 daily-notes.json。新增笔记核对[解析测试](../../tests/exampleVault.test.ts)。缺陷复现仍用隔离验收库。

| 症状或变更 | 起点与边界 |
|---|---|
| 移动端日程和任务 | [平台判断](../../src/ui/utils/platform.ts)、[移动入口](../../src/ui/mobile/MobileWorkspace.tsx)、[手势](../../src/ui/mobile/MobileAgenda.tsx)、[日期与筛选](../../src/ui/mobile/model.ts) 和 [样式](../../src/styles/components/mobile.css)。桌面窄窗保留桌面入口，移动侧栏日期独立。 |
| 跨端提示、菜单与日期 | [提示宿主](../../src/ui/mobile/MobileFeedbackHost.tsx)由全局弹窗宿主挂载。桌面和手机单选复用 [MobileChoice](../../src/ui/mobile/MobileChoice.tsx)，图标查 [choiceIcons](../../src/ui/mobile/choiceIcons.ts)。[DayPicker](../../src/ui/components/DateTimePicker.tsx) 选日即返回，任务区间保留确认步骤。嵌套弹层挂到当前打开的 dialog。[属性面板](../../src/ui/modals/AttributeDialog.tsx) 用 showModal 进入浏览器顶层，独立使用主面板的 `--gc-sheet-inset` 避让键盘。手机任务面板通过 [Modal](../../src/ui/components/Modal.tsx) 的 headerActions 提供右上角操作。[菜单定位](../../src/ui/mobile/useChoicePosition.ts) 记录横向点击位置，按可视区域上下余量选边。 |
| 主视图、侧栏或加载骨架 | [插件入口](../../main.ts)、[主视图](../../src/GCMainView.ts)、[侧栏](../../src/GCSidebarView.ts) 挂载 React，[App](../../src/ui/App.tsx) 管视图和提供器，[侧栏面板](../../src/ui/sidebar/SidebarApp.tsx) 按需挂载 |
| 宿主设置与同步 | [设置入口](../../src/settings/SettingTab.ts) 保留宿主分组与索引。移动端的选项、开关、档位及日期经[设置适配](../../src/settings/settingChoice.ts)挂载，重绘和隐藏前释放。同步配置、飞书状态文件与插件数据只留在用户环境，验收库仅生成测试设置。|
| 首页布局和预览 | [布局模型](../../src/ui/views/home/layout.ts)区分首次安装和既有设置，手机首次打开复制顺序。配置由[编辑器](../../src/ui/views/home/Editor.tsx)一次提交，专用保存入口避免重配索引与同步。[模块](../../src/ui/views/home/Dashboard.tsx)从共享仓库与临时条件投影数据，索引期间预览只打开原文。首页与右栏同时恢复时，[每日时间线](../../src/ui/sidebar/DailyTimelinePanel.tsx)复用 WindowList 限制全天任务的挂载数量。运行 tests/homeLayout.test.ts、tests/homeView.test.ts、tests/homeSidebar.test.ts 和 `node scripts/home-acceptance.mjs`，隔离宿主用 tests/browser/homeOverflow.mjs 的 checkHomeOverflow 检查七种模块、完成记录滚轮及布局重载。[任务分页](../../src/ui/views/home/TaskRows.tsx)只测量当前页候选行。隔离宿主用 tests/browser/homePagination.mjs 的 checkPagination 核对 317 条任务、工具栏、浮层和缩放。桌面[几何计算](../../src/ui/views/home/geometry.ts)以实际底边避让，旧布局按原单位读取。tests/browser/homeFine.mjs 验证三列、独立缩放和项目名称边界。启动脚本可加 `--drag` 分别测量十轮空闲、移动、缩放与同路径指针对照，在 artifacts/home-fixtures 下创建隔离数据，输出至 .sugar/reports/implement/home。 |
| 首页任务统计与专注 | [首页](../../src/ui/views/home/HomeView.tsx) 和[复盘计算](../../src/ui/views/home/review.ts)从当前任务索引读取，按完成日期聚合。[年度热力图](../../src/ui/views/home/Annual.tsx)复用同一索引，排期取截止、计划、开始中的首个有效日期，并纳入周期预览。原 year 命令和默认值保留，打开首页的年度排期。[时钟](../../src/tasks/pomodoro.ts)由插件实例持有，记录按库保存在设备本地。默认启用的[专注历史文件](../../src/tasks/focusJournal.ts)支持库内自定义路径，每次启动分配唯一编号，按事件前缀合并同轮记录，分叉时拒绝覆盖。records 包含全部轮次，sessions 只统计完整专注。[记录格式](../../src/tasks/focusRecord.ts)由本机存储和 Markdown 共用，v2 摘要按最后事件生成，兼容 v1 历史，拒绝覆盖摘要不一致的记录。同步时监听文件创建、修改和重命名。测试入口为 tests/home.test.ts、tests/homeView.test.ts 和 tests/browser/home.jsx。 |
| 视图设置与恢复 | [默认设置](../../src/settings/constants.ts)、[状态与分视图筛选](../../src/ui/store/calendarStore.ts)、[持久化测试](../../tests/viewFiltersPersistence.test.ts)。修改筛选时验证默认状态、显式清空与重开 |
| 编辑或菜单 | [卡片预设](../../src/components/TaskCard/presets/)、[命令](../../src/contextMenu/commands/)、[弹窗桥接](../../src/ui/modals/) 与[快捷关联](../../src/ui/modals/HierarchyActions.tsx)。共享悬浮内容在 [tooltip](../../src/components/tooltip/)，宿主桥接负责释放事件和挂载点 |
| 扫描与写回 | [TaskStore](../../src/TaskStore.ts) 对接[数据层](../../src/data-layer/)的仓库、事件与 Markdown 数据源。检查[解析与序列化](../../src/tasks/)、[字段契约](../../tests/taskFieldContract.test.ts)、[写回保护](../../tests/ganttWriteback.test.ts) |
| 删除、撤销或任务丢失 | [删除命令](../../src/contextMenu/commands/deleteTask.ts)和[撤销服务](../../src/tasks/taskUndo.ts)经 [processTaskFile](../../src/tasks/taskUpdater.ts) 使用最新内容。属性撤销使用同一更新对象提取实际写入前后的行，仅原行未被再次编辑时逐字还原。并发用例要让模拟宿主在变换前插入外部编辑，检查原文及拒写结果 |
| 重扫或自定义状态 | [Markdown 数据源](../../src/data-layer/MarkdownDataSource.ts)核对迟到索引与增量事件。非空索引只用于确定扫描范围，实际任务行从当前正文读取。重扫与增量都需覆盖先发后到和失败重试。[重扫对照](../../tests/incrementalMatchesRescan.prop.test.ts)使用独立仓库初始化，状态映射及改期看[日历集成测试](../../tests/calendarHierarchy.test.ts) |
| 时间块拖动或缩放 | [合成手势](../../tests/timelineGestures.test.ts)覆盖指针取消、回到非网格原点、卸载与同块异步拒写回滚，真机验收另记 |
| 身份或同步冲突 | [taskIdentity](../../src/data-layer/taskIdentity.ts) 在同文件两代任务之间匹配 stableId。它只用于渲染，缓存键与飞书 obsidianTaskId 仍依赖 filePath:lineNumber。涉及协议先核对[同步编排](../../src/data-layer/sync/)与[飞书引擎](../../src/data-layer/feishu-sync/FeishuTaskSync.ts)。[同步回归](../../tests/feishuSync.test.ts)以模拟服务和内存笔记检验两个方向、冲突与重启，[同步选项](../../src/data-layer/feishu-sync/syncOptions.ts)供命令和设置共用。[同步服务](../../src/data-layer/feishu-sync/syncService.ts) 统一创建实际飞书引擎，[纯规划](../../src/data-layer/feishu-sync/syncPlan.ts) 处理匹配、变更和待确认创建的判定，[字段基线](../../src/data-layer/feishu-sync/fieldBaseline.ts) 记录双端确认值。[请求测试](../../tests/feishuProviderRetry.test.ts)在 requestUrl 层检查创建请求数。创建前记录待确认信息，恢复时核对出站字段、日期精度和身份，排除创建前已有的 GUID。待确认项即使改名也按已知 tid 隔离。恢复写入计入拉取。不得对真实账号注入故障 |
| 父条跨度、进度或筛选 | [关系索引](../../src/tasks/hierarchy/taskHierarchy.ts) → [筛选和行转换](../../src/gantt/adapters/taskDataAdapter.ts) → [视图与折叠投影](../../src/ui/views/GanttView.tsx)。汇总排期是展示值，保留父项原计划。查[跨视图测试](../../tests/calendarHierarchy.test.ts) |
| 分割线、定位、窗口错位 | [SVG 渲染器](../../src/gantt/wrappers/svgGanttRenderer.ts)、[窗口](../../src/gantt/wrappers/viewport.ts)、[日期几何](../../src/gantt/wrappers/dateGeometry.ts)、[指针拖动](../../src/gantt/wrappers/taskDragController.ts) |
| 横线、竖线、时间条 | [甘特 CSS](../../src/styles/views/gantt.css) 分别平铺一行分隔线和两行底色。日期竖线在[网格](../../src/gantt/wrappers/gridRenderer.ts)，[表头](../../src/gantt/wrappers/headerRenderer.ts)与[条形](../../src/gantt/wrappers/drawBar.ts)共用日期坐标。运行 `npm run test:visual` |
| 侧栏或视图在库里失效但源码测试通过 | 先核对装库的 main.js 与 styles.css 是否同一次构建，见[构建产物与交付核验](validation.md#构建产物与交付核验)。侧栏包裹层的 [data-sidebar-panel](../../src/ui/sidebar/SidebarApp.tsx)与[侧栏样式](../../src/styles/components/sidebar.css)必须成对出现，`npm run check:artifact` 在构建后自动比对 |

## 工作区和随想

[视图开关](../../src/settings/views.ts)统一处理默认值、旧版 year 和关闭视图后的回退。桌面[工具栏插槽](../../src/ui/components/ToolbarSlot.tsx)只接收当前窗口控件。日视图空档在 [dayPlan](../../src/ui/views/dayPlan.ts) 计算。主视图和侧栏共享[随想索引](../../src/memo/service.ts)，[记录格式](../../src/memo/model.ts)和[本地接收](../../src/memo/localCapture.ts)分别测试。命令 open-memo-view、quick-memo 和 memo-selection 在[通用注册入口](../../src/commands/common.ts)装配。[随想设置和命令](../../src/memo/settings.ts)注册检索、回顾、编辑器和归档入口。复习 JSON 版本及匹配保护见[备份](../../src/memo/history.ts)，随想代码块使用[只读列表](../../src/memo/Embed.tsx)。只使用合成笔记测试读写、移动和回收，不在真实库启动 HTTP 验收。

## 项目笔记与命令

[注册入口](../../src/commands/conditional.ts)加载[项目索引](../../src/projects/registry.ts)、[命令](../../src/projects/commands.ts)和唯一的 [gantt-calendar 处理器](../../src/projects/CalendarBlock.tsx)。[配置与归属](../../src/projects/model.ts)读取源笔记和显式引用。动态命令 ID 由项目 ID 派生。项目与日记共用 [创建写入](../../src/utils/dailyNoteHelper.ts)。[项目生命周期](../../src/projects/lifecycle.ts)负责模板和属性。[创建路由](../../src/projects/routing.ts)分开解析归属与写入位置，编辑改绑仍经 updateTaskProperties。[显式移动](../../src/projects/move.ts)使用同步锁和逐文件快照，回滚与撤销均校验原文。改动后用 tests/projectBlocks.test.ts、tests/projectIntegration.test.ts 和 tests/projectWorkflow.test.ts 核对命令生命周期、写入保护和卸载。scripts/browser.mjs 用合成库验证嵌套新建和固定位置。

[中断凭据](../../src/projects/journal.ts)记录移动前后的文件摘要，在启动或项目管理中核对两端并恢复本地映射。存在未处理凭据时飞书同步暂停。[标签绑定](../../src/projects/migration.ts)使用受保护的属性更新。[首页统计](../../src/projects/insights.ts)和[项目与专注面板](../../src/ui/views/home/Insights.tsx)分别计算叶子进度、按完成日的同期趋势与按结束日的专注历史。修改统计后运行 tests/projectInsights.test.ts，修改恢复协议后运行 tests/projectWorkflow.test.ts 和 tests/feishuSync.test.ts。

## 静态规则与人工审查

### Obsidian 社区扫描

Node 24 下先执行 `npm ci` 和 `npm run build`，再执行 `npm run scan`。全量 Verify 已在构建和产物核对之后调用此命令。独立排查用下列两个入口。除下述 CSS 定向检查外，警告显示但不阻断，任一工具非零退出使汇总失败，首项失败时请单跑另一项。联网依赖审计另跑 `npm audit`，不纳入静态扫描。

- `npm run scan:eslint` 从根目录运行[独立配置](../../scripts/eslint.scanner.config.mjs)，取自 [0.6.0 Full scanner-equivalent configuration](https://github.com/obsidianmd/eslint-plugin/blob/0.6.0/docs/configuration.md)。保留原推荐严重度、类型服务与排除表。社区服务还会按提交年代调整严重度、处理无 tsconfig 文件、去重安全提示并单查 manifest 和许可。原 `npm run lint` 继续负责项目规则及清单和许可检查。
- `npm run scan:css` 按 [v1.2.3 lint.ts](https://github.com/obsidianmd/obsidian-workflows/blob/v1.2.3/src/lint.ts) 的插件范围递归扫描源文件及根目录 styles.css，跳过依赖、dist、build、.git 和 .obsidian，再应用[官方排除表和规则](../../scripts/stylelint.scanner.config.mjs)。Stylelint 17.6.0、浏览器插件 8.1.1，按 manifest 的 minAppVersion 动态选 Electron。升级时同步核对上游规则、版本映射、锁文件和工作流 SHA。
- `scan:css` 最后用[定向检查](../../scripts/check-review-css.mjs)复用相同 Stylelint 配置，分别覆盖 src 样式和根目录构建产物。TSK-244 的 multicolumn、css-display-contents 和 :has() 警告会阻断验证。移动导航编辑态由布局编辑器同步，紧凑时钟由计时模式标记休息态。窄表格需在水平滚动起点、中段和末端核对序号固定与标题对齐，运行 `node tests/browser/taskTable.mjs`，用 TABLE_TEST_ICONS 指定本地 Lucide UMD 文件以提供图标。
- 运行 `node tests/browser/windows.mjs`，用 Chrome 主窗与独立弹窗共享插件实例，核对拖动帧、悬浮计时、切页及关闭清理。宿主 DOM 助手及部分失焦和卸载事件由夹具模拟。

[只读工作流](../../.github/workflows/obsidian-scanner.yml) 在 PR、main/master 推送和手动运行时各调用一次 [v1.2.3 Action](https://github.com/obsidianmd/obsidian-workflows/tree/v1.2.3)，使用 pr 模式、scanner-lint 和 strict。Action 自行安装依赖、检测 build、检查产物、注册表和仓库文件，再运行扫描。未传 GITHUB_TOKEN，仓库元数据检查跳过。其隔离 ESLint 9.37.0、obsidianmd 0.4.1、typescript-eslint 8.61.1 会重设严重度、额外启用 unsafe 等规则，与本地 0.6.0 有差异。strict 阻断策略错误。安装、解析等不确定结果仍可能只列为建议，须查阅摘要。保留原 Verify 独立把关。

### 项目规则

参阅[桌面与共享组件清单](ui-components.md)。改 UI 时可用 `node scripts/ui-inventory.mjs HEAD` 生成可检索的前后对照，检查新增的宿主调用、手写控件和语义图标。

[ESLint 配置](../../eslint.config.mjs)以 [eslint-plugin-obsidianmd](https://github.com/obsidianmd/eslint-plugin) 官方 `recommended` 为基线，采用 flat config 的 `defineConfig` 与 `globalIgnores`，再叠加[本地规则](../../scripts/project-rules.mjs)。官方推荐集已包含 ESLint core、typescript-eslint、obsidianmd 以及 import/security/depend/json 规则，无需重复叠加基础推荐集。`npm run lint` 必须从项目根执行 `eslint .`，让规则同时检查插件源码、`package.json`、`manifest.json` 与 `LICENSE`；不要缩窄为只检查 `src`。构建产物、文档、示例库、嵌套 worktree 以及不在 `tsconfig.json` 中的 Node 工具和配置由 `globalIgnores` 排除；测试源码继续参与检查并补齐 Jest 全局。规则覆盖要带 `files`，避免 `@typescript-eslint/*` 规则落到 JSON 或 LICENSE。

升级插件或规则时，先对照[官方配置说明](https://github.com/obsidianmd/eslint-plugin/blob/master/docs/configuration.md)调整 `recommended` 与 `projectService`，再运行 `npm run check:rules` 验证[违规与豁免样例](../../scripts/check-rules.mjs)和 `npm run lint`。error 必须清零；warning 不阻断，但涉及本次变更的提示仍须人工复核，不能为了清零机械改写。审查者还需对照历史取舍，在涉及的模块和视图中验证预期行为。

| 变更 | 规则与人工复核 |
|---|---|
| 类名与样式 | 类名集中到 [BEM](../../src/utils/bem.ts)。检查覆盖 JSX 属性、类名赋值和选择器等语境。人工核查动态类名与废弃选择器 |
| 正则 | 字面量、RegExp 调用与构造集中到[正则模块](../../src/utils/RegularExpressions.ts)。检查别名调用和跨文件数据流 |
| 界面与宿主 | React 业务 UI 用声明式组件。检查 TSX 手写 DOM 与事件注册。Icon、Modal 负责宿主桥接，测试装置可模拟宿主。命令式 SVG 限甘特渲染层，人工核查 TypeScript 实现与资源释放 |
| 悬浮内容 | 短提示走 [Tooltip](../../src/ui/components/Tooltip.tsx)、控件的 `tooltip` 参数或命令式宿主 `setTooltip`。禁止向 DOM 写入原生 `title`，检查属性透传。任务表格用 `NoTooltips` 和 `aria-labelledby` 提供读屏名称，保留工具栏的短提示。卡片和甘特条共用[悬浮管理器](../../src/utils/tooltipManager.ts)与[详情组件](../../src/ui/components/TooltipContent.tsx)。按锚点文档延迟创建一个 React 根，来源只取消自己的请求。检查切页、锚点移除、失焦和卸载，见[回归测试](../../tests/taskHover.test.ts) |

[历史基线](../../scripts/lint-debt.json)按文件、表达式与次数限定旧债。修复时同步删除或下调对应项，新增豁免需人工审查。

通用同步管理器通过 IDataSource 实际写入，Markdown 导入使用显式已存在目标文件（配置 markdownTargetFile），状态保存在独立的 .gantt-calendar-sync-versions.json。创建之前持久化意图；恢复时只有唯一新候选且字段等价才确认。通用编排回归见 tests/syncManagerMigration.test.ts，飞书迁移对照见 tests/feishuSync.test.ts。

飞书生产入口经 [同步服务](../../src/data-layer/feishu-sync/syncService.ts) 使用 [统一编排器](../../src/data-layer/sync/feishuSyncCoordinator.ts)，由 SyncManager 执行协议生命周期。旧 FeishuTaskSync 直接入口用于独立回放与兼容回滚，锁、飞书状态及任务写回协议共用。迁移测试位于 tests/feishuSync.test.ts，验证请求顺序与两端状态；真机验收见 TSK-144。

### 月历和任务列表回归

按[实施规格](../plans/2026-12-19-calendar-list-spec.md)核对交互。月历从 MonthView 和 week/timelineModel 定位，卡片颜色从 taskPalette 定位，列表从 TreeList、listProjection 和 WindowList 定位。先构建，再运行 `node scripts/calendar-list-bench.mjs`，可追加改动前源码快照目录。使用本机 Chrome 和合成数据，窄窗结果不能替代手机触屏验收。

独立任务列表只显示表格，从 [TaskView](../../src/ui/views/TaskView.tsx) 接入。[描述格](../../src/ui/views/table/TaskTitle.tsx)与共享卡片复用进度和层级操作，避免套用卡片外壳、悬浮样式或重复提示。[列表模式](../../src/ui/views/table/TaskListMode.tsx)通过工具栏插槽切换平铺和层级，按需从当前查询的命中项和祖先计算可展开层级。分组暂时禁用切换，搜索期间的折叠仅在会话中生效。状态列使用共享 `statusIcon` 和 `taskPaletteStyle`。[列与布局](../../src/ui/views/table/layout.ts)仅维护 `listPrefs.task.table`。[查询](../../src/ui/views/taskTable/query/index.ts)在重复预览加入候选后执行一次投影。日周月、甘特、首页、侧栏和手机通过[分视图查询](../../src/ui/views/viewQuery.tsx)复用同一个控件接口，以 listPrefs 的独立键保存。旧状态和标签只在缺少表达式时导入，禁止额外预筛项目。首页卡片查询随布局草稿保存，`item.key` 区分窗口位置，跨标签重复显示时选择和编辑仍用 `row.key`。[编辑](../../src/ui/views/taskTable/edit/index.ts)接收完整可见行，写入前在文件锁内复核来源。禁止把显示序号当作源行号。单击描述进入行内编辑，链接和其他控件单独响应。项目格复用 [Picker](../../src/projects/Picker.tsx) 与 approveAssignment，仅通过 updateTaskProperties 写入 projectLink。无项目写入 none，跟随所在笔记清除显式标记。列表回归运行 `node tests/browser/taskTable.mjs`，用 Chrome 挂载 TaskView 与工具栏，检查万条滚动、分组排序、选择、布局恢复和触摸模拟。截图保存到 `artifacts/task-table/`。宿主样式、实际写回应在隔离验收库中另验。

## 文档、提交与发布约定

面向用户的说明一律中英双语，提交信息一律英文；约束来源见[项目协作指引](../../AGENTS.md)。

### 双语文档

- [README.md](../../README.md) 与 [README_zh.md](../../README_zh.md) 同步更新，章节结构、功能说明、截图与命令一一对应；只改一种语言时须说明原因并尽快补齐另一份。
- [change.txt](../../change.txt) 继续以中文维护版本历史，历史条目不改写；发布时据此整理双语 Release 说明。

### 双语 Release

- GitHub Release 正文先英文后中文：`## Features` / `## Performance` / `## Bug fixes` 在前，`---` 分隔后接 `## 功能` / `## 性能` / `## Bug 修复`，条目编号一一对应；末尾保留 `main.js` / `manifest.json` / `styles.css` 的安装说明。格式参考 [1.6.3 Release](https://github.com/sustcsugar/obsidian-gantt-calendar/releases/tag/1.6.3)。
- [release.sh](../../scripts/release.sh) 默认用附注 tag 的注释生成 Release notes；需要双语正文时创建后用 `gh release edit <tag> --notes-file <file>` 校准，不删除重建。
- 版本号与 git tag 不带 `v` 前缀（如 `1.6.3`），与 manifest.json 一致；历史记录中的旧写法不改。

### 提交信息

- 提交信息使用英文，首行 `<type>: <summary> (TSK-xxx)`，type 取 feat/fix/docs/chore/test/refactor/perf；正文要点也用英文。
- 引用代码、笔记原文或既有标识符中的中文不在此列；禁止自动提交与推送，见[项目协作指引](../../AGENTS.md)。

### 飞书同步出站边界

同步只启用飞书。桌面授权和请求统一经过 [outbound.ts](../../src/network/outbound.ts)，同步运行时捕获当次开关的 AbortSignal。不要在提供方、设置或命令中另建传输。旧配置的识别见 [taskSync.ts](../../src/settings/taskSync.ts)。离线回归用 `npm test -- --runInBand feishuOutbound feishuProviderRetry taskSyncToggle`。生产包应只有一处 requestUrl，且不含旧服务地址。宿主内部跳转和已发请求无法由插件控制。
