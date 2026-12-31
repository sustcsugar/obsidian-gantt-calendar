# Obsidian Gantt Calendar

[English](README.md) · **简体中文**　 | 　[看截图](#界面一览) · [试用示例库](#先在示例库里试试) · [安装](#安装与上手) · [进阶指南](docs/README-advanced_zh.md)

**把想法记在当下，把时间留给下一步。**

会后写下的待办、日记里的一句灵感、下周要交的初稿，都可以留在原来的笔记里。Gantt Calendar 把散落的任务排进同一张日历。临时改期，拖一下时间块，原笔记里的日期也会跟着变。

[![Obsidian 1.13+](https://img.shields.io/badge/Obsidian-1.13%2B-7C3AED?logo=obsidian&logoColor=white&style=flat-square)](https://obsidian.md)
[![最新版本](https://img.shields.io/badge/dynamic/json?label=version&query=%24.version&url=https%3A%2F%2Fraw.githubusercontent.com%2Fsustcsugar%2Fobsidian-gantt-calendar%2Fmaster%2Fmanifest.json&color=blue&style=flat-square)](https://github.com/sustcsugar/obsidian-gantt-calendar/releases)
[![桌面版测试](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/desktop.yml/badge.svg?branch=master&event=push)](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/desktop.yml?query=branch%3Amaster)
[![移动版测试](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/mobile.yml/badge.svg?branch=master&event=push)](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/mobile.yml?query=branch%3Amaster)
[![MIT 许可](https://img.shields.io/badge/license-MIT-2EA44F?style=flat-square)](LICENSE)

## 界面一览

点击图片查看大图。

### 安排今天，看看整个项目

| 今天的时间块 | 一周安排 | 整月计划 |
| :---: | :---: | :---: |
| [![今天的时间块](docs/images/desktop/day.png)](docs/images/desktop/day.png) | [![一周安排](docs/images/desktop/week.png)](docs/images/desktop/week.png) | [![整月计划](docs/images/desktop/month.png)](docs/images/desktop/month.png) |
| **项目甘特图** | **任务清单** | **首页概览** |
| [![项目甘特图](docs/images/desktop/gantt.png)](docs/images/desktop/gantt.png) | [![任务清单](docs/images/desktop/tasks.png)](docs/images/desktop/tasks.png) | [![首页概览](docs/images/desktop/home.png)](docs/images/desktop/home.png) |

右键点击任务卡片，选择**安排日期**。延期从原截止日往后算，没有截止日时从今天算。设置截止日期始终从今天算。用 ↑ 和 ↓ 在当前菜单里选择，按 Esc 逐层返回。触屏上长按任务卡片，松手后点选菜单项。

在首页、日、周、月、甘特、任务表格、侧栏任务列表或手机任务库打开**筛选**，把**项目**作为条件，与状态、标签、日期、属性等用“且”“或”“非”嵌套组合。各视图单独保存规则，清空后重开仍保持清空。可从首页管理项目，也可通过命令面板管理或创建项目。

日、周按时间布局。月历和甘特各有一个**排序**面板，可设置多个属性、方向、顺位、空值位置及条件排序。跨日任务仍按日历轨道排布，子任务仍跟随可见的父项。侧栏和手机任务库分别保存排序，手机端最多可拖动调整三条规则。

独立**任务列表**统一以表格显示。原来使用卡片的用户也会保留列布局、筛选、排序和层级设置。滚动时序号和任务描述保持固定。分栏可用宽度不足 276 像素时，描述列会随内容滚动，方便查看其他字段。在**列与布局**里可显隐、移动或调宽各列，选择 32、40 或 48 像素行高，保存命名布局。内置日常待办、项目管理、时间规划、完成复盘和知识库整理五种预设。切换布局保留排序和筛选。

打开**状态**列，可查看各状态的名称和图标，颜色沿用当前主题的状态配色。自定义复选框符号会显示对应的名称和书签图标。工具栏下方的表格不显示悬停提示。鼠标悬停在任务描述上时，整行高亮，文字保持原位。悬停或聚焦可编辑的任务描述后，选择右侧的**…（设置任务）**即可打开与右键相同的菜单。

表格沿用任务卡片的优先级箭头和彩色标签。普通优先级不显示箭头，点击空白的优先级单元格也能编辑。列宽不足时，**+N** 表示其余标签的数量，点击单元格可查看并编辑全部标签。在**任务卡片与表格显示**中关闭任务视图的优先级、标签或项目，会暂时隐藏相应列，已保存的布局保持不变。

日、周、月和甘特图的上一项、今天、下一项共用一块内凹背景。三个按钮紧挨排列，每个按钮的点击区域与标准工具栏按钮一样大，今天按钮会随较长的文字加宽。甘特搜索等其他操作保留独立按钮。桌面端各视图工具栏的上下间距一致，窄窗下操作区移到第二行。筛选、排序、分组和列表模式只显示图标，悬停或聚焦可查看提示，生效的设置和打开的菜单使用主题强调色。侧栏任务列表共用列表模式菜单，独立保存模式和折叠状态。日、周和侧栏任务卡片上的横向三点可打开任务操作。右键甘特任务描述时菜单在指针处打开，点击三点时菜单在按钮旁打开。

点击顶部工具栏的放大镜搜索，按 Esc 清空并关闭搜索框。**筛选**面板集中显示状态、标签、项目、快捷日期、时间范围、任务字段和内联属性。添加或修改筛选、排序和条件排序时，先选功能分组，再选字段。窄屏可点返回切换分组，键盘可按 Esc 逐级返回。自定义属性保留原名。排期日期依次取截止日期、计划日期、开始日期中的首个有效值。用“且”“或”组合条件，添加嵌套组，或用“非”对单条条件或整组取反。表达式预览和匹配数随编辑更新，空组和无效条件不参与计算。首次使用会显示已有筛选条件，在表格中清除它们不会改变其他视图的筛选。

点击表头排序，再点一次反转方向。按住 Shift 点击另一列表头可增加排序条件。**排序**面板支持调整顺位、将空值置顶或置底、添加条件排序或复制当前筛选条件。例如，按“（已逾期或高优先级）且未完成”筛选时只显示命中任务及其树形上下文。用同一条件排序时保留全部任务，可让匹配项排在前面或后面。结果相同时依次比较后续规则。树形模式只排列同级任务，平铺模式对整个列表排序。

打开**列表模式**，选择**平铺**或**层级展开**。切回**层级展开**会恢复原来的折叠状态。在平铺模式下也可以直接选择展开至某一层、**全部展开**或**全部折叠**。第 1 层只显示根任务。搜索期间的折叠操作仅对本次搜索生效。

通过**分组**入口按项目、状态、优先级、截止日或标签分组。一个任务可以同时出现在多个标签组里。分组期间列表临时平铺，**列表模式**不可用。选择**不分组**即可恢复原来的模式和折叠状态。表格会保存筛选、排序和分组设置，搜索词和分组折叠只在当前会话中保留。

工具栏控件和其他视图每处只显示一份提示。任务详情中的项目属于文件夹时，项目名称旁会显示路径。

单击**任务描述**格的文字或空白处即可编辑，也可聚焦后按 Enter 或 F2。Enter 保存，Esc 取消。单击链接会打开对应内容。点击状态、优先级、日期、标签或重复单元格可编辑对应字段。

单击**项目**格即可搜索并选择项目，空白项目格也可操作。选择**无项目**会明确取消归属。选择**跟随所在笔记**会移除显式绑定，若来源笔记属于项目，任务会继承该项目。任务始终留在原笔记中。若同一任务含多个项目标记，请先核对来源笔记。

点击序号选择任务，按住 Ctrl/Cmd 点选可增减任务，按住 Shift 点选可连续选择。被筛选或折叠隐藏的任务会移出选区。批量操作对同一个任务只执行一次。若有冲突，先核对来源笔记，再只重试失败项。用于显示上下文的行和重复预览只读。

桌面右栏的每日时间线中，全天任务超过 200 条时，可在全天区域内滚动浏览全部任务。

在任务卡片显示设置里，可以分别控制各视图和侧栏是否显示项目名。月视图已展开的 **+N** 列表会原位刷新。隐藏卡片上的项目名后，悬浮详情仍会显示所属项目。

每个窗口中的任务卡片和甘特条共用一个详情浮窗。切换视图或标签、窗口失焦或滚动源卡片所在列表时，已显示的详情会关闭，等待显示的详情也会取消。

### 随手记下，按线索找回来

在随想编辑区输入时，左侧竖线提示当前键盘焦点。

列表里，每条随想都有独立的气泡。点击正文标签，或聚焦后按 Enter 或空格，即可筛选该标签及其子标签。点击**重置**清除筛选。切到紧凑模式，一屏能多看几条，记录之间依然留有空隙。

误删了随想？打开**回收站**，在记录菜单里选择**恢复**。只有在回收站里才能逐条**永久删除**，操作前会再次确认。

| 列表 · 翻阅和编辑 | 对话 · 连续速记 | 时间流 · 按天回看 |
| :---: | :---: | :---: |
| [![列表 · 翻阅和编辑](docs/images/memo/list.png)](docs/images/memo/list.png) | [![对话 · 连续速记](docs/images/memo/chat.png)](docs/images/memo/chat.png) | [![时间流 · 按天回看](docs/images/memo/timeline.png)](docs/images/memo/timeline.png) |
| **热力图 · 按日期找** | **搜索 · 按标签筛选** | **分享工作室 · 预览图片** |
| [![热力图 · 按日期找](docs/images/memo/year.png)](docs/images/memo/year.png) | [![搜索 · 按标签筛选](docs/images/memo/filters.png)](docs/images/memo/filters.png) | [![分享工作室 · 预览图片](docs/images/memo/studio.png)](docs/images/memo/studio.png) |

### 同一条随想，六种分享风格

从随想菜单选择**导出图片**。给读书摘录选一张暖色纸，或用深色底分享一句晚安。下方六张图使用同一条示例记录，字体随设备而异。

| 晨光便签 | 松烟书斋 | 铅灰手稿 |
| :---: | :---: | :---: |
| [![晨光便签](docs/images/memo/sticky.png)](docs/images/memo/sticky.png) | [![松烟书斋](docs/images/memo/study.png)](docs/images/memo/study.png) | [![铅灰手稿](docs/images/memo/graphite.png)](docs/images/memo/graphite.png) |
| **社交画报** | **午夜独白** | **留白** |
| [![社交画报](docs/images/memo/editorial.png)](docs/images/memo/editorial.png) | [![午夜独白](docs/images/memo/midnight.png)](docs/images/memo/midnight.png) | [![留白](docs/images/memo/minimal.png)](docs/images/memo/minimal.png) |

### 出门在外，快速改个时间

| 日程 | 月历 | 任务库 | 筛选 | 搜索 |
| :---: | :---: | :---: | :---: | :---: |
| [![手机日程：折叠周条与逾期任务。](docs/images/mobile/thumbs/agenda.png)](docs/images/mobile/agenda.png) | [![手机月历：日期圆点和所选日期的任务列表。](docs/images/mobile/thumbs/month.png)](docs/images/mobile/month.png) | [![手机任务库：任务行与筛选入口。](docs/images/mobile/thumbs/library.png)](docs/images/mobile/library.png) | [![手机筛选弹窗：状态、优先级与标签筛选。](docs/images/mobile/thumbs/filter.png)](docs/images/mobile/filter.png) | [![手机搜索结果：高亮匹配文字。](docs/images/mobile/thumbs/search.png)](docs/images/mobile/search.png) |
| **配套侧栏** | **任务面板** | **完整编辑器** | **日期选择器** | |
| [![手机配套侧栏：独立日期与逾期列表。](docs/images/mobile/thumbs/sidebar.png)](docs/images/mobile/sidebar.png) | [![手机紧凑任务面板：标题、日期、标签与优先级。](docs/images/mobile/thumbs/task-sheet.png)](docs/images/mobile/task-sheet.png) | [![手机完整编辑器：日期、优先级、标签、周期与父任务。](docs/images/mobile/thumbs/task-editor.png)](docs/images/mobile/task-editor.png) | [![手机日期时间选择器：快捷选项与滚轮。](docs/images/mobile/thumbs/date-picker.png)](docs/images/mobile/date-picker.png) | |

手机画面来自 Obsidian 桌面端的移动模拟。随想截图来自运行当前开发版的独立示例库，已发布版本可能有所不同。

<details>
<summary>更多桌面操作与截图说明</summary>

| 并排查看 | 创建任务 |
| :---: | :---: |
| [![并排查看](docs/images/desktop/sidebars.png)](docs/images/desktop/sidebars.png) | [![创建任务](docs/images/desktop/task-form.png)](docs/images/desktop/task-form.png) |
| **选择日期范围** | **查看当日全部任务** |
| [![选择日期范围](docs/images/desktop/task-date-filter.png)](docs/images/desktop/task-date-filter.png) | [![查看当日全部任务](docs/images/desktop/month-overflow.png)](docs/images/desktop/month-overflow.png) |

首页与随想界面来自 Obsidian 1.16.2，使用体验库的 150 条示例记录。其余桌面截图来自 Obsidian 1.15.1。手机模拟视口为 390 × 844。

</details>

## 从一句灵感到一场分享会

**周一，先把问题记下来。** 路上想到一句开场白，打开随想写下「如果听众只记得一件事，会是什么？」加上 `#分享会`，保存到今天的日记。接连冒出几个例子时，切到对话模式一条条写。这里记录的是你自己的思路。

**周二，给初稿留出一小时。** 在会议笔记里写下「整理三个案例」，给它安排一段时间。打开日视图，看看它和哪些会议撞了时间。拖到下午的空档，回到会议笔记还能看到当初讨论的上下文。

桌面日视图按你选择的起止字段显示周期任务预览，也支持用创建日期作为起点或终点。预览保留原时刻，遵循筛选条件和数量上限。预览只读，点击卡片或复选框可打开原任务。

**周四，确认哪些事还没做完。** 把写稿、配图和彩排归到同一个项目。打开甘特图看各自的起止日期，判断初稿晚一天会不会挤掉彩排。出门后收到新的场地安排，也可以在手机上搜到彩排任务，直接改时间。

**分享结束，给下次留一份笔记。** 搜索 `#分享会`，按天展开时间流，把最有用的几条随想一起发送到复盘笔记。原记录仍在日记里。回到首页，还可以查看这一周完成的任务和专注时间。

## 先在示例库里试试

[Flow Lab](example-vault/00%20Start%20Here.md) 是一套带日记、项目和练习任务的英文示例课程。想先熟悉操作，可以下载[项目源码](https://github.com/sustcsugar/obsidian-gantt-calendar/archive/refs/heads/master.zip)并解压，在 Obsidian 中选择**打开文件夹为仓库**，选中其中的 `example-vault` 文件夹，在这个库里安装并启用插件。

从 [Plugin Tour](example-vault/Plugin%20Tour.md) 出发，挑一条任务改期，再打开原笔记看看哪一行变了。示例库与你平时使用的笔记库分开。

[![在示例库里并排查看课程笔记和每日时间线](docs/images/desktop/note.png)](docs/images/desktop/note.png)

## 安装与上手

需要 **Obsidian 1.13.0 或更高版本**。打开 **设置 → 第三方插件 → 浏览**，搜索 **Gantt Calendar**，安装并启用。也可以查看[手动安装和更新方法](docs/README-advanced_zh.md#安装)。

在桌面端，点击左侧功能区里[带三条彩色横条的紫色日历](brand/compact.svg)，即可打开甘特日历。

1. 在任意笔记里粘贴下面这行，把两个日期都换成今天。
2. 打开命令面板，搜索 **Gantt Calendar**，选择**日视图**（Day）。
3. 把“整理三个案例”拖到另一个小时，再回到原笔记核对时间。

```markdown
- [ ] 🎯 整理三个案例 🛫 2026-12-24 09:00 📅 2026-12-24 10:00
```

**没看到任务？** 默认只显示带有 `🎯 ` 前缀的任务，图标后有一个空格。可以在插件的**任务**设置里改成自己的标记，或清空前缀。无需另外安装 Tasks 或 Dataview。

### 本机任务快照

默认按库在本机 Obsidian 存储中保存匹配的 Markdown 任务行、行号、路径和文件版本信息。快照不含周围段落，插件不会上传快照。在命令面板执行 **Disable and clear local task snapshot** 可关闭并清除，执行 **Enable local task snapshot on next scan** 可在下次扫描时启用。桌面月视图会标明索引期间的部分结果，请等索引完成后再使用统计。

## 继续探索

在**首页 → 年度任务画像**中，点选月份即可按完成日筛选完成记录，或按排期日查看当月任务。排期依次取截止日、计划日、开始日。点选其他月份直接切换，再点已选月份清除月份筛选。

在**首页 → 编辑布局**中，可以重复添加模块、分别设置，再拖动手柄换位。桌面宽窗可拖动斜箭头调整宽高。手机首次沿用桌面顺序，之后单独保存。**完成**保存当前端布局，**取消**放弃本次改动，包括恢复默认。停用模块会保留设置，永久删除只移除该实例配置。

在**任务复盘**标题栏中，点箭头切换周期，点日期区间回到本周或本月。点击左侧的总数、已完成、未完成或专注分钟，在弹窗中查看当周或当月的明细。点击右侧柱状图仍在首页查看当天的完成记录。

首页模块以淡色轮廓区分。桌面编辑时，点阵标出边长 24 像素的方格。移动模块或拖动右边、底边、右下角时，边缘会吸附到点阵。进入编辑或改变分栏宽度时，模块四边自动对齐点阵。内容撑高时向上补足整行，画布不足一格的余宽留在右侧。模块可贴边，也可留空。悬停、聚焦或轻点左上角的移动手柄可展开设置和停用按钮，浮动操作栏不占模块高度。取消保留原布局，点完成才保存草稿。拖动模块时按 Esc 可撤销本次拖动。模块面板默认靠当前标签页右侧，拖动标题栏可在该页内移动面板。位置保留到退出编辑。把模块拖入空位时，上方模块的实际底边决定落点。调高右侧模块不会拉伸左侧模块。桌面项目看板可选自动、单列或双列，长名称自动换行。时钟最小为 240 × 300 像素，项目看板最小宽度为 216 像素，双列为 412 像素，实际尺寸向上对齐网格。完成记录的标题、范围和搜索框保持在列表上方，拖高模块能看到更多记录。滚到列表边界后继续滚动即可浏览首页。任务列表按可用高度显示完整行，放不下时可翻页。在首页工具栏选择**编辑布局**，同一位置可开合面板、恢复默认、取消或点**完成**保存。点击整行可添加模块，列表下方可恢复已停用的模块。按 Esc 关闭面板，焦点回到打开面板的按钮。桌面端拖动模块右下角，或聚焦后按方向键调整宽高。

新库首页先显示今日任务和共享番茄钟。升级保留原有排列和启动视图。开启**跟随首页**后，卡片自身规则与已保存的首页筛选共同生效。可在布局编辑器中设置卡片筛选及任务顺序。点击日期和统计时段产生的选择只在当前会话生效。专注历史按单个必选项目和记录日期筛选。随想活动保留独立筛选和遮蔽设置。索引期间，任务预览仅支持打开原文。隐藏时钟后仍会继续计时。

| 你想做什么 | 从这里开始 |
| --- | --- |
| 换个位置保存随想 | [随想设置](docs/README-advanced_zh.md#工作区与随想) |
| 回顾这一周，调整专注时长 | [首页和番茄时钟](docs/README-advanced_zh.md#首页) |
| 把进度表放进项目笔记 | [项目笔记](docs/README-advanced_zh.md#项目笔记和嵌入视图) · [嵌入示例](docs/README-advanced_zh.md#代码块速查) |
| 设置重复任务，整理父子任务 | [任务写法](docs/README-advanced_zh.md#任务语法) · [示例笔记](example-vault/Projects/Task%20Workbench.md) |
| 在手机上筛选和排序 | [手机操作指南](docs/README-advanced_zh.md#手机操作指南) |
| 连接飞书任务 | [同步说明](docs/README-advanced_zh.md#飞书同步) · 新用户默认关闭同步。在同步设置中打开「启用任务同步」后，在桌面授权。关闭后隐藏状态栏同步信息并保留配置。测试会写入真实任务，请先备份并用独立账号试用。 |

[进阶指南](docs/README-advanced_zh.md) · [开发指南](docs/README-advanced_zh.md#开发) · [版本记录](https://github.com/sustcsugar/obsidian-gantt-calendar/releases) · [反馈问题](https://github.com/sustcsugar/obsidian-gantt-calendar/issues) · [MIT 许可](LICENSE)

反馈时请附上插件和 Obsidian 版本、设备以及能复现问题的示例。请删去私人笔记和账号信息。

## 隐私与网络访问

任务与项目索引、速记搜索和链接建议可在本地枚举库内文件路径、读取匹配的笔记。复制操作可将文本、链接、图片或所选令牌写入系统剪贴板。粘贴使用你提供的内容。请妥善保管复制的令牌。

新安装默认关闭任务同步。仅启用飞书任务，旧微软与 CalDAV 配置保留且不会触发请求。启动时不立即同步。启用同步并授权后，如设置正数间隔，首次定时同步在该间隔后执行。

桌面授权会打开 **accounts.feishu.cn**，传递应用 ID、权限、状态参数及配置的回调地址。浏览器将授权码返回该地址。插件通过 HTTPS 向 **open.feishu.cn** 提交应用 ID、密钥及授权码或刷新令牌来换取令牌。连接测试和清单查询使用访问令牌读取账号与清单信息。手动和定时同步可读取或发送任务与清单标识、标题、描述、日期、完成状态和负责人。测试写入和清空清单会改变真实远端任务。请保护含凭据的插件设置及备份。

关闭同步会保留设置、停止定时器，阻止新请求和重试。重定向和在途请求由 Obsidian 管理。插件会拒绝可见的重定向，无法撤回已发送的数据，也无法控制宿主内部跟随的跳转。

桌面速记捕获独立于同步。CLI 接收速记正文和可选的重试标识。手动启动本地 HTTP 监听后，可凭临时令牌通过 127.0.0.1 写入，直至停止服务或卸载插件。

<details>
<summary>路线图与开发者检查清单</summary>

## 开发路线图

- [x] 跨笔记显式父子任务
- [x] 在连续的 Markdown 列表内按空格或 Tab 缩进推断子任务。显式 `parent` 优先，读取时不会添加 ID 或元数据。甘特图在当前会话中保留无 ID 父任务的各层折叠状态，前提是任务身份和标题不变。有 `tid` 的父任务重启后仍保留折叠状态。
- [ ] 依赖驱动自动排期

后续方向还包括嵌套标签、多行任务、Outlook 与飞书日历订阅、Microsoft To Do 以及 CalDAV。详见[当前任务](TODO.md)与[文档导航](docs/README.md)。

贡献代码前可按需运行下列检查。完整步骤见[开发指南](docs/README-advanced_zh.md#开发)。

```sh
npm run verify
npm run test:visual
npm run bench:gantt
npm run bench:browser
npm run check:tasks
npm run check:docs
npm run vault -- create
```

</details>
