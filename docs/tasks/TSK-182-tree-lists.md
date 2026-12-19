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
