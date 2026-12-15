# 甘特视图父子任务竞品与现状审查

> 2026-12-15 复核。本文保留竞品资料和当时的方案。现行父条取父计划与子树范围的并集，具体规则见[引擎报告](report-gantt-engine-2026-12-15.md)。高级交互尚待分诊。

调研日期为 2026-12-15，代码基线为 `c6796c3`。样本覆盖 21 款产品与组件，包含 6 款专业甘特工具、7 款协作工具、8 款个人任务与国内协作工具。本报告用于决定重构范围，产品行为按官方帮助、API 或官方示例所描述的版本记录。

## 1. 结论

1. **先恢复任务自身完成状态的可操作性。** 当前甘特把任何拥有子任务的行设为只读，包括三层结构中的中间层。叶子行在本地 jsdom 中可以点击并发出更新请求。与此同时，父行用「自身已完成或子进度 100%」画一个勾，导致两个含义共用一个控件。[当前实现](../../src/gantt/wrappers/svgGanttRenderer.ts#L958)
2. **父任务的状态、子任务的进度、时间轴的摘要区间应各有自己的表达。** 飞书的任务状态与子任务进度互相独立，Linear 把两种完成联动设为可选自动化。专业甘特中的 Smartsheet、GanttPRO 则用独立条形表达日期与进度汇总。对于每一行都来自 Markdown 任务的插件，建议复选框操作该行自身状态，右侧计数和摘要条表达子树进度。[飞书完成与重启任务](https://www.feishu.cn/hc/zh-CN/articles/206035228614) · [Linear 父子工作项](https://linear.app/docs/parent-and-sub-issues) · [Smartsheet 父行汇总](https://help.smartsheet.com/articles/765753-parent-rollup-functionality) · [GanttPRO 任务类型](https://help.ganttpro.com/hc/en-us/articles/16403302087314-Types-of-tasks-and-levels)
3. **树形列表和时间轴应能在一眼内互相对应。** 左栏用可聚焦的折叠按钮、父标题字重、细树线和右对齐的完成计数。右栏用明显更细的摘要条和端帽。折叠保留父行、范围与计数，隐藏子行。筛选、换父、创建子任务和排期分别有清晰入口。[Smartsheet 层级操作](https://help.smartsheet.com/learning-track/project-fundamentals-part-1-intake-archive/set-your-project-sheet) · [GanttPRO 折叠与展开](https://help.ganttpro.com/hc/en-us/articles/5486796642833-Collapse-Expand)
4. **一期采用独立勾选、叶子等权进度、持久化折叠和可辨认的摘要条。** 加权、自动完成、拖父带动子各涉及额外的口径或跨文件写入，详见 §7 的产品决策和验收矩阵。

阅读顺序可按需选用。§2 是插件问题定位，§3–5 是产品拆解与模式，§6 是差距，§7 是重构建议和验收，§8 是证据局限。

## 2. 现状拆解（dev 分支合入 master 后的甘特父子适配）

> 代码位置以 `c6796c3` 为准。以下逐项记录「现在是怎么做的」，痛点在第 2.6 节汇总。

### 2.1 左列（任务列表）的视觉层级

| 元素 | 现状 | 位置 |
|---|---|---|
| 缩进 | 子行 `padding-left = 8 + level × 16px`，每级 16px；仅缩进文本列，时间轴条不缩进 | `svgGanttRenderer.ts:829-849` |
| 子行文字 | 样式表给 `--child` 声明 `--text-muted`，内容容器自身又内联 `--text-normal`，会覆盖该规则。字号、字重与父行相同 | `gantt.css:559-561` |
| 折叠槽位 | **所有行**预留 14px 槽位，叶子行放 `visibility:hidden` 占位；父行显示 Unicode 字符 `▾ / ▸`（不是图标），10px | `svgGanttRenderer.ts:851-866`，`gantt.css:506-533` |
| 父行文字 | 不加粗、不变色，与叶子行无差别 | 同上 |
| 进度徽标 | 父行文本右侧 `done/total` 药丸（10px，灰底 `--background-modifier-border`） | `svgGanttRenderer.ts:894-899`，`gantt.css:535-546` |
| 树线 / 括号 / 连接线 | **无** | — |
| 分组底色 / 斑马纹按层级 | 无（斑马纹是均匀的 CSS 底纹） | T31c |
| 行高 | 固定 40px | `svgGanttRenderer.ts:69` |

### 2.2 时间轴上的父任务条

- 父条 = 普通条 + `--aggregate` 修饰类：**虚线描边**（`stroke: --text-muted; dasharray 3 2`），底色/进度填充与其他任务完全相同（浅底 opacity 0.35 + 实色进度后置，2026-12-15 用户确认的全局新视觉）。`gantt.css:548-557`
- 没有摘要条（summary bar）专属形态：不是黑色加粗长条（MS Project 式）、不是细括号线（TeamGantt/GanttPRO 式）、也不是仅显示起止两端的帽状条。
- 父行**不创建左右手柄，也不绑定任何拖拽**（`if (!task.isAggregate)` 同时包住手柄与 `setupTaskBarDragging`，`svgGanttRenderer.ts:1260-1306`）。没有"拖动父条移动整组"的行为。

### 2.3 完成语义与进度

- 父行 checkbox `disabled`，悬停 title「进度由子任务决定」；`isAggregate = node.hasChildren` 按**索引**判定（不是按当前帧可见子行）。`svgGanttRenderer.ts:958-978`，`taskDataAdapter.ts:196`
  - 副作用：父任务的子任务**全部被筛掉**时，父行在甘特里看起来是叶子（无箭头、无徽标），checkbox 却仍然不可点。
- **进度**忽略父任务自身的 `[x]`，等于已完成叶子 / 全部叶子，取消计入分母、分子加 0，并向下取整。**复选框**另用 `task.completed || task.progress === 100`，因此父任务自身开放但子树 100% 时也会画勾，父任务自身已完成且子树未完成时同样画勾。见 `aggregate.ts:64-78`、`taskDataAdapter.ts:83-85,221-227` 与 `svgGanttRenderer.ts:812`。
- 只有叶子行进入可写的点击路径。中间层行同时是子与父，按聚合行禁用。jsdom 点击验证确认，三层样例中只有叶子发出 100% 更新回调。
- 反馈中的不可点对象可能是中间层，也可能是真正的叶子。前者可由现行禁用规则解释。叶子若在真机里点了未保存，应另查写回链。渲染器仅能在回调返回拒绝的 Promise 时回退复选框，`GanttView` 的配置以 `void` 丢掉 Promise 且写回处理器在内部捕获错误并显示提示，因此错误不会到达这条回退路径，刷新后才可能纠正界面。真实文件写入尚需真机确认。见 `svgGanttRenderer.ts:958-995`、`GanttView.tsx:138-156`、`TaskUpdateHandler.ts:108-139`。

### 2.4 日期与聚合

- 父任务**显式日期优先**；缺哪一侧才由叶子 `min(start) / max(end)` 推导（`startDerived/endDerived` 已算出但 **UI 未标注**）。`aggregate.ts:computeNodeAggregateDates`
- 由于父行不可拖动，不存在"拖父条改日期与聚合矛盾"的问题，但也意味着**无法在甘特里调整父任务日期**，哪怕它有显式日期。
- 筛选阶段，父任务被过滤时匹配子任务升为顶层。日期校验发生在排序与折叠后，未能渲染的父行还可能让子行保留非零缩进，或让已折叠且无法渲染的父行先挡住子行。后两种是基于管线顺序的风险。见 `hierarchyOrder.ts:56-111`、`taskDataAdapter.ts:181-239`。

### 2.5 入口与交互

| 交互 | 现状 |
|---|---|
| 设置父任务 | 编辑表单「父任务」板块：当前父 + 「移除父任务」按钮 + 搜索列表（最多 50 条，`文件名:行号` 副文本）。候选排除自身与全部子孙（含无 tid 者），祖先可选。`TaskFormModal.tsx:504-543`，`listParentCandidates` |
| 取消父子关系 | 右键「取消父子关系」，可撤销。`clearTaskParent.ts` |
| 行内添加子任务 | **无** |
| 缩进 / 升级（indent / outdent） | **无** |
| 拖拽换父 / 拖动父条移动整组 | **无** |
| 折叠 | 点父行箭头切换；折叠 = 子行不进结果数组；状态存 store `ganttCollapsedTids`（**会话级，重启丢失**） |
| 悬浮提示 | 父任务一行（断链→「父任务已不存在」；「已隐藏」未接入）+ 子任务列表（>6 折叠） |
| 总开关 | 设置 → 通用「启用任务父子关系」，关闭回到平铺，磁盘数据保留 |

### 2.6 痛点汇总（用户反馈 + 两轴审查）

1. **视觉层级单薄**：主要靠 16px 缩进表达从属；没有树线/连接线/分组底色，父行不突出，深层级靠肉眼数空格。
2. **摘要条不像摘要条**：只有虚线描边这一处差异，与子条放在同一视觉体系里，扫视时分不出"这是汇总"。
3. **折叠箭头粗糙**：Unicode 字符、10px、无边框容器，和 Obsidian/Lucide 图标体系不一致。
4. **父行 checkbox 禁用无解释**：用户以为坏了；被筛空子任务的父行也禁用；没有手动完成的出口。
5. **交互链路断**：不能在甘特里加子任务、不能缩进/升级、不能拖拽换父；折叠状态不持久。
6. **多级层级空间成本**：16px/级 + 14px 槽位，三层后文本起始位置已 ~70px，长标题更易截断。

---

## 3. 竞品拆解（一手资料）

### 3.1 专业甘特图 / 项目管理工具

> 仅依据官方文档、官方示例与官方源码；未写到的标注「官方文档未说明」。

### Microsoft Project（桌面）

- **视觉层级**：官方截图展示缩进的任务列表和独立摘要条。顶层计划可同时显示手动摘要范围与实际子任务范围，越界时父条下方出现红色提示。Rollup 可把指定子项日期画到摘要条。
- **完成与进度**：桌面的进度是百分比字段。官方说明可在 UI 输入摘要任务的 `% Work Complete`，系统按子项计划顺序分配进度。VBA 的 `Task.PercentWorkComplete` 对摘要任务为只读，属于 API 的写权限。
- **日期与拖拽**：自动摘要由子项范围决定。手动摘要可拖右端调整计划工期，官方示例保留子项合计区间。
- **折叠与调整层级**：通过工具栏 Indent / Outdent 建立与解除关系。可按 Outline 查看层级或显示全部子任务。
- **来源**：[桌面版父子任务](https://support.microsoft.com/en-us/project/create-and-work-with-subtasks-and-summary-tasks-in-project-desktop) · [官方甘特图示例](https://support.microsoft.com/en-us/project/basic-tasks-in-project-2) · [自上而下规划](https://support.microsoft.com/en-gb/project/top-down-planning) · [更新工作进度](https://support.microsoft.com/en-us/project/update-work-on-a-project) · [VBA 工作进度](https://learn.microsoft.com/en-us/office/vba/api/project.task.percentworkcomplete) · [项目 Rollup](https://learn.microsoft.com/en-us/office/vba/api/project.task.rollup)

### dhtmlxGantt

- **视觉层级**：grid 列 `tree:true` 提供树形缩进与展开箭头；时间轴父子连线**官方文档未说明**。project 条用 `.gantt_task_line.gantt_project`，默认 45° 斜纹 + 独立配色变量，与普通实心条区分。
- **完成语义**：`type:'project'` 的 progress 默认「显式指定、不随子任务」，父进度需自己写；普通 task 作父时，拖子任务不改变自身工期/进度。
- **进度算法**：官方 how-to 给两种——子任务进度**等权平均**；**工期加权** `sum(progress×duration)/sum(duration)`，并用 `eachParent` 递归上刷。
- **日期汇总与拖拽**：project 起止 = 最早子任务开始 / 最晚子任务结束，忽略 start_date/end_date/duration；默认不可拖，`drag_project:true` 后可拖且子任务随动；无子任务的 project 不能拖。`auto_scheduling:false` 即「手动摘要」：固定区间与推导区间同时显示，子任务越界时摘要条高亮冲突。
- **折叠/筛选**：`open()`/`close()`、`$open` 可批量折叠；`auto_types` 自动在有/无子任务间切换 project↔task；筛选靠 `onBeforeTaskDisplay` 逐任务判断，父被隐藏时子任务如何处理**官方文档未说明**。
- **创建与调整层级**：`order_branch` 支持分支内拖动排序；`rollup:true` 把子任务/里程碑画到父条上（v7.1+）。
- **依赖与其他**：默认**禁止** project 与其子任务建链接（`descendant_links:false`）；关键路径按链接与 lag 计算，与层级无关。
- **来源**：<https://docs.dhtmlx.com/gantt/guides/task-types/> ｜ <https://docs.dhtmlx.com/gantt/guides/custom-projects-dates/> ｜ <https://docs.dhtmlx.com/gantt/api/config/drag_project/> ｜ <https://docs.dhtmlx.com/gantt/api/config/auto_types/> ｜ <https://docs.dhtmlx.com/gantt/api/config/columns/> ｜ <https://docs.dhtmlx.com/gantt/guides/tree-column/> ｜ <https://docs.dhtmlx.com/gantt/guides/how-to/#how-to-calculate-task-progress-depending-on-child-tasks> ｜ <https://docs.dhtmlx.com/gantt/guides/filtering/> ｜ <https://docs.dhtmlx.com/gantt/api/config/auto_scheduling/> ｜ <https://docs.dhtmlx.com/gantt/guides/milestones/> ｜ <https://cdn.dhtmlx.com/gantt/edge/dhtmlxgantt.css>

### Bryntum Gantt

- **视觉层级**：父条细（`.b-gantt-task-parent .b-gantt-task{min-height:1em}`）；官方样式指南示例对父条返回空串（即不显示任务名）；`ParentArea` 特性可用半透明层高亮父任务覆盖的子任务区域（`b-parent-area`，默认关闭）。
- **完成语义**：`percentDone`、`effort` 对 summary task **不可编辑**；`endDate`/`duration` 亦不可编辑，除手动排程的摘要任务。
- **进度算法**：当前 TaskModel 文档对 `percentDone` 给出叶子工期加权，汇总可通过项目配置关闭。里程碑有独立处理。父 effort 汇总是另一字段，取未停用子任务的 effort 之和。
- **日期汇总与拖拽**：父起止由子任务 rollup；`manuallyScheduled` 的摘要任务**不** rollup 子任务起止；inactive 子任务不贡献父 startDate/endDate/effort/percentDone/cost。
- **折叠/筛选**：Grid 树结构（`children`/`parentId`、`childLevel`）；筛选行为**官方文档未说明**。
- **创建与调整层级**：`tree:true + transformFlatData` 消费扁平 parentId；`appendChild/insertChild/removeChild`；`rollup` 字段配合 `Rollups` 特性把子任务以小条/菱形画到父条下方，可 `rollupToAllParents`、点击滚动到子任务。
- **依赖与其他**：`direction` 未指定时继承父任务（再由父继承项目）；关键路径按 totalSlack。
- **来源**：<https://bryntum.com/docs/api/Gantt/model/TaskModel#field-percentDone> ｜ <https://bryntum.com/products/gantt/docs/api/Gantt/model/TaskModelCore> ｜ <https://bryntum.com/products/gantt/docs/api/Gantt/feature/Rollups> ｜ <https://bryntum.com/products/gantt/docs/api/Gantt/feature/ParentArea> ｜ <https://bryntum.com/products/gantt/docs/guide/Gantt/data/treedata> ｜ <https://bryntum.com/products/gantt/docs/guide/Gantt/customization/styling> ｜ <https://bryntum.com/docs/resources/gantt.thin.css>

### Smartsheet

- **视觉层级**：缩进只显示在**主列**，层级数无上限；开启依赖后父行即 summary row，父条为**灰色背景**，子行各自成条。
- **完成语义**：父行 Start/End/Duration/% Complete 自动汇总且**不可手改**；关闭依赖后可改。
- **进度算法**：父 % Complete 按**子行 duration 加权**（短任务影响小）；子行含里程碑（duration=0）时父 % Complete 不计算。
- **日期汇总与拖拽**：父 start = 子最早 start，end = 子最晚 end，duration = 起止间**工作日跨度**（不是子工期之和）；在开启依赖时，父日期不可手改。甘特可拖条移动任务，拖端点改期。
- **折叠/筛选**：▶/▼ 折叠单个父行，主列右键可全部展开/折叠；折叠后父条是否变化**官方文档未说明**。
- **创建与调整层级**：缩进即建父子（上一行为父），Ctrl+]/[ 升降级；删父行会连带删子行；移动父行子行跟随。
- **依赖与其他**：Gantt 可开 **summary path**（标出影响父任务结束日的子任务）；依赖开启是父行只读的前提。
- **来源**：<https://help.smartsheet.com/articles/765753-parent-rollup-functionality> ｜ <https://help.smartsheet.com/articles/504734-hierarchy-indenting-outdenting-rows> ｜ <https://help.smartsheet.com/articles/765675-work-with-gantt-chart>

### TeamGantt

- **视觉层级**：任务组/子组用**浅灰长条**横跨整组，子任务为彩色条；组色可一键改（是否级联到子任务**官方文档未说明**）。
- **完成语义**：里程碑只能 0/100（勾选即 100%）；组与项目进度随子任务**实时自动更新**；父进度能否手改，官方所引页面未说明。
- **进度算法**：**按工期加权**（1 天任务权重 = 2 天任务的一半）；未排期/无截止日期的任务不计入；工时与 checklist 不参与。
- **日期汇总与拖拽**：拖浅灰组条可**整体平移整组**；项目顶部细灰条可整体重排项目。
- **折叠/筛选**：**官方文档未说明**。
- **创建与调整层级**：任务列表 (+) 建 subgroup；任务菜单「Convert to subgroup」；Edit 窗口 **Parent Group** 下拉换父（nesting）；三点菜单 Outdent 升级。
- **依赖与其他**：FS/SS/FF/SF，能否对组设依赖**官方文档未说明**；关键路径可高亮或筛选，与层级无关。
- **来源**：<https://support.teamgantt.com/article/17-subgroups> ｜ <https://support.teamgantt.com/article/107-percentage-complete-calculated> ｜ <https://support.teamgantt.com/article/22-reschedule-multiple-tasks> ｜ <https://support.teamgantt.com/article/18-task-colors> ｜ <https://support.teamgantt.com/article/8-dependencies> ｜ <https://support.teamgantt.com/article/165-critical-path>

### GanttPRO

- **视觉层级**：summary task 显示为**一条线**，起点=组内最早任务开始、终点=最晚结束；task/subtask 为条、milestone 为菱形；WBS 编号体现层级，最多 **16 层**。
- **完成语义**：父进度是否只读**官方文档未说明**。
- **进度算法**：**官方文档未说明**；仅说明 一般任务的 Progress 可手改并与 Status 联动。
- **日期汇总与拖拽**：summary 区间由子任务推导（见上）；能否拖动 summary **官方文档未说明**。
- **折叠/筛选**：Expand all / Collapse all；Collapse all 后「**只显示父任务**」。
- **创建与调整层级**：底部 Add a task（同级 / 上一级）；任务三点菜单 Add a subtask / Add a task；Indent / Outdent；**拖拽**到不同位置可直接转 summary/subtask。
- **依赖与其他**：自动排程默认开启；关键路径；deadline 火焰图标、逾期标红。
- **来源**：<https://help.ganttpro.com/hc/en-us/articles/16403302087314-Types-of-tasks-and-levels> ｜ <https://help.ganttpro.com/hc/en-us/articles/5423226483345-Creating-tasks> ｜ <https://help.ganttpro.com/hc/en-us/articles/5423260303121-Changing-task-type> ｜ <https://help.ganttpro.com/hc/en-us/articles/5486796642833-Collapse-Expand> ｜ <https://help.ganttpro.com/hc/en-us/articles/5423187790353-Standard-fields> ｜ <https://help.ganttpro.com/hc/en-us/articles/5486616253713-About-Gantt-chart>

### 3.2 协作型任务 / 项目管理工具的时间线

> 仅记录官方文档明确说明的内容；未说明处标注「官方文档未说明」，不作推断。

### Asana

- **视觉层级**：子任务在父任务下缩进，列表用黑色三角展开；Timeline/Gantt 中父条下可展开子条，任务名旁显示子任务计数图标；颜色可按自定义字段设置；Timeline 与 Gantt 均只显示第一层子任务。
- **完成语义**：完成父任务不会完成子任务，需分别完成，已完成后在父任务内显示为灰色；全部子任务完成是否自动完成父任务：官方文档未说明。
- **进度算法**：官方文档仅说明显示子任务数量图标，未说明完成度 x/y 或加权。
- **日期汇总与拖拽**：子任务有独立日期与独立条，可单独排期、设依赖；父子关系本身默认不带动改期。给子项设置对父项的依赖，并启用合适的自动改期策略后才可能触发。
- **折叠/筛选**：列表可展开/折叠全部第一层子任务；Timeline 的展开状态会作为默认布局对所有人保存；可查看未排期子任务。
- **创建与调整层级**：详情窗格添加子任务；把任务拖入父任务子任务区可 task↔subtask 转换（不能把父任务拖入自己的子任务）；最多 5 层。
- **其他特色**：子任务字段与父任务相同，可单独加入项目；权限随父任务。
- **来源**：<https://help.asana.com/s/article/subtasks> ；<https://help.asana.com/s/article/timeline> ；<https://help.asana.com/s/article/gantt-view-faq> ；<https://help.asana.com/s/article/auto-shifting-dates-for-dependent-tasks>

### monday.com

- **视觉层级**：父项行左侧箭头展开，名称旁显示子项数量；Gantt 支持子项并可按 group/列着色，多层级图“镜像看板结构”并可逐层展开；父项汇总条样式官方文档未说明。
- **完成语义**：官方未说明父项自动完成；多层级看板的 rollup Status 为只读汇总，所有子项 Done 时父项显示 Done，可作自动化触发。
- **进度算法**：rollup 列从最低层子项汇总（计数、日期等），父项值不可手改；非多层级看板未说明父项状态汇总。
- **日期汇总与拖拽**：多层级看板父项 Timeline 由子项推导，新加 Timeline 列默认 rollup（可关闭）；拖动联动未说明。
- **折叠/筛选**：可折叠/展开全部子项；筛选命中子项时连同父链一起显示，不显示未命中的兄弟子项。
- **创建与调整层级**：点击父项左侧箭头创建；可移动子项到其他父项、批量移动、item↔subitem 转换（需映射列）。
- **其他特色**：子项列结构可与父项不同；Gantt 可选择显示哪些子项列。
- **来源**：<https://support.monday.com/hc/en-us/articles/360011905480-All-about-subitems> ；<https://support.monday.com/hc/en-us/articles/360015643840-The-Gantt-Chart-View-and-Widget> ；<https://support.monday.com/hc/en-us/articles/29810815287570-Multiple-levels-of-subitems-on-monday-com> ；<https://support.monday.com/hc/en-us/articles/40217517705234-Fix-timeline-dates-and-dependency-loops-with-multi-level-subitems>

### ClickUp

- **视觉层级**：Gantt 左侧栏按 Space/Folder/Subfolder/List/任务/子任务层级缩进，点击展开；开启日期同步的父条左右下角有 corner 标记。
- **完成语义**：可按空间启用 Incomplete Warning，尝试关闭有未完成子任务的父任务时出现提示。另可设置 Subtasks resolved 触发器与 Change status 动作，在直接子任务全解决后更新父状态。默认关闭和重开的级联结果待核实。
- **进度算法**：任务内子任务区进度条按“已完成/已关闭子任务数”等权计数；Gantt 的分组进度条按 Space、Folder、Subfolder 或 List 内任务完成数计算。自定义 Progress (Auto) 还可计入清单项和指派评论，嵌套子任务另有排除规则。[字段类型](https://help.clickup.com/hc/en-us/articles/6303499162647-Custom-Field-types)
- **日期汇总与拖拽**：可开启“与子任务同步日期”，父任务取子任务最早开始/最晚结束；拖动同步父条会带动子任务；手改父日期会解除同步。
- **折叠/筛选**：Gantt 中子任务需用单独选项显示为独立任务，才会被搜索/筛选命中；默认显示已关闭任务与子任务，可分别隐藏。
- **创建与调整层级**：Gantt 侧栏 hover + 可建任务/子任务；支持嵌套子任务与 task↔subtask 转换。
- **其他特色**：父任务同步可在 Gantt、任务级、List 默认设置开启。
- **来源**：<https://help.clickup.com/hc/en-us/articles/6310249474967-Create-and-share-a-Gantt-view> ；<https://help.clickup.com/hc/en-us/articles/34108351520407-Sync-parent-and-subtask-dates> ；<https://help.clickup.com/hc/en-us/articles/29665922829335-Work-with-subtasks-from-tasks> ；<https://help.clickup.com/hc/en-us/articles/6304420229527-Incomplete-Warning> ；<https://help.clickup.com/hc/en-us/articles/6312128853015-Use-Automation-Triggers/>

### Jira

- **视觉层级**：Advanced Roadmaps 默认 Epic(1)→Story(0)→Sub-task(-1)，可加更高级；行首箭头展开子项；无父项的子项归入“x work items without parent”折叠组；父项日期被子项 roll-up 时条形为条纹、字段旁有箭头。
- **完成语义**：看板折叠拖动父项会连同子任务一起流转；全部子任务完成后 Jira 提示把父项也移到 Done，父项仍需单独完成；管理员可配置 Sub-Task Blocking Condition，按子项状态限制父任务流转。
- **进度算法**：AR 未说明按子项计数的进度徽标；汇总主要是日期与估算 roll-up。
- **日期汇总与拖拽**：开启 roll-up 后父项开始/结束由子项推导，仅存在于计划中，提交回写后日期字段为空；手改父日期会覆盖。
- **折叠/筛选**：筛选可开“Show full hierarchy”，保留命中父项的全部子项。
- **创建与调整层级**：work item 内 Add child；subtask↔issue 可转换、可改父项；team-managed 中 Epic 下不能直接建 sub-task。
- **其他特色**：roll-up 值旁箭头、条纹条；部分 roll-up 条会单侧渐隐。
- **来源**：<https://support.atlassian.com/jira-software-cloud/docs/configure-custom-hierarchy-levels-in-advanced-roadmaps/> ；<https://support.atlassian.com/jira-software-cloud/docs/roll-up-values-in-advanced-roadmaps/> ；<https://support.atlassian.com/jira-software-cloud/docs/how-advanced-roadmaps-rolls-up-dates/> ；<https://support.atlassian.com/jira-software-cloud/docs/transition-an-issue/> ；<https://support.atlassian.com/jira-software-cloud/docs/show-full-hierarchy-while-filtering-issues-on-your-timeline/> ；<https://support.atlassian.com/jira-software-cloud/docs/create-a-work-item-and-a-subtask/>

### Linear

- **视觉层级**：子 issue 在父 issue 下嵌套显示，Display Options 可显示/隐藏；官方未提供 issue 级 Gantt（项目视图有 timeline）。
- **完成语义**：团队级可选自动化：Parent auto-close（全部子 issue done→父 done）、Sub-issue auto-close（父 done→剩余子 issue done）；未开启时官方未说明强制关系。
- **进度算法**：官方未说明进度徽标或百分比。
- **日期汇总与拖拽**：子 issue 继承父 issue 的 team/priority/project（及部分 cycle），labels 不继承；日期各自独立，未说明汇总或拖拽联动。
- **折叠/筛选**：可筛选仅顶层、含子 issue、仅子 issue；“Always hide completed sub-issues”可默认隐藏已完成子 issue。
- **创建与调整层级**：父 issue 内 + Add sub-issues、Cmd/Ctrl Shift O；Cmd Shift P 设父；Remove parent 转回 issue；可转 project。
- **其他特色**：子 issue 可排序，但仅对当前用户生效。
- **来源**：<https://linear.app/docs/parent-and-sub-issues> ；<https://linear.app/docs/projects>

### GitHub

- **视觉层级**：父 issue 下嵌套子 issue，行首展开 toggle；子 issue 标题下方有返回父 issue 的链接；最多 8 层、每父 100 个。
- **完成语义**：官方未说明关闭父 issue 时的阻止或提示；也未说明子 issue 会随父 issue 关闭。
- **进度算法**：显示“已完成数/总数”，CLI 示例 `Sub-issues · 1/3 (33%)`；Projects 可启用 Sub-issue progress 字段。
- **日期汇总与拖拽**：issue 本身无甘特；Projects roadmap 可用，父子日期汇总未说明。
- **折叠/筛选**：可逐层展开；Projects 可按 Parent issue 分组，或用 `parent-issue:"owner/repo#n"` 筛选。
- **创建与调整层级**：issue 描述底部 Create sub-issue；可添加已有 issue；CLI `--parent`/`--add-sub-issue`/`--remove-parent`。
- **其他特色**：子 issue 默认继承父 issue 的 Project 与 Milestone（2025-09 变更）。
- **来源**：<https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/adding-sub-issues> ；<https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/browsing-sub-issues> ；<https://docs.github.com/en/issues/planning-and-tracking-with-projects/understanding-fields/about-parent-issue-and-sub-issue-progress-fields> ；<https://blog.github.com/changelog/2025-09-11-a-rest-api-for-github-projects-sub-issues-improvements-and-more/>

### Notion

- **视觉层级**：table/list/timeline 可选“Nested in toggle”缩进嵌套或“Flattened list”；board/calendar/gallery 用 Card property 或平铺。
- **完成语义**：官方数据库自动化示例可配置父状态完成时批量完成关系字段中的直接子项。可用性受套餐和页面权限影响，数据库自动化本身无法触发另一条数据库自动化。默认联动以及重开行为待核实。
- **进度算法**：官方未说明进度徽标或百分比。
- **日期汇总与拖拽**：子项是独立页面，各有日期属性；Timeline 可拖动条边改日期、上下拖动排序；未说明父子日期汇总或拖动联动。
- **折叠/筛选**：Display options 可嵌套/平铺；筛选可选 Parents only / Parents and sub-items / Sub-items only（父项显示子项数量）。
- **创建与调整层级**：数据库设置开启 sub-items；可改嵌套属性、标题 nesting toggle；移动/复制/删除父项会级联处理子项。
- **其他特色**：删除父项会删除全部子项；移动到无权限目标时子项升级为父项。
- **来源**：<https://www.notion.com/help/tasks-and-dependencies> ；<https://www.notion.com/help/timelines> ；<https://www.notion.com/help/database-automations>

### 3.3 个人任务管理工具与国内协作工具

> 仅采官方帮助中心资料。

### TickTick（滴答清单）

- **视觉层级**：子任务在父任务下缩进；父任务右侧箭头展开/折叠；父任务进度只统计 check items，不统计子任务；日历/时间线可显示并拖拽子任务。
- **完成语义**：父任务可勾选完成；有未完成子任务时是否受限未说明；全部 check items 完成后父任务自动完成；子任务完成与否不影响父任务进度与自动完成；完成父任务对子任务的影响未说明；勾选框可点。
- **进度算法**：check items 等权自动计算，也可手动设百分比；子任务不参与。
- **日期与拖拽**：子任务可设日期/时长，时间线可拖拽；父任务日期是否由子任务推导未说明。
- **创建与调整**：详情页或右键添加子任务；把任务拖到另一任务右下角转为子任务；Link Parent Task/Unlink；最多 5 层；排序只在同层内比较。
- **其他**：check items（清单项）与 subtasks（子任务）是两套独立机制。
- **来源**：<https://help.ticktick.com/articles/7055782219767349248> ；<https://help.ticktick.com/articles/7055782408586526720> ；<https://help.ticktick.com/articles/7055780375439605760>

### Todoist

- **视觉层级**：列表布局子任务缩进；父任务显示子任务数量标记，点击展开/折叠；看板卡片同样显示数量并可展开。
- **完成语义**：普通任务与子任务一起完成并移动至历史。API 文档说明该关闭行为与官方客户端一致，重开任务会恢复其祖先任务与区段。循环任务进入下一次发生，客户端另提供完成并重置子任务选项。
- **进度算法**：文档只说明显示子任务数量，未说明完成度。
- **日期与拖拽**：子任务可各自设日期并在日历视图查看；父任务日期汇总规则待核实。
- **创建与调整**：任务视图 Add sub-task；Dynamic Add 按钮向右拖；拖到父任务下再左右拖调层级；Ctrl+]/[；仅列表布局可拖拽换层级；最多 4 级。
- **其他**：循环父任务可“Complete & reset sub-tasks”。
- **来源**：<https://www.todoist.com/help/todoist/features/use-sub-tasks-in-todoist-kMamDo> ；<https://www.todoist.com/help/todoist/features/create-an-uncompletable-task-in-todoist-QxQosZuF> ；<https://www.todoist.com/help/todoist/features/reset-a-sub-task-in-todoist-V6SRBGPw0> ；<https://developer.todoist.com/api/v1/>

### Things 3

- **视觉层级**：官方未使用 subtask 概念，对应功能是 checklist items，在 to-do 展开后列出；project 内用 heading 分组；无进度指示。
- **完成语义**：完成 to-do 时 checklist items 如何处理未说明；全部 checklist 完成是否自动完成 to-do 未说明；完成含未完成 to-dos 的 project/heading 时会弹出选项（官方更新日志提及）；勾选框可点。
- **进度算法**：文档未说明进度显示。
- **日期与拖拽**：checklist item 是否可独立排期未说明；to-do/project 可有日期；无甘特。
- **创建与调整**：to-do 内直接输入 checklist；带 checklist 的 to-do 可整体转为 project；checklist item 可拖拽排序。
- **其他**：官方把 checklist 定位为“to-do 的细节步骤”，project 定位为“复杂多步任务”，两者是不同层级手段。
- **来源**：<https://culturedcode.com/things/support/articles/8491676/> ；<https://culturedcode.com/things/support/articles/9651894/> ；<https://culturedcode.com/things/support/articles/1100684/> ；<https://culturedcode.com/things/support/articles/2803577/>

### Apple 提醒事项

- **视觉层级**：缩进即子任务；父提醒右侧 chevron 显示/隐藏；智能列表中父任务下方以蓝色显示子任务数量，点蓝链查看；文档未说明有进度指示。
- **完成语义**：完成/删除/移动父提醒会一并完成/删除/移动子任务（明确）；全部子任务完成是否自动完成父任务未说明；勾选框可点。
- **进度算法**：文档未说明进度显示，仅见数量。
- **日期与拖拽**：无甘特；子任务作为提醒事项可有各自日期（父任务日期推导未说明）。
- **创建与调整**：拖一个提醒到另一个上；Cmd+] 缩进；编辑 > 缩进提醒事项；Cmd-[ 减少缩进；“今天/计划/旗标/自定义智能列表”不能创建子任务。
- **其他**：标准列表中子任务随父任务折叠。
- **来源**：<https://support.apple.com/zh-cn/guide/reminders/remn32a9622b/7.0/mac/27> ；<https://support.apple.com/zh-cn/guide/reminders/remndbeda47c/7.0/mac/27>

### Microsoft To Do

- **视觉层级**：steps 在任务详情内列出；任务名下方计数“已完成/总数”；列表中的层级表现未说明。
- **完成语义**：父任务可勾选完成；steps 未完成时是否受限未说明；完成父任务对 steps 的影响未说明；全部 steps 完成是否自动完成父任务未说明；勾选框可点。
- **进度算法**：steps 等权计数（x/y）。
- **日期与拖拽**：steps 无甘特/排期（未说明）。
- **创建与调整**：任务详情 + Add step，回车连续添加。
- **其他**：Planner 的 checklist 是任务内清单项，可 Promote item 提升为独立任务；Planner Premium 才有 summary/sub tasks 层级。
- **来源**：<https://support.microsoft.com/en-us/todo/add-steps-importance-notes-tags-and-categories-to-your-tasks> ；<https://support.microsoft.com/en-us/planner/add-a-checklist-to-a-task> ；<https://support.microsoft.com/en-us/planner/teams/advanced-capabilities-with-premium-plans-in-planner>

### 飞书任务

- **视觉层级**：子任务默认单独一行展示；父任务前三角展开/折叠；标题后显示“已完成子任务数/总数”；字段配置可显示子任务进度条。
- **完成语义**：完成父任务保留子任务状态。全部子任务做完后，父任务仍需单独完成。重启父任务也保留已完成子任务的状态。
- **进度算法**：子任务等权计数 + 进度条。
- **日期与拖拽**：甘特图左表右时间线；任务须有开始/截止日期才显示，可拖拽排期；支持前置/后置依赖、关键路径、里程碑；父任务条是否汇总未说明。
- **创建与调整**：添加子任务；···>设置父任务；转为独立任务（V7.35+，移动端不支持）；最多 5 层；子任务负责人可查看不可编辑父任务。
- **其他**：飞书项目（Meego）核心功能页提到树形视图/甘特视图/任务拆解，但父子甘特细则公开文档未说明。
- **来源**：<https://www.feishu.cn/hc/zh-CN/articles/684209533480> ；<https://www.feishu.cn/hc/zh-CN/articles/079881605227> ；<https://www.feishu.cn/hc/zh-CN/articles/206035228614> ；<https://www.feishu.cn/hc/zh-CN/articles/810923508490>

### Teambition

- **已核实**：官方入门文档将子任务用于拆分与分工。开放平台分别返回通用任务的父 ID、是否完成和进度。流程节点另有未完子任务标记，适用范围是流程节点。
- **待复核**：旧帮助链接在本轮无法加载。父行勾选门槛、完成后是否自动勾父、甘特透明叠加和拖动层级暂留为待真机核对项。§5 的门槛模型使用可查证的 Jira 工作流规则作为例子。
- **来源**：[Teambition 官方入门文档](https://dn-st.oss.aliyuncs.com/public/teambition-intro.pdf) · [开放平台任务详情](https://open.teambition.com/docs/apis/6321c6d2912d20d3b5a4a7b8) · [流程节点](https://open.teambition.com/docs/apis/68b6854a92244c2db3866eb5) · [钉钉子任务帮助目录](https://alidocs.dingtalk.com/i/p/nb9XJlxV4RlvLGyA/docs/3KLw95QMzkb8gR07XlZzJAjrymPeEN2q)

### PingCode

- **视觉层级**：子工作项在父工作项详情页“子工作项”区展示；Scrum/Kanban 固定 Epic→Feature→Story→Task/Bug；瀑布/混合可配置每类工作项允许的子类型。
- **完成语义**：父子完成级联、全部子项完成是否自动完成父项均未说明。
- **进度算法**：未说明。
- **日期与拖拽**：甘特图可管理项目与工作项、任务拆分与时间规划；父子条汇总/日期推导未说明。
- **创建与调整**：详情页“子工作项”→“添加子工作项”，可选已有工作项；“取消关联”解除父子关系。
- **其他**：甘特图支持分组、里程碑。
- **来源**：<https://pingcode.com/spaces/vDKAxrL6vSz/pages/6NZE-rFT> ；<https://pingcode.com/spaces/vDKAxrL6vSz/pages/SJDEDeIl>

---

## 4. 横向对照矩阵

### 4.1 甘特 / 项目工具

| 工具 | 摘要条形态 | 父任务完成 | 进度算法 | 父日期 | 父条拖拽 | 折叠 | 调整层级 | 上卷 / 高亮 |
|---|---|---|---|---|---|---|---|---|
| MS Project | 摘要条，手动范围与子项范围可同时显示 | UI 可输摘要 % Work Complete，按计划顺序分配给子项 | 区分工期进度与工作量进度 | 自动摘要取子范围，手动摘要可定日期 | 手动摘要可拖右端 | Outline | Indent / Outdent | Rollup 可选显示子项日期 |
| dhtmlxGantt | project 条 **45° 斜纹** + 独立配色 | project 进度默认显式、不随子 | 等权 或 **工期加权**（官方 how-to） | 子 min/max；`auto_scheduling:false` = 手动摘要（保留推导区间做冲突高亮） | 默认不可；`drag_project` 后可并带动子 | open/close、`auto_types` | `order_branch` 分支内拖动排序 | `rollup:true` 子任务画到父条 |
| Bryntum Gantt | 父条**细**（min-height 1em），可不显示任务名 | percentDone / effort 由系统汇总。手动排程可调整结束日与工期 | 叶子工期加权，汇总可关闭 | rollup；`manuallyScheduled` 不 rollup | 未说明 | Grid 树 | appendChild / insertChild / removeChild | **Rollups** 小条 + **ParentArea** 半透明高亮 |
| Smartsheet | 父条**灰色背景** | 四列自动汇总、**不可手改**（开依赖时） | **工期加权**；含里程碑不算 | 子 min/max；duration = 工作日跨度 | 开启依赖时父日期只读 | ▶/▼，全部展开/折叠 | 缩进建父子，`Ctrl+]/[` | summary path |
| TeamGantt | 组用**浅灰长条**横跨整组 | 组进度实时自动 | **工期加权**，未排期不计 | 组区间 | **拖组条整体平移** | 未说明 | (+) subgroup、Convert、Parent Group 下拉、Outdent | — |
| GanttPRO | summary 为**一条线**（最早开始 → 最晚结束） | 未说明 | 未说明 | 子推导 | 未说明 | Expand / Collapse all（折叠后**只显示父**） | Add subtask、Indent / Outdent、**拖拽转 summary/subtask** | — |

### 4.2 协作任务工具

| 工具 | 层级视觉 | 父任务完成语义 | 进度显示 | 日期 / 拖拽 | 折叠 / 筛选 | 调整层级 |
|---|---|---|---|---|---|---|
| Asana | 缩进 + 黑三角 + 子任务计数图标；Timeline 只显示第一层 | 父完成**不**完成子；自动完成未说明 | 计数图标 | 子独立日期，可借显式依赖自动改期 | **展开状态保存为布局** | 拖入父任务区 task↔subtask；最多 5 层 |
| monday.com | 箭头 + 子项数量 | rollup Status **只读**，全 Done → 父 Done | rollup 列 | 父 Timeline 由子推导（可关） | 筛选命中子项**连同父链**显示 | 移动子项、批量、转换 |
| ClickUp | 层级缩进 + 同步 corner 标记 | 可配未完成提醒、子项完成自动化 | 等权计数 | 可开「同步日期」：父 = min/max；**拖父带动子**；手改解除同步 | 子任务需单独显示才被筛选命中 | hover + 建任务/子任务；嵌套 |
| Jira | 箭头 + **条纹条** + 字段箭头 | 可提示关闭父项，可配置状态门槛 | 未说明 | roll-up 推导；手改覆盖 | **Show full hierarchy** | Add child；subtask↔issue；改父 |
| Linear | 嵌套显示 | **可选自动化**：Parent auto-close / Sub-issue auto-close | 未说明 | 日期独立 | 筛选仅顶层 / 含子 / 仅子 | + Add sub-issues；`Cmd Shift P` 设父 |
| GitHub | 嵌套 + 行首 toggle | 未说明 | `1/3 (33%)` | 无甘特 | 逐层展开；按父分组 | Create sub-issue；CLI |
| Notion | 嵌套 toggle / 平铺 | 可配置父完成→子完成的自动化 | 未说明 | 独立日期 | Parents only / Parents and sub-items / Sub-items only | 改嵌套属性；级联删除 |

### 4.3 个人任务与国内工具

| 工具 | 层级视觉 | 父任务完成语义 | 进度 | 日期 / 拖拽 | 折叠 | 调整层级 |
|---|---|---|---|---|---|---|
| TickTick | 缩进 + 父右侧箭头；父进度只算 check items | 父可勾；check items 全完 → 自动完成父 | 等权 / 手设 | 时间线可拖子 | 折叠 | 拖到任务右下角转子；Link / Unlink；5 层 |
| Todoist | 缩进 + 数量标记 | 普通任务关闭时级联，重开时恢复祖先 | 数量 | 子独立日期 | 展开 / 折叠 | 拖拽调层级；`Ctrl+]/[`；4 级 |
| Things 3 | checklist 展开列表（无 subtask 概念） | 未说明 | 无 | 无甘特 | — | 带 checklist 的 to-do 整体转 project |
| Apple 提醒事项 | 缩进 + chevron + 蓝色数量 | 完成父**一并完成子**（级联） | 数量 | 无甘特 | 随父折叠 | 拖到另一提醒上；`Cmd+]/[` |
| Microsoft To Do | steps 在详情内 | 父可勾；联动未说明 | `x/y` | 无甘特 | — | Add step |
| 飞书任务 | 三角 + 已完成/总数 + 进度条字段 | **互不自动完成**（明确） | 等权 + 进度条 | 甘特可拖拽；父条汇总未说明 | 折叠 | 添加子任务；设置父任务；转独立；5 层 |
| Teambition | 支持子任务 | 待复核 | 开放平台有任务进度字段 | 日期推导待复核 | 待复核 | 支持拆分与分工 |
| PingCode | 子工作项区 | 未说明 | 未说明 | 甘特 | — | 添加子工作项；取消关联 |

---

## 5. 可复用的界面与交互模式

### 5.1 左栏看结构，右栏看时间

| 模式 | 官方例子 | 适配到插件 |
|---|---|---|
| 缩进、展开入口、子任务计数各有职责 | Smartsheet 把缩进放在主列，支持单组与全局折叠。飞书在列表行展示层级及子任务计数。[Smartsheet 层级](https://help.smartsheet.com/learning-track/project-fundamentals-part-1-intake-archive/set-your-project-sheet) · [飞书子任务](https://www.feishu.cn/hc/zh-CN/articles/684209533480) | 用标题字重、轻量树线和箭头表达层级。计数固定靠右，叶子标题沿同一列对齐。深层收紧缩进，完整父链可从行详情查看。 |
| 摘要条形态表达任务类型 | GanttPRO 将摘要画成线、普通工作画成矩形条。Smartsheet 给汇总条灰色底。TeamGantt 用横跨分组的灰条并提供整体重排。[GanttPRO 任务类型与配图](https://help.ganttpro.com/hc/en-us/articles/16403302087314-Types-of-tasks-and-levels) · [Smartsheet 父行汇总](https://help.smartsheet.com/articles/765753-parent-rollup-functionality) · [TeamGantt 批量改期与配图](https://support.teamgantt.com/article/22-reschedule-multiple-tasks/) | 摘要用低饱和细条和端帽。叶子保持饱满、实色填充与拖动手柄。摘要和叶子在灰度或主题换色后仍可辨。 |
| 日期来源和越界反馈 | Jira Plans 用条纹、字段箭头和单侧渐隐表达推导日期。ClickUp 用角标提示父子日期同步，手改父日期可以覆盖同步。dhtmlx 手动摘要同时显示固定与实际范围，子区间越界时高亮。[Jira 日期推导](https://support.atlassian.com/jira-software-cloud/docs/how-advanced-roadmaps-rolls-up-dates/) · [ClickUp 日期同步](https://help.clickup.com/hc/en-us/articles/34108351520407-Sync-parent-and-subtask-dates) · [dhtmlx 手动摘要](https://docs.dhtmlx.com/gantt/guides/custom-projects-dates/) | 端帽区分显式与推导来源，面板用文字解释。子任务越出显式父范围时提示越界，预留以后同时画计划窗与子范围的空间。 |
| 上卷与区域高亮解决不同问题 | Project Rollup、Bryntum Rollups、dhtmlx rollup 可在父行展示指定子项或里程碑。Bryntum ParentArea 是覆盖子行区域的背景层。Jira 的条纹表示日期来源。[Project Rollup](https://learn.microsoft.com/en-us/office/vba/api/project.task.rollup) · [Bryntum Rollups](https://bryntum.com/products/gantt/docs/api/Gantt/feature/Rollups) · [Bryntum ParentArea](https://bryntum.com/products/gantt/docs/api/Gantt/feature/ParentArea) · [dhtmlx 里程碑](https://docs.dhtmlx.com/gantt/guides/milestones/) | 折叠后先保留摘要跨度和计数。真实子项的上卷缩影可作为后续增强，优先选里程碑或少量代表项。 |

以上视觉描述来自官方配图、文字或样式。树线是本项目针对多层关系的设计建议。表格、移动清单和甘特时间轴各自有不同的空间和操作成本。

可直接对照三张官方图例。GanttPRO 的任务类型图展示相同视图内的摘要线、任务条和菱形。Jira Plans 的图例适合观察「部分推导」如何在单侧表达。ClickUp 的任务警告图适合评估即时说明是否比置灰复选框更容易理解。[GanttPRO 任务类型图](https://cdn.ganttpro.com/help-center/production/media/064bbfe20b350fa1.png) · [Jira Plans 推导图](https://images.ctfassets.net/zsv3d0ugroxu/bsvnqBboKReMD2BGTJatI/dee4d354101e22a448f1ded2ec5b187b/JSW_Cloud_Advanced_Roadmaps_RollupExample) · [ClickUp 警告示例](https://help.clickup.com/hc/en-us/articles/6304420229527-Incomplete-Warning)

### 5.2 父行自己的状态与汇总进度

| 模型 | 点父任务时 | 子任务全部完成时 | 适用情境与成本 |
|---|---|---|---|
| 摘要层只展示聚合 | 父行显示进度，编辑子项 | 摘要可以到 100% | 专业排期适用于计划分组。Smartsheet 的依赖模式锁定父行汇总列。承载独立工作内容的 Markdown 父项会需要额外状态入口。[Smartsheet 父行汇总](https://help.smartsheet.com/articles/765753-parent-rollup-functionality) |
| 独立勾选 | 更新父任务自己的状态 | 父任务保持原状态，子树进度更新 | 适合父任务还有验收、发布、复盘等自身动作。父已完成且子树未完成是可表达的组合。[飞书完成与重启任务](https://www.feishu.cn/hc/zh-CN/articles/206035228614) · [Asana 子任务](https://help.asana.com/s/article/subtasks) |
| 完成前置条件 | 子任务未完成时，阻止关闭父任务并提示原因 | 满足条件后，父项由用户手动完成 | 适合明确需要验收门槛的项目。还要定义取消、隐藏子项、重开、外部编辑及同步的处理。Jira 工作流可用阻止父项流转的条件。[Atlassian 工作流规则](https://support.atlassian.com/jira-cloud-administration/docs/configure-advanced-issue-workflows/) |
| 可选自动化 | 可配置父→子是否写入 | 可配置子→父是否写入 | Linear 把两个方向配置为独立规则。每个方向都要决定作用范围、失败处理和撤销。[Linear 状态自动化](https://linear.app/docs/parent-and-sub-issues#status-automation) |
| 完成父时向下级联 | 同时完成子项 | 反方向需要单独取证 | Apple 提醒事项明确记录父→子级联。跨文件子树会涉及多条任务写入。[Apple 提醒事项层级](https://support.apple.com/zh-cn/guide/reminders/remn32a9622b/7.0/mac/27) |

**进度有三种不同口径。** 子任务数量只说明规模，`已完成/总数` 说明事项完成度，工期加权说明已完成任务所占的计划工期。例子是完成了 1 天的任务、还剩 9 天的任务，任务计数为 `1/2`，加权进度为 10%。常见边界各有取舍。TeamGantt 排除未排期任务，Smartsheet 在组内存在零时长里程碑时取消百分比汇总。插件若引入加权，需要先规定无日期、零时长、跨日与取消的处理，再决定如何解释计数与条长的差异。[GitHub 子工作项进度](https://docs.github.com/en/issues/planning-and-tracking-with-projects/understanding-fields/about-parent-issue-and-sub-issue-progress-fields) · [TeamGantt 进度](https://support.teamgantt.com/article/107-percentage-complete-calculated/) · [Smartsheet 父行汇总](https://help.smartsheet.com/articles/765753-parent-rollup-functionality)

以下三种具体操作适合用来审查一个产品是否把状态与进度合并。

| 样本 | 父手动完成 | 最后一个子项完成 | 重开 |
|---|---|---|---|
| 飞书任务 | 保留子项状态 | 由用户另外关闭父 | 重启父保留子状态，重启子的上行行为待核实。[官方帮助](https://www.feishu.cn/hc/zh-CN/articles/206035228614) |
| Todoist | 普通任务与子项共同关闭归档；重复任务进入下一期 | 默认是否自动关父待核实 | API 说明重开子项会恢复祖先。重复任务的重置子项有单独入口与层级限制。[API v1](https://developer.todoist.com/api/v1/) · [循环子任务重置](https://www.todoist.com/help/todoist/features/reset-a-sub-task-in-todoist-V6SRBGPw0) |
| Linear | 可配置父→子关闭 | 可配置子→父关闭 | 文档描述两个关闭方向，重开传播待核实。[官方自动化](https://linear.app/docs/parent-and-sub-issues#status-automation) |
| Jira | 可配置子状态门槛 | 可另配自动关闭父项的规则 | 重开传播取决于工作流或额外规则，需要按配置验证。[门槛帮助](https://support.atlassian.com/jira/kb/how-to-prevent-issues-from-being-closed-while-the-sub-tasks-are-still-open-in-jira/) · [自动关闭规则](https://support.atlassian.com/automation/kb/automation-rule-or-update-the-parent-status-to-done-only-when-all-subtasks/) |

### 5.3 折叠、筛选与换父

- **折叠与布局。** Smartsheet 点箭头隐藏后代，另有全局展开和折叠。Asana Timeline 的保存操作把展开情况纳入默认共享布局。插件里的个人折叠偏好可保存在 vault 的插件数据中，用持久的 `tid` 恢复。[Smartsheet 层级](https://help.smartsheet.com/learning-track/project-fundamentals-part-1-intake-archive/set-your-project-sheet) · [Asana Timeline](https://help.asana.com/s/article/timeline)
- **筛选方向。** monday 多层级看板会给命中的子项显示其父链。Jira Plans 的 Show full hierarchy 会纳入命中父项之下的非命中子项。Notion 则提供嵌套、平铺及按父子类型筛选。这些行为分别解决「寻找上下文」「查整组」「照筛选结果逐行处理」。[monday 多层级子项](https://support.monday.com/hc/en-us/articles/29810815287570-Multiple-levels-of-subitems-on-monday-com) · [Jira Plans 完整层级](https://support.atlassian.com/jira-software-cloud/docs/show-full-hierarchy-while-filtering-issues-on-your-timeline/) · [Notion 子项布局](https://www.notion.com/help/tasks-and-dependencies)
- **从哪儿操作。** GanttPRO 的三点菜单提供增子项、升降级，拖拽落点决定层级变化或排序。ClickUp Gantt 的左栏可建子任务。Smartsheet 提供缩进与提升快捷键。在自动排序的甘特里，「设为子任务…」可先用明确选父覆盖最常见的移动需求。缩进应基于行关系和明确的目标父任务，避免因筛选和当前排序把任务挂错。[GanttPRO 调整层级](https://help.ganttpro.com/hc/en-us/articles/5423260303121-Changing-task-type) · [ClickUp Gantt](https://help.clickup.com/hc/en-us/articles/6310249474967-Create-and-share-a-Gantt-view) · [Smartsheet 快捷键](https://help.smartsheet.com/articles/522200-keyboard-shortcuts)
- **分组排期。** TeamGantt 拖组条移动全组，ClickUp 在同步模式下支持拖父带动子，dhtmlx 要求显式启用 `drag_project`。这种操作应展示其影响范围。对插件而言，拖动普通条、移动多条笔记中的任务、调整父任务的显式日期是三个动作。[TeamGantt 批量改期](https://support.teamgantt.com/article/22-reschedule-multiple-tasks/) · [ClickUp Gantt 日期同步](https://help.clickup.com/hc/en-us/articles/6310249474967-Create-and-share-a-Gantt-view) · [dhtmlx drag_project](https://docs.dhtmlx.com/gantt/api/config/drag_project/)

## 6. 差距与优先级

| 优先级 | 当前行为 | 目标行为 |
|---|---|---|
| P0 完成状态 | 聚合行禁用，勾选态混合自身状态和子进度。写回失败的回退未贯通。 | 每个 Markdown 任务的复选框只代表它自身。点击只写当前行，失败可见并回退。 |
| P0 层级辨认 | 普通文字、16px 缩进、灰字和 Unicode 箭头。 | 父标题与叶子有层级，所有层可辨。父模板、摘要条和叶子控件各有清晰的边界。 |
| P0 筛选与折叠 | 可见子行决定有无箭头与徽标，实体关系决定是否禁用。部分日期缺失的子行晚于行序阶段被丢弃。 | 使用独立字段描述真实子数、可展示子数和折叠状态。筛选无匹配可解释，父行和范围稳定。 |
| P1 排期来源 | 父条是普通条外加虚线描边，显式日期和推导日期看起来相同。 | 摘要条具独立轮廓，悬浮或聚焦可读起止来源，能辨认显式范围外的子项。 |
| P1 重组与创建 | 表单可选父、右键可取消，用户需离开当前上下文找入口。 | 左栏加子项，行菜单选择父项、解除关系；折叠状态重开可恢复。 |
| P2 高级规划 | 父条无上卷缩影、组移动。 | 视验证结果引入上卷、拖拽换父与组移动。跨文件组移动需要失败补偿和可验证的撤销。 |

渲染侧还有两个与规模相关的隐患。当前每个聚合父节点遍历后代两次分别算进度和日期，多层深链会重复访问同一叶子。行序构建的 `emit` 仍递归。设计应优先用一次自底向上聚合并给深链用例设验收基线。渲染层的层级差异比较也未读取 `parentId`，引入树线后，同层换父且行序不变仍必须让祖先线、同级末节点状态和引用更新。[聚合实现](../../src/tasks/hierarchy/aggregate.ts) · [行序实现](../../src/gantt/adapters/hierarchyOrder.ts) · [渲染差异比较](../../src/gantt/wrappers/svgGanttRenderer.ts#L257)

## 7. 针对 Obsidian 甘特的重构建议

### 7.1 一期界面示意

```text
任务                              子进度     周一  周二  周三  周四  周五
▾ ☐ 发布 1.7                       2/3        ├━━━━━━━━━━━━━━┤
  ├─ ▾ ☑ 编写发布说明               1/2        ├━━━━━━┤
  │   ├─ ☑ 草稿                               ██████
  │   └─ ☐ 复核                                     ▒▒▒▒
  └─ ☑ 打包                                             ██████

▸ ☐ 发布 1.7                       2/3        ├━━━━━━━━━━━━━━┤
```

「编写发布说明」已经单独勾选，而「复核」仍待办。根的 `2/3` 统计三个叶子，中间层的 `1/2` 统计两个叶子。收起根时，右侧摘要与进度保持原样。示意中的笔画用于表示结构，最终图形按主题和交互状态实现。

- **行内区域**：折叠按钮、复选框、可点击标题、进度与行菜单各有独立命中区域。原有打开笔记、富文本链接、任务悬浮和右键操作可继续使用。折叠用原生按钮，局部化名称和 `aria-expanded`，Space/Enter 可用，收起时把子项上的焦点移回触发按钮。树线仅作视觉辅助。若后续采用 `treegrid`，需同步实现其完整焦点与键盘导航模型。[W3C Treegrid](https://www.w3.org/WAI/ARIA/apg/patterns/treegrid/)
- **窄栏与主题**：以 12–16px 每级做原型对照，预算不足时压缩深层缩进，确保复选框、标题和折叠仍可操作。切换深浅主题时用字重、轮廓和字面进度共同表达，展开和已完成状态具有清楚的焦点反馈。触屏上的增加子项从常驻可达的行菜单进入。
- **排期**：延续父项显式日期优先，缺一端从子树推导。端帽与悬浮信息各自说明两端来源。摘要条可查看范围与来源，显式日期从已有编辑表单修改。如果父条无可用日期而分支有可展示子行，可显示左栏上下文及「未排期」，右栏为空。

### 7.2 决策与取舍

| 决策 | 一期建议 | 需要权衡的替代方案 |
|---|---|---|
| D1 父任务完成 | 采用独立完成。点击只改变这条任务，自身完成时可重新打开。子树汇总即时更新。 | 若希望强制验收，采用明确的门槛。须再选定以「直接子项状态」还是「有效后代状态」为准，以及取消、同步和重开的处理。可选自动完成留给采用明确规则的后续场景。 |
| D2 汇总进度 | 保留当前叶子等权，徽标与摘要填充使用同一个分母，提示说明目前取消项计入分母。 | 若引入工期加权，需先确定无日期、当天任务、零时长、取消、计时单位与显示精度。只有日期资料充分时才考虑按排期加权。 |
| D3 / D4 摘要与树线 | 细摘要条加端帽，左栏父标题加粗并辅以低对比度树线。 | 项目极密时可减淡或关闭辅助线，端帽仍保留摘要辨识。 |
| D5 复选框 | 表达任务自身状态，计数紧邻标题。已勾但仍有子任务时可以同时看到两者。 | 如果采用门槛，锁定原因应在行内或可聚焦说明中可读，显示未完成数量与定位入口。 |
| D6 折叠恢复 | 以 vault 的插件设置持久化 `tid`，合并保存。索引首次完整扫描后再识别失效项。 | 会话级折叠免写设置，重开后需要重新整理分组。 |
| D7 层级操作 | 增加子任务、设为子任务、取消父子关系优先。用现有写入校验和撤销路径。 | 升降级、拖拽换父在落点和自动排序规则明确后加入。Tab 继续服务焦点移动。 |
| D8 筛选 | 保持严格筛选。命中的子任务在父隐藏时升顶，保留「父任务已隐藏」与定位能力。可展开性按可显示子行计算，完成计数按全分支计算。 | 「保留父链」可作为筛选视图选项，祖先用上下文样式标明。折叠与筛选都不能把隐藏项从分母静默扣除。 |
| D9 日期来源 | 每侧标明显式或推导。越界提示先提供文字与范围。 | 二期可叠加显示子树实际跨度。纯推导父条的组拖动需要有明确的批量移动语义。 |
| D10 深层与窄栏 | 缩进预算随栏宽设上限，深层通过树线和路径帮助识别。 | 不同字体、中文长标题和真实 vault 的主题需要用并排截图定稿。 |

### 7.3 工程分期和验收

1. **完成状态和视觉。** 先拆开自身状态、子树聚合、可见子树和日期来源。统一新建、复用、增量刷新三条渲染路径。保留现有 SVG 引擎与写入入口，贯通异步拒绝或明确失败结果。避免将一次写回失败与后续缓存刷新失败当成同一结果。
2. **筛选、折叠和局部编辑。** 基于真实可展示的行决定能否展开，分支计数维持同一口径。增加折叠持久化、在左栏创建子任务和用现有表单选父。换父、创建、解除关系覆盖同文件和跨文件任务，验证树线更新与可撤销性。
3. **规模和高级交互。** 固定数据量与树形对照改造前后，覆盖大量浅分支、长链和交错筛选。单次更新只改相关任务和祖先。可在真实需求明确后追加里程碑上卷、拖拽换父、组移动和完成自动化。

| 验收场景 | 预期 |
|---|---|
| 根、中间层、叶子依次勾选和重开 | 每次只修改该行 Markdown。所有可见复选框与实际状态一致，汇总更新，重新打开 Obsidian 后一致。 |
| 子树已完成、父项未完成；父已完成、子项重开 | 可同时表达 `100%` 与父项未勾，也可同时表达父已勾与子树进度回落。 |
| 取消项、重复任务虚拟实例、自定义 checkbox 符号 | 取消按已确定分母规则展示。虚拟实例不重复计分，点击继续走周期任务既有规则。修改层级或日期不改变无关的自定义符号。 |
| 写入失败、快速连点或编辑器与甘特并发修改 | 显示真实失败状态并回退对应操作。晚到结果不覆盖更新状态，日期、标签和其他元数据无意外改动。 |
| 折叠内层再折叠外层，筛选后清除，重开应用 | 内层折叠恢复。父摘要、计数和日期从同一全量子树得到。过滤父行时，子行保留来源；无可展开内容时仍能辨识摘要。 |
| 跨文件选父、同层换父但行序相同、移除最后一个子任务 | 关系、树线、箭头、摘要条和提示立即更新。父失去最后一个孩子后恢复普通行样式。 |
| 无有效排期、部分日期推导、子任务越出显式范围 | 可辨别为什么无条形或为什么范围与子行不一致，折叠不误藏无可见父行的子项。 |
| 深浅主题、窄栏、中文长标题、纯键盘与移动端 | 层级可读，折叠与勾选可分别操作，标题链接及行菜单可用，焦点位置清晰。 |
| 3000 个任务与深链 | 对照当前基线的首次渲染、单次勾选与折叠耗时和 DOM 数量；深链无栈溢出，祖先聚合避免重复扫描后代。 |

## 8. 方法与局限

- §3/§4 保留 21 个样本的广度。结论优先依据可复查的官方操作说明、示例与 API。专业组件的配置能力、产品默认行为和本项目的建议在比较中分别标明。
- Teambition 原有的三条帮助链接在本轮未能直接读取，相关截图与完成门槛暂列待核实。Microsoft VBA 的字段读写约束与桌面 UI 分别核对。
- 官方配图和文档用于查证界面与操作范围。没有对全部产品逐版本登入操作，端别、套餐、配置和版本限制以对应证据为准。未找到一手依据的联动和重开行为保留为未知。
- 本地核对基于源码、全部已有 Jest 测试（50 套件、585 例，其中 4 套相关测试共 37 例）和 3 个临时 jsdom 诊断场景。临时场景检查三层复选框点击、汇总 100% 时父项勾选显示、可见子行消失时父行外观。Obsidian 真机写回、触屏和视觉回归仍待验收。

## 9. 来源索引

### 专业甘特工具

- <https://support.microsoft.com/en-us/project/create-and-work-with-subtasks-and-summary-tasks-in-project-desktop>
- <https://support.microsoft.com/en-gb/project/top-down-planning>
- <https://support.microsoft.com/en-us/project/update-work-on-a-project>
- <https://learn.microsoft.com/en-us/office/vba/api/project.task.summary>
- <https://learn.microsoft.com/en-us/office/vba/api/project.task.duration>
- <https://learn.microsoft.com/en-us/office/vba/api/project.task.start>
- <https://learn.microsoft.com/en-us/office/vba/api/project.task.finish>
- <https://learn.microsoft.com/en-us/office/vba/api/project.task.percentworkcomplete>
- <https://learn.microsoft.com/en-us/office/vba/api/project.task.rollup>
- <https://docs.dhtmlx.com/gantt/guides/task-types/>
- <https://docs.dhtmlx.com/gantt/guides/custom-projects-dates/>
- <https://docs.dhtmlx.com/gantt/api/config/drag_project/>
- <https://docs.dhtmlx.com/gantt/api/config/auto_types/>
- <https://docs.dhtmlx.com/gantt/api/config/columns/>
- <https://docs.dhtmlx.com/gantt/guides/tree-column/>
- <https://docs.dhtmlx.com/gantt/guides/how-to/#how-to-calculate-task-progress-depending-on-child-tasks>
- <https://docs.dhtmlx.com/gantt/guides/filtering/>
- <https://docs.dhtmlx.com/gantt/api/config/auto_scheduling/>
- <https://docs.dhtmlx.com/gantt/guides/milestones/>
- <https://cdn.dhtmlx.com/gantt/edge/dhtmlxgantt.css>
- <https://bryntum.com/products/gantt/docs/api/Gantt/model/TaskModel>
- <https://bryntum.com/products/gantt/docs/api/Gantt/model/TaskModelCore>
- <https://bryntum.com/products/gantt/docs/api/Gantt/feature/Rollups>
- <https://bryntum.com/products/gantt/docs/api/Gantt/feature/ParentArea>
- <https://bryntum.com/products/gantt/docs/guide/Gantt/data/treedata>
- <https://bryntum.com/products/gantt/docs/guide/Gantt/customization/styling>
- <https://bryntum.com/docs/resources/gantt.thin.css>
- <https://help.smartsheet.com/articles/765753-parent-rollup-functionality>
- <https://help.smartsheet.com/articles/504734-hierarchy-indenting-outdenting-rows>
- <https://help.smartsheet.com/articles/765675-work-with-gantt-chart>
- <https://support.teamgantt.com/article/17-subgroups>
- <https://support.teamgantt.com/article/107-percentage-complete-calculated>
- <https://support.teamgantt.com/article/22-reschedule-multiple-tasks>
- <https://support.teamgantt.com/article/18-task-colors>
- <https://support.teamgantt.com/article/8-dependencies>
- <https://support.teamgantt.com/article/165-critical-path>
- <https://help.ganttpro.com/hc/en-us/articles/16403302087314-Types-of-tasks-and-levels>
- <https://help.ganttpro.com/hc/en-us/articles/5423226483345-Creating-tasks>
- <https://help.ganttpro.com/hc/en-us/articles/5423260303121-Changing-task-type>
- <https://help.ganttpro.com/hc/en-us/articles/5486796642833-Collapse-Expand>
- <https://help.ganttpro.com/hc/en-us/articles/5423187790353-Standard-fields>
- <https://help.ganttpro.com/hc/en-us/articles/5486616253713-About-Gantt-chart>

### 协作任务工具

- <https://help.asana.com/s/article/subtasks>
- <https://help.asana.com/s/article/timeline>
- <https://help.asana.com/s/article/gantt-view-faq>
- <https://help.asana.com/s/article/auto-shifting-dates-for-dependent-tasks>
- <https://support.monday.com/hc/en-us/articles/360011905480-All-about-subitems>
- <https://support.monday.com/hc/en-us/articles/360015643840-The-Gantt-Chart-View-and-Widget>
- <https://support.monday.com/hc/en-us/articles/29810815287570-Multiple-levels-of-subitems-on-monday-com>
- <https://support.monday.com/hc/en-us/articles/40217517705234-Fix-timeline-dates-and-dependency-loops-with-multi-level-subitems>
- <https://help.clickup.com/hc/en-us/articles/6310249474967-Create-and-share-a-Gantt-view>
- <https://help.clickup.com/hc/en-us/articles/34108351520407-Sync-parent-and-subtask-dates>
- <https://help.clickup.com/hc/en-us/articles/29665922829335-Work-with-subtasks-from-tasks>
- <https://help.clickup.com/hc/en-us/articles/6304420229527-Incomplete-Warning>
- <https://help.clickup.com/hc/en-us/articles/6312128853015-Use-Automation-Triggers/>
- <https://support.atlassian.com/jira-software-cloud/docs/configure-custom-hierarchy-levels-in-advanced-roadmaps/>
- <https://support.atlassian.com/jira-software-cloud/docs/roll-up-values-in-advanced-roadmaps/>
- <https://support.atlassian.com/jira-software-cloud/docs/how-advanced-roadmaps-rolls-up-dates/>
- <https://support.atlassian.com/jira-software-cloud/docs/transition-an-issue/>
- <https://support.atlassian.com/jira-software-cloud/docs/show-full-hierarchy-while-filtering-issues-on-your-timeline/>
- <https://support.atlassian.com/jira-software-cloud/docs/create-a-work-item-and-a-subtask/>
- <https://linear.app/docs/parent-and-sub-issues>
- <https://linear.app/docs/projects>
- <https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/adding-sub-issues>
- <https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/browsing-sub-issues>
- <https://docs.github.com/en/issues/planning-and-tracking-with-projects/understanding-fields/about-parent-issue-and-sub-issue-progress-fields>
- <https://blog.github.com/changelog/2025-09-11-a-rest-api-for-github-projects-sub-issues-improvements-and-more/>
- <https://www.notion.com/help/tasks-and-dependencies>
- <https://www.notion.com/help/timelines>
- <https://www.notion.com/help/database-automations>

### 个人任务与国内工具

- <https://help.ticktick.com/articles/7055782219767349248>
- <https://help.ticktick.com/articles/7055782408586526720>
- <https://help.ticktick.com/articles/7055780375439605760>
- <https://www.todoist.com/help/todoist/features/use-sub-tasks-in-todoist-kMamDo>
- <https://www.todoist.com/help/todoist/features/create-an-uncompletable-task-in-todoist-QxQosZuF>
- <https://www.todoist.com/help/todoist/features/reset-a-sub-task-in-todoist-V6SRBGPw0>
- <https://developer.todoist.com/api/v1/>
- <https://culturedcode.com/things/support/articles/8491676/>
- <https://culturedcode.com/things/support/articles/9651894/>
- <https://culturedcode.com/things/support/articles/1100684/>
- <https://culturedcode.com/things/support/articles/2803577/>
- <https://support.apple.com/zh-cn/guide/reminders/remn32a9622b/7.0/mac/27>
- <https://support.apple.com/zh-cn/guide/reminders/remndbeda47c/7.0/mac/27>
- <https://support.microsoft.com/en-us/todo/add-steps-importance-notes-tags-and-categories-to-your-tasks>
- <https://support.microsoft.com/en-us/planner/add-a-checklist-to-a-task>
- <https://support.microsoft.com/en-us/planner/teams/advanced-capabilities-with-premium-plans-in-planner>
- <https://www.feishu.cn/hc/zh-CN/articles/684209533480>
- <https://www.feishu.cn/hc/zh-CN/articles/079881605227>
- <https://www.feishu.cn/hc/zh-CN/articles/206035228614>
- <https://www.feishu.cn/hc/zh-CN/articles/810923508490>
- <https://support.teambition.com/help/docs/60c8648d68465f00468fb338>
- <https://support.teambition.com/help/docs/60c8649768465f00468fb3ae>
- <https://support.teambition.com/help/docs/62e3a87b3ba49d0041d617d9>
- <https://pingcode.com/spaces/vDKAxrL6vSz/pages/6NZE-rFT>
- <https://pingcode.com/spaces/vDKAxrL6vSz/pages/SJDEDeIl>
