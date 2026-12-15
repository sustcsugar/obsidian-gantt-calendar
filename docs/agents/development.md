# 开发导航

从[项目指引](../../AGENTS.md)进入。使用 Node.js 24 或更新版本、npm 和 Chrome。先 `npm ci`，再按需运行 `npm run dev` 或 `npm run build`。构建执行 TypeScript 严格检查和 esbuild 打包，输出 main.js 与 styles.css。查看 [TS 配置](../../tsconfig.json)和[打包脚本](../../esbuild.config.mjs)确认编译目标、依赖与外部模块。Windows Git Bash 丢弃输出用 `2>/dev/null`，避免产生 nul 文件。

## 按症状定位

| 症状或变更 | 起点与边界 |
|---|---|
| 主视图、侧栏或加载骨架 | [插件入口](../../main.ts)、[主视图](../../src/GCMainView.ts)、[侧栏](../../src/GCSidebarView.ts) 挂载 React，[App](../../src/ui/App.tsx) 管视图和提供器，[侧栏面板](../../src/ui/sidebar/SidebarApp.tsx) 按需挂载 |
| 宿主设置与同步 | [设置入口](../../src/settings/SettingTab.ts) 使用 Builder 创建原生控件。同步配置、飞书状态文件与插件数据只留在用户环境，验收库仅生成测试设置。|
| 视图设置与恢复 | [默认设置](../../src/settings/constants.ts)、[状态与分视图筛选](../../src/ui/store/calendarStore.ts)、[持久化测试](../../tests/viewFiltersPersistence.test.ts)。修改筛选时验证默认状态、显式清空与重开 |
| 编辑或菜单 | [卡片预设](../../src/components/TaskCard/presets/)、[命令](../../src/contextMenu/commands/)、[弹窗桥接](../../src/ui/modals/) 与[快捷关联](../../src/ui/modals/HierarchyActions.tsx)。共享悬浮内容在 [tooltip](../../src/components/tooltip/)，宿主桥接负责释放事件和挂载点 |
| 扫描与写回 | [TaskStore](../../src/TaskStore.ts) 对接[数据层](../../src/data-layer/)的仓库、事件与 Markdown 数据源。检查[解析与序列化](../../src/tasks/)、[字段契约](../../tests/taskFieldContract.test.ts)、[写回保护](../../tests/ganttWriteback.test.ts) |
| 身份或同步冲突 | [taskIdentity](../../src/data-layer/taskIdentity.ts) 在同文件两代任务之间匹配 stableId。它只用于渲染，缓存键与飞书 obsidianTaskId 仍依赖 filePath:lineNumber。涉及协议先核对[同步编排](../../src/data-layer/sync/)与[飞书引擎](../../src/data-layer/feishu-sync/FeishuTaskSync.ts) |
| 父条跨度、进度或筛选 | [关系索引](../../src/tasks/hierarchy/taskHierarchy.ts) → [筛选和行转换](../../src/gantt/adapters/taskDataAdapter.ts) → [视图与折叠投影](../../src/ui/views/GanttView.tsx)。汇总排期是展示值，保留父项原计划。查[跨视图测试](../../tests/calendarHierarchy.test.ts) |
| 分割线、定位、窗口错位 | [SVG 渲染器](../../src/gantt/wrappers/svgGanttRenderer.ts)、[窗口](../../src/gantt/wrappers/viewport.ts)、[日期几何](../../src/gantt/wrappers/dateGeometry.ts)、[指针拖动](../../src/gantt/wrappers/taskDragController.ts) |
| 横线、竖线、时间条 | [甘特 CSS](../../src/styles/views/gantt.css) 分别平铺一行分隔线和两行底色。日期竖线在[网格](../../src/gantt/wrappers/gridRenderer.ts)，[表头](../../src/gantt/wrappers/headerRenderer.ts)与[条形](../../src/gantt/wrappers/drawBar.ts)共用日期坐标。运行 `npm run test:visual` |

## 静态规则

[ESLint 配置](../../eslint.config.mjs) 加载[本地规则](../../scripts/project-rules.mjs)。类名检查面向 JSX 属性、类名赋值和选择器等语境。正则字面量、RegExp 调用和构造集中到正则模块。TSX 业务组件中的手写 DOM 和事件注册需要改用声明式 API。Icon、Modal 有明确的宿主职责，SVG 的 TypeScript 实现不受 React DOM 规则约束。测试装置允许模拟宿主。

[历史基线](../../scripts/lint-debt.json) 按文件、表达式与次数限定旧债。修复时同步删除或下调对应项。审查新增豁免、动态类名、别名调用、跨文件数据流和资源释放。运行 `npm run check:rules` 验证实际配置，再运行 `npm run lint`。
