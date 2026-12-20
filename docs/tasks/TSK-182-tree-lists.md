# TSK-182 在任务视图和侧栏切换树形列表并独立折叠

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression
Depends-On: TSK-177
Related: TSK-174

## 目标与来源

在任务视图和侧栏切换树形列表并独立折叠

来源 · TSK-174 · C1 C2 C3 C4 C7 S1 P3 · T04 T05 T08

## 验收

父 30 日子 18 日独立项 19 日符合 T04 两种顺序；进度 3/5 不级联，路径及异常可见，深层缩进受限，折叠仅投影可见行，独立保存并延后清理，批量合并写，减弱动画

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → open · 拆票完成，尚未实施。等待前置票验收通过并附证据。

## 实施与验证

[规格与验收矩阵](../plans/2026-12-19-calendar-list-spec.md) · C1 C2 C3 C4 C7 S1 P3 · T04 T05 T08

写入范围包括 TaskView、TaskListPanel、共享行组件、calendarStore、设置保存及样式 及对应自动化测试。

验证入口为两个列表切模式、递归开合、批量展开至指定深度并重启。使用隔离合成数据，先记录现状再验证通过条件。将命令、环境、实际结果和未覆盖项回填本页，设备未测须单列。

- 2026-12-19 · open → partial · T04 calendarHierarchy 和 listProjection 覆盖树形、平铺、折叠与统计。独立 Obsidian 点击分支 aria-expanded 变为 false，再次点击展开。待持久化重启矩阵。

- 2026-12-19 · partial → partial · 2026-12-19 · 用户反馈调整：层级/平铺切换不再放在列表控件行。任务视图移到悬浮工具栏右侧排序按钮之后，用 list-tree/list 图标加 aria-pressed 表示当前模式（窄窗时进入 ⋯ 菜单）；侧栏任务列表移到搜索框下的筛选图标行末尾，同样为图标按钮。列表控件行只保留展开层级与计数，手机任务库控件行保持原样。新增 useListMode 共享偏好读写。calendarHierarchy 新增回归：两处切换入口、aria 状态、listPrefs.task 与 sidebar 独立记忆、控件行不再重复；同步修正原有“切换平铺”用例改用工具栏入口。双语 README 第 93 行已说明入口位置。npm run verify 全量通过（12 步，921 项）。Chrome 合成布局核对两处按钮均落在各自控制条内。

- 2026-12-19 · partial → partial · 2026-12-19 · 用户反馈修复（C2 缩进）：原实现只按深度加 padding，父项的箭头按钮（29px）占据的位置恰好等于一级缩进，子项内容与父项内容齐平甚至更靠左。改为每行固定保留箭头槽位（主列表 20px、侧栏 14px、手机 44px），箭头与槽位同宽，叶子用空占位；内容偏移 = 深度 × 步长 + 槽位，每级精确缩进 20/14px。槽位改为固定长度，避免百分比在箭头容器内解析成极小值；步长上限改为 30% /(层数+1)。树线竖线对准父项箭头中心，叶子横线引到正文、分支横线止于箭头。Chrome 合成三级树实测：任务视图 60/80/100px、侧栏 14/28/42px，截图 artifacts/174/review/indent-after-*.png。新增 calendarHierarchy 回归校验每行槽位结构与箭头归属。手机端槽位 44px 使顶层叶子也让出 44px，待 M2 真机核对。npm run verify 全量通过（12 步，922 项）。

- 2026-12-20 · partial → partial · 2026-12-19 · 用户反馈调整（C2/C3 视觉）：1) 取消 ├ └ 树线，改为引用块式竖线：每个子项行在本级缩进起点外侧 6px 画 2px 竖线，连续子项首尾相接标出分支范围；颜色跟随父项卡片左侧色条（未完成取 --gc-task-pending，已完成取状态色），周期预览为虚线；竖线按缩进起点定位，手机 44px 槽位不会与箭头重叠。2) 任务视图序号改到行首固定列（TreeList.renderLeading，--tree-leading 32px），所有层级共用一列，只有卡片随层级缩进；上下文行也连续编号。3) 父项分支进度移入卡片：TaskCard 新增 progress 属性，在描述后渲染小进度条与 done/total；信息行不再放进度条，侧栏/手机及弱化上下文行仍在信息行显示数字。移除 .gc-tree-line、.gc-task-view__row。Chrome 实测：序号列固定 32px，卡片 52/72/92px（主）与 14/28/42px（侧），竖线与进度条可见，截图 artifacts/174/review/indent-quote2-*.png。calendarHierarchy 回归改为校验序号列、无树线、竖线归属、卡片内进度与侧栏数字。规格 C2/C3 与 ADR-003 已同步改写，双语 README 第 93 行同步。npm run verify 全量通过（12 步，922 项）。

- 2026-12-20 · partial → partial · 2026-12-20 · 用户反馈修复（C2 外层引用线）：原实现只画祖先层，外层竖线仍会随当前子项缩进；改为每行绘制 `[...ancestors(row), row]`，即同时保留自身层级与全部祖先层级引用线，并用 `data-guide-depth` 标明所属深度、`data-guide-self` 标明当前行自身层级。样式以“箭头宽度 + 6px 引用线槽”定位，depth d 的线固定在 `--tree-leading + d × --gc-step + --gc-arrow`，始终位于对应层级卡片左缘外侧 6px，不随当前行深度平移，颜色跟随该层级卡片状态色；周期预览行只将自身层级线改为虚线，祖先线保持实线。手机端保留 44px 触控箭头列，引用线和卡片在箭头列之后按层级缩进，避免 14px 步长压住深层箭头。`tests/calendarHierarchy.test.ts` 改为校验深度序列 `0..depth`、自身标记与状态色，全量 43/43 通过。Chrome 159 合成探针（Node v26.13.0 / darwin arm64）实测：主任务视图 depth 0–3 卡片左缘 78/98/118/138px，引用线分别为 [72]、[72,92]、[72,92,112]、[72,92,112,132]；侧栏卡片 37/51/65/79px，引用线分别为 [31]、[31,45]、[31,45,59]、[31,45,59,73]；手机卡片 71/85/99/113px，引用线分别为 [65]、[65,79]、[65,79,93]、[65,79,93,107]，箭头固定占用 [21,65] 且与引用线不重叠。截图 artifacts/174/review/guide-after-main.png、guide-after-side.png、guide-after-mobile.png。规格 C2、ADR-003 与双语 README 已同步。`npm run verify` 全量通过（12 步，73 套件 923 项；lint 0 error/67 条既有 warning；build、check:tasks、check:docs、check:moves、check:tools、check:verify、bench:gantt、test:visual、bench:browser 均通过）。本轮未在真实 Obsidian 桌面重载或触屏真机复测，TSK-182 继续保持 partial，待设备矩阵验收。

- 2026-12-20 · partial → partial · 2026-12-20 · 用户决定移除引用式竖线，恢复树状连接线（C2）：`TreeList` 不再生成引用线，改回每行一个当前父项连接线；对仍会延伸到后续兄弟的祖先分支，额外生成只含竖线的延续线。树线用 `--tree-line-depth` 定位到父项箭头槽位中心，当前连接线不随子项缩进；末项收线，分支横线止于箭头、叶子横线连到正文，周期预览仅当前层级线为虚线。任务视图行首固定序号列、卡片内父项进度及手机 44px 触控箭头列均保留；手机端树线和卡片位于箭头列右侧并随层级缩进，不压住箭头。`tests/calendarHierarchy.test.ts` 改为校验当前线、祖先延续线、末项、叶子及样式变量，43/43 通过；`npm run build` 通过。Chrome 合成四级树探针实测：主任务视图根任务无树线，depth 1 为 `[0]`，depth 2 为 `[0 延续, 1 当前]`，depth 3 为 `[0 延续, 1 延续, 2 当前]`，树线落在对应父项箭头列中心；侧栏同样保留祖先延续线；手机树线位于对应父卡片左缘外侧 4px，箭头固定占用 [21,65] 且不与树线重叠。截图 artifacts/174/review/tree-after-main.png、tree-after-side.png、tree-after-mobile.png。规格 C2、ADR-003 与双语 README 已同步。`npm run verify` 全量通过（12 步，73 套件 923 项；lint 0 error/67 条既有 warning；build、check:tasks、check:docs、check:moves、check:tools、check:verify、bench:gantt、test:visual、bench:browser 均通过；首次因 Chrome 沙箱启动失败，授权后沙箱外重跑通过）。本轮未在真实 Obsidian 桌面重载或触屏真机复测，TSK-182 继续保持 partial，待设备矩阵验收。

- 2026-12-20 · partial → partial · 2026-12-20 · 用户反馈修复（C2 缩进与树线统一锚定）：复盘确认连接线与缩进原为两套独立公式：`.gc-tree-line` 宽度按 `--gc-step - --gc-slot / 2 + 4px` 另算（叶子另有 `--gc-step + --gc-slot / 2`），不跟随缩进后的卡片左缘；同时 `.gc-tree-leading` 作为可收缩 flex 项按序号内容取宽（个位约 7.8px、两位约 15.6px），导致一级任务 10–15 比 1–9 右移约 8px。现将缩进、卡片左缘与树线收敛到同一组变量：`.gc-tree-entry` 派生 `--tree-indent: depth × step` 与 `--tree-card-left: leading + indent + slot`；`.gc-tree-content` 用 `--tree-indent` 内边距缩进；`.gc-tree-line` 的 `--tree-line-left` 定位到对应父项箭头槽位中心，宽度为 `--tree-card-left - --tree-line-left`，`::after` 横线 `width:100%`，统一止于缩进后的卡片左缘；祖先延续线 `[data-continuation]` 仅保留 1px 竖线且无横线，`data-leaf` 不再改变线宽；手机端保留 44px 触控箭头列，树线与卡片在其右侧按层级定位。序号列：`.gc-tree-task` 固定 `--tree-leading:32px`，`.gc-tree-leading` 与 `.gc-task-view__index` 均 `flex:0 0 32px` 且 `width/min-width:32px`，无 `renderLeading` 的侧栏/手机 fallback 为 0px。`tests/calendarHierarchy.test.ts` 新增几何回归（剥离 CSS 注释后校验统一变量、固定 32px 序号列、延续线、末项与叶子线宽），44/44 通过；`npm run build` 通过。Chrome 合成四级树探针通过：主视图根卡片 72px、depth 1/2/3 为 92/112/132px，当前线 62→92、横线末端与卡片左缘误差 ≤0.5px，祖先延续线宽 1px 且无横线；侧栏根 31px、depth 1/2/3 为 45/59/73px；手机根 73px、depth 1/2/3 为 87/101/115px，44px 箭头列 [21,65] 不与树线重叠；截图 artifacts/174/review/tree-after-main.png、tree-after-side.png、tree-after-mobile.png。真实 Obsidian 1.15.0（知识库，2560×1335）任务视图像素核对：一级任务卡片左缘 1–3、6–9 为 x≈420–421，10–15 同为 x≈419–421（不再因两位数序号偏移）；任务 3 卡片左缘 ≈420，子任务 4/5 为 ≈440/441（+20px）；连接线竖线 x=411 对齐父项箭头槽位中心，横线 y=445 从 411 延伸至 441，正好止于卡片左缘不重叠，末项 5 收线；截图 artifacts/174/review/obs-real-tree-after.jpg、obs-real-tree-after-rows3-5.png、obs-real-tree-after-rows10-15.png。规格 C2、ADR-003 与双语 README 第 93 行同步改写。`npm run verify` 全量通过（12 步，73 套件 924 项；lint 0 error/67 条既有 warning；test:visual 与 bench:browser 因沙箱内 Chrome EPERM 首次失败，授权沙箱外重跑通过）。真实触屏真机仍未复测，继续保留 partial；本轮桌面验证仅覆盖真实库的单层父子，四层嵌套由 Chrome 合成探针覆盖。

- 2026-12-20 · partial → partial · 2026-12-20 · 用户反馈移除跨文件来源文件名：`TreeList` 原在 `row.parent.task.filePath !== t.filePath` 时把来源 basename 追加到卡片下方信息行，导致跨文件子任务出现 `2026-12-20.md`；即使删除文件名，原条件中的 `row.parent` 仍会留下空的 4px 信息行。现移除该文件名渲染与 `row.parent` 展开条件，仅在进度数字、异常、搜索命中或隐藏项提示存在时渲染信息行；跨文件关系索引、来源路径和行号保持不变，完整路径仍可在分支菜单查看。`calendarHierarchy` 新增跨文件子任务“无信息行且无来源文件名”回归。规格 C7 与 ADR-003 同步改写，双语 README 原未描述该文件名，无需改动。`npm run verify` 全量通过（12 步，73 套件 924 项；lint 0 error/67 条既有 warning；build、check:tasks、check:docs、check:moves、check:tools、check:verify、bench:gantt、test:visual、bench:browser 均通过；首次沙箱内 Chrome EPERM，授权后全量重跑通过）。真实 Obsidian 重载与触屏真机未复测，TSK-182 继续保持 partial。

- 2026-12-20 · partial → partial · 用户反馈删除父任务后的异常提示与行级信息位置：确认删除只删父任务自身 Markdown 行，不级联或改写子任务；子任务保留 `parent::` 与完整子树，父 `tid` 消失后作为 `orphan` 根节点显示，撤销恢复。原 `.gc-tree-info` 下方信息行已移除；`relationWarning`、`searchHit`、`hiddenCount/onRevealHidden` 与分支进度统一传入 `TaskCard`/`MobileRow`，普通行提示全部在卡片或移动行内联，弱化上下文行保留单行 `.gc-tree-context-row`，不再有任务下方提示行；搜索命中仅显示描述或标签片段，路径命中不显示来源文件名。`TaskCard` 关系异常提示不受普通 `showWarning` 隐藏。`tests/calendarHierarchy.test.ts`、`tests/listProjection.test.ts`、`tests/deleteTask.test.ts`、`tests/mobileWorkspace.test.ts` 新增回归。`npm run verify` 全量通过（12 步，73 套件 929 项；lint 0 error/67 条既有 warning；build、check:tasks、check:docs、check:moves、check:tools、check:verify、test、bench:gantt、test:visual、bench:browser 均通过；首次沙箱内 Chrome EPERM，授权后重跑通过）。真实 Obsidian 重载与触屏真机未测，TSK-182 继续保持 partial；规格 C3/C5/C6/C7、ADR-003 与双语 README 已同步。

## 手机紧凑工作区专项交接 · 2026-12-20

- 规格与覆盖 · Q1 Q2 的范围边界与回归；本票不承接增量实现，只守护 [ADR-003](../adr/ADR-003.md) 在桌面任务视图与侧栏的原有行为（REQ-2/AC-2 的桌面/侧栏回归部分）。
- 写入范围 · 无主动产品代码写入；只核对/回归 `src/ui/components/TreeList.tsx`、`src/ui/components/TaskCard.tsx`、`src/ui/views/TaskView.tsx`、`src/styles/base.css` 与 `styles.css` 的桌面/侧栏输出。共享 `TreeList` 若新增手机主工作区变体，必须隔离，不得改变桌面/侧栏。
- 公开测试入口 · `tests/calendarHierarchy.test.ts`、`tests/listProjection.test.ts`、`npm run test:visual`、`npm run verify`；桌面 Obsidian 独立窗口检查树形列表与侧栏。
- 可观察验收 · 桌面任务视图与侧栏继续遵守 ADR-003：按层级缩进、树状连接线/延续线、箭头列、固定序号列、父项加粗与进度、独立折叠与批量展开、模式偏好持久化均不回退；手机主工作区零缩进不改写桌面向导或数据语义。保留当前未提交的层级视觉改动。
- 真实前置 · 原有 `Depends-On: TSK-177` 保留；TSK-177 仍 partial，故本票不能因本增量改标完成或就绪。与 TSK-195 只共享 `TreeList`/CSS 写入面，不把 TSK-195 列为业务前置，但 TSK-195 合入后必须重跑本票回归。
- 剩余阻塞及解除 · TSK-177 最终验收与桌面设备矩阵完成前继续 partial。ADR-003 仍按桌面/侧栏原规则决定；手机主工作区零缩进例外由 TSK-195 在 ADR 中显式限定。

- 2026-12-20 · partial → partial · TSK-195 与 TSK-186 合入 `master` 未提交工作区后，已重跑共享 `TreeList` 回归：`tests/calendarHierarchy.test.ts`、`tests/listProjection.test.ts` 及完整 `npm run verify` 均通过（12 步，73 suites / 952 tests）。桌面任务视图与侧栏继续使用按层级缩进、树状连接线/祖先延续线、左侧箭头槽、固定序号列与独立折叠偏好；手机主工作区零缩进例外未外溢。保持 partial / needs-regression：仍待真实桌面 Obsidian 重载与设备矩阵，且 `Depends-On: TSK-177` 仍为 partial。
