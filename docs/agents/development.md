# 开发导航

从[项目指引](../../AGENTS.md)进入。使用 Node.js 24 或更新版本、npm 和 Chrome。先 `npm ci`，再按需运行 `npm run dev` 或 `npm run build`。构建执行 TypeScript 严格检查和 esbuild 打包，输出 main.js 与 styles.css。查看 [TS 配置](../../tsconfig.json)和[打包脚本](../../esbuild.config.mjs)确认编译目标、依赖与外部模块。Windows Git Bash 丢弃输出用 `2>/dev/null`，避免产生 nul 文件。

用 `npm run context` 查看改动、任务与验证记录，追加 `-- gantt`、`-- sync` 或 `-- tracker` 缩小范围。查[实施规格](../README.md#查任务和实施规格)、[验证范围](validation.md#选择检查范围)、[桌面验收](validation.md#桌面-obsidian)与[移动端验收](validation.md#移动端)。

## 按症状定位

长期演示维护 [GPGPU 源库](../../example-vault/00%20从这里开始.md)。以 2026-12-19 为演示日，日期、日记名和双链随生成日整体平移，正文中的 ISO 日期仅用于排期。新增笔记须同步 [生成清单](../../scripts/example-vault.mjs) 和 [解析测试](../../tests/exampleVault.test.ts)。只纳入合成笔记和两份原生 JSON。运行 `npm run example` 后只在输出的 artifacts 子目录操作，不回拷工作区、插件数据或密钥。缺陷复现仍用原隔离验收库。

| 症状或变更 | 起点与边界 |
|---|---|
| 移动端日程和任务 | [平台判断](../../src/ui/utils/platform.ts)、[移动入口](../../src/ui/mobile/MobileWorkspace.tsx)、[手势](../../src/ui/mobile/MobileAgenda.tsx)、[日期与筛选](../../src/ui/mobile/model.ts) 和 [样式](../../src/styles/components/mobile.css)。桌面窄窗保留桌面入口，移动侧栏日期独立。 |
| 主视图、侧栏或加载骨架 | [插件入口](../../main.ts)、[主视图](../../src/GCMainView.ts)、[侧栏](../../src/GCSidebarView.ts) 挂载 React，[App](../../src/ui/App.tsx) 管视图和提供器，[侧栏面板](../../src/ui/sidebar/SidebarApp.tsx) 按需挂载 |
| 宿主设置与同步 | [设置入口](../../src/settings/SettingTab.ts) 使用 Builder 创建原生控件。同步配置、飞书状态文件与插件数据只留在用户环境，验收库仅生成测试设置。|
| 视图设置与恢复 | [默认设置](../../src/settings/constants.ts)、[状态与分视图筛选](../../src/ui/store/calendarStore.ts)、[持久化测试](../../tests/viewFiltersPersistence.test.ts)。修改筛选时验证默认状态、显式清空与重开 |
| 编辑或菜单 | [卡片预设](../../src/components/TaskCard/presets/)、[命令](../../src/contextMenu/commands/)、[弹窗桥接](../../src/ui/modals/) 与[快捷关联](../../src/ui/modals/HierarchyActions.tsx)。共享悬浮内容在 [tooltip](../../src/components/tooltip/)，宿主桥接负责释放事件和挂载点 |
| 扫描与写回 | [TaskStore](../../src/TaskStore.ts) 对接[数据层](../../src/data-layer/)的仓库、事件与 Markdown 数据源。检查[解析与序列化](../../src/tasks/)、[字段契约](../../tests/taskFieldContract.test.ts)、[写回保护](../../tests/ganttWriteback.test.ts) |
| 删除、撤销或任务丢失 | [删除命令](../../src/contextMenu/commands/deleteTask.ts)和[撤销服务](../../src/tasks/taskUndo.ts)经 [processTaskFile](../../src/tasks/taskUpdater.ts) 使用最新内容。属性撤销使用同一更新对象提取实际写入前后的行，仅原行未被再次编辑时逐字还原。并发用例要让模拟宿主在变换前插入外部编辑，检查原文及拒写结果 |
| 重扫或自定义状态 | [Markdown 数据源](../../src/data-layer/MarkdownDataSource.ts)核对迟到索引与增量事件。非空索引只用于确定扫描范围，实际任务行从当前正文读取。重扫与增量都需覆盖先发后到和失败重试。[重扫对照](../../tests/incrementalMatchesRescan.prop.test.ts)使用独立仓库初始化，状态映射及改期看[日历集成测试](../../tests/calendarHierarchy.test.ts) |
| 时间块拖动或缩放 | [合成手势](../../tests/timelineGestures.test.ts)覆盖指针取消、回到非网格原点、卸载与同块异步拒写回滚，真机验收另记 |
| 身份或同步冲突 | [taskIdentity](../../src/data-layer/taskIdentity.ts) 在同文件两代任务之间匹配 stableId。它只用于渲染，缓存键与飞书 obsidianTaskId 仍依赖 filePath:lineNumber。涉及协议先核对[同步编排](../../src/data-layer/sync/)与[飞书引擎](../../src/data-layer/feishu-sync/FeishuTaskSync.ts)。[同步回归](../../tests/feishuSync.test.ts)以模拟服务和内存笔记检验两个方向、冲突与重启，[同步选项](../../src/data-layer/feishu-sync/syncOptions.ts)供命令和设置共用。[请求测试](../../tests/feishuProviderRetry.test.ts)在 requestUrl 层检查创建请求数。创建前记录待确认信息，恢复时核对出站字段、日期精度和身份，排除创建前已有的 GUID。待确认项即使改名也按已知 tid 隔离。恢复写入计入拉取。不得对真实账号注入故障 |
| 父条跨度、进度或筛选 | [关系索引](../../src/tasks/hierarchy/taskHierarchy.ts) → [筛选和行转换](../../src/gantt/adapters/taskDataAdapter.ts) → [视图与折叠投影](../../src/ui/views/GanttView.tsx)。汇总排期是展示值，保留父项原计划。查[跨视图测试](../../tests/calendarHierarchy.test.ts) |
| 分割线、定位、窗口错位 | [SVG 渲染器](../../src/gantt/wrappers/svgGanttRenderer.ts)、[窗口](../../src/gantt/wrappers/viewport.ts)、[日期几何](../../src/gantt/wrappers/dateGeometry.ts)、[指针拖动](../../src/gantt/wrappers/taskDragController.ts) |
| 横线、竖线、时间条 | [甘特 CSS](../../src/styles/views/gantt.css) 分别平铺一行分隔线和两行底色。日期竖线在[网格](../../src/gantt/wrappers/gridRenderer.ts)，[表头](../../src/gantt/wrappers/headerRenderer.ts)与[条形](../../src/gantt/wrappers/drawBar.ts)共用日期坐标。运行 `npm run test:visual` |

## 静态规则与人工审查

[ESLint 配置](../../eslint.config.mjs)加载[本地规则](../../scripts/project-rules.mjs)。先运行 `npm run check:rules` 验证[违规与豁免样例](../../scripts/check-rules.mjs)，再运行 `npm run lint`。审查者仍需对照历史取舍，在涉及的模块和视图中验证预期行为。

| 变更 | 规则与人工复核 |
|---|---|
| 类名与样式 | 类名集中到 [BEM](../../src/utils/bem.ts)。检查覆盖 JSX 属性、类名赋值和选择器等语境。人工核查动态类名与废弃选择器 |
| 正则 | 字面量、RegExp 调用与构造集中到[正则模块](../../src/utils/RegularExpressions.ts)。检查别名调用和跨文件数据流 |
| 界面与宿主 | React 业务 UI 用声明式组件。检查 TSX 手写 DOM 与事件注册。Icon、Modal 负责宿主桥接，测试装置可模拟宿主。命令式 SVG 限甘特渲染层，人工核查 TypeScript 实现与资源释放 |
| 悬浮内容 | 复用[悬浮管理器](../../src/utils/tooltipManager.ts)与[共享内容组件](../../src/components/tooltip/)，检查跨视图展示和卸载清理 |

[历史基线](../../scripts/lint-debt.json)按文件、表达式与次数限定旧债。修复时同步删除或下调对应项，新增豁免需人工审查。
