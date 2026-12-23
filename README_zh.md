# Obsidian Gantt Calendar

[English](README.md) · **简体中文**　|　[安装](#安装) · [界面截图](#界面截图) · [示例库](#示例库) · [任务语法](#任务语法) · [飞书同步](#飞书同步)

[![Obsidian 1.13+](https://img.shields.io/badge/Obsidian-1.13%2B-7C3AED?logo=obsidian&logoColor=white&style=flat-square)](https://obsidian.md)
[![最新版本](https://img.shields.io/badge/dynamic/json?label=version&query=%24.version&url=https%3A%2F%2Fraw.githubusercontent.com%2Fsustcsugar%2Fobsidian-gantt-calendar%2Fmaster%2Fmanifest.json&color=blue&style=flat-square)](https://github.com/sustcsugar/obsidian-gantt-calendar/releases)
[![Verify](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/verify.yml/badge.svg?branch=master)](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/verify.yml)
[![MIT 许可](https://img.shields.io/badge/license-MIT-2EA44F?style=flat-square)](LICENSE)

**写进笔记，放进日程，看见全局。**

任务留在原笔记。把散落在各处的任务汇入日历、甘特图和手机视图；拖动、编辑或勾选后，改动会直接写回原来的 Markdown 行。

![全屏甘特图：跨笔记分层任务、进度汇总和日期条。](docs/images/desktop/gantt.png)

**七个桌面视图** · 任务列表与每日时间线侧栏 · 手机日程与任务库 · Tasks + Dataview · 跨笔记层级 · 周期任务 · 可选飞书同步

## 核心能力

| 能力 | 能做什么 |
| --- | --- |
| **七种视图** | 首页汇总任务成果。日、周、月、年、任务视图与甘特图共用同一任务索引，编辑时写回原 Markdown。 |
| **直接操作** | 就地拖动、缩放、勾选或编辑任务；快速创建与编辑面板还提供批量粘贴、周期预览、外部修改保护和真实快照撤销。 |
| **两种任务语法** | Tasks emoji 与 Dataview 行内字段可以单独或混合使用，支持优先级、标签、自定义状态和周期任务。 |
| **跨笔记层级** | 父子任务可以位于不同笔记；甘特图汇总父任务日期与进度，但不改写原计划日期。 |
| **桌面与手机** | 桌面端可停靠任务列表与每日时间线侧栏；手机端有日程、带状态/优先级/标签筛选的可搜索任务库和完整编辑器。甘特图仅桌面端提供。 |
| **按工作方式设置** | 日记、时区与时间格式、农历节气节日、年视图热力图、甘特日期字段、任务卡片内容与自定义状态。 |

## 首页

在桌面视图栏点**首页**，手机端从日历或任务页点**更多 → 首页**。也可以运行**打开首页**命令，或在常规设置里将首页设为默认视图。

- **任务复盘**按周或月显示完成、新建、按期完成率和专注分钟数。进行中的周或月与上期同期对比。按期率只统计有截止日期且能判断是否按期的完成项。截止时间精确到分钟时，同日完成但缺少完成时刻的任务不参与计算。
- **完成记录**支持本期、全部、日期未知三种范围。点击复盘柱形、年度月份、最高完成日或常用标签可查看对应明细。按标题、标签或路径搜索，点任务定位到源笔记。
- **年度任务画像**按年展示完成量、活跃天数、最长连续天数、月度分布、每日热力图和常用标签。以上任务数据来自当前任务索引。修改、取消勾选或删除任务会改变统计。没有完成日期的已勾选任务仅出现在全部和日期未知记录中。取消项和周期预览不计入完成量。
- **番茄时钟**每轮专注 25 分钟，完成后切到 5 分钟短休，当天每四轮切到 15 分钟长休。各段手动开始，可暂停、继续或重置。可填写主题或搜索未完成任务带入标题。切换视图后计时继续，重开时按时间戳恢复。只有完整专注轮次计入结束日。主题、计时状态和记录保存在本机当前库的本地存储中，不修改笔记，也不跨设备同步。系统挂起期间可能延迟提醒。

## 界面截图

桌面截图使用 Obsidian 1.15.1 en-US 与独立英文示例库，窗口为 `1680 × 1050`（`week.png` 为 `1680 × 1600`，均按 1.5× 截取）。手机截图来自 Obsidian 桌面端的移动模拟，视口为 `390 × 844`，并非实体设备；实体触屏验收仍待完成。点击缩略图可查看原尺寸。

### 桌面端

| 日视图 | 周视图 | 月视图 |
| :---: | :---: | :---: |
| [![日视图：小时时间线旁打开当日日记。](docs/images/desktop/day.png)](docs/images/desktop/day.png) | [![周视图：全天任务与七列小时网格。](docs/images/desktop/week.png)](docs/images/desktop/week.png) | [![月视图：跨日任务条与溢出标记。](docs/images/desktop/month.png)](docs/images/desktop/month.png) |
| **年视图** | **任务视图** | **日期范围** |
| [![年视图：每日任务数与热力图。](docs/images/desktop/year.png)](docs/images/desktop/year.png) | [![任务视图：列出状态、优先级、日期和标签。](docs/images/desktop/tasks.png)](docs/images/desktop/tasks.png) | [![任务日期范围菜单：全部、日、周、月与六个日期字段。](docs/images/desktop/task-date-filter.png)](docs/images/desktop/task-date-filter.png) |
| **侧栏** | **创建任务** | **月历溢出** |
| [![右侧栏中的任务列表与每日时间线，以及旁边的甘特图。](docs/images/desktop/sidebars.png)](docs/images/desktop/sidebars.png) | [![创建任务弹窗：标题、日期、优先级和标签字段。](docs/images/desktop/task-form.png)](docs/images/desktop/task-form.png) | [![日期溢出浮层：列出月格放不下的任务。](docs/images/desktop/month-overflow.png)](docs/images/desktop/month-overflow.png) |

### 手机端

任务标题下方的日期按 `YYYY-MM-DD` 显示，图标标明日期或时刻的含义。带勾的日历表示截止，带时钟的日历表示计划，圆形播放图标表示开始。任务库和逾期列表默认优先显示截止日期，其次是计划日期，最后是开始日期。

在日程或侧栏中，点**今天**、**逾期**或**已完成**可分别折叠和展开各组。已完成的任务归入实际完成当天的**已完成**组，日历圆点和每日计数同步更新。未记录完成日期的旧任务仍按原排期显示。

任务编辑面板从屏幕底部打开，背后的工作区保持原有亮度。点描述框后，整个面板随键盘弹出向上滑动。搜索父任务或标签时，搜索面板也会移到键盘上方。收起键盘后，面板回到屏幕底部。点标题旁的**更多属性**或**收起**，切换简单模式和完整模式。两种模式的**取消**和**保存**都在右上角，滚动内容时仍可操作。日期、标签和重复设置面板的**取消**和**确定**也在右上角。

点按优先级、状态或重复选项，菜单会在点按位置的上方或下方展开。空间不足时，可在菜单内滚动。

展开编辑面板，点来源笔记旁的状态。每个状态都有图标和名称，当前选项右侧有勾选标记。点**保存**后写回笔记。可撤销操作完成后，八秒内可点紧凑提示条中的**撤销**。下一次可撤销操作会替换上一次的入口。

日程、侧栏、重复截止日期和同步日期筛选共用插件日历。在手机上，这几处点选日期即生效。任务排期仍可先设置日期范围和时间，再确认。

侧栏标题栏左侧紧凑显示月份和左右箭头，右侧显示全屏和更多按钮。点箭头前后切换一天，点月份选择具体日期。

任务库按复选框状态筛选**已完成**。要查看完成时间，把**完成日期**放在**排序**的第一条。标题下方的圆形勾选图标标明完成日期。未记录日期的任务显示**无完成日期**，升序和降序都排在最后。树形视图保留父子关系，切换到平铺视图可按时间统一排列。

打开**排序**，最多可添加三条规则，越靠上优先级越高。拖动手柄即可调整顺序。使用键盘时，将焦点移到手柄，按空格或回车拾起规则，用 ↑ 或 ↓ 移动，再按空格或回车保存顺序。按 Esc 取消移动。

| 日程 | 月历 | 任务库 | 筛选 | 搜索 |
| :---: | :---: | :---: | :---: | :---: |
| [![手机日程：折叠周条与逾期任务。](docs/images/mobile/thumbs/agenda.png)](docs/images/mobile/agenda.png) | [![手机月历：日期圆点和所选日期的任务列表。](docs/images/mobile/thumbs/month.png)](docs/images/mobile/month.png) | [![手机任务库：任务行与筛选入口。](docs/images/mobile/thumbs/library.png)](docs/images/mobile/library.png) | [![手机筛选弹窗：状态、优先级与标签筛选。](docs/images/mobile/thumbs/filter.png)](docs/images/mobile/filter.png) | [![手机搜索结果：高亮匹配文字。](docs/images/mobile/thumbs/search.png)](docs/images/mobile/search.png) |
| **配套侧栏** | **任务面板** | **完整编辑器** | **日期选择器** | |
| [![手机配套侧栏：独立日期与逾期列表。](docs/images/mobile/thumbs/sidebar.png)](docs/images/mobile/sidebar.png) | [![手机紧凑任务面板：标题、日期、标签与优先级。](docs/images/mobile/thumbs/task-sheet.png)](docs/images/mobile/task-sheet.png) | [![手机完整编辑器：日期、优先级、标签、周期与父任务。](docs/images/mobile/thumbs/task-editor.png)](docs/images/mobile/task-editor.png) | [![手机日期时间选择器：快捷选项与滚轮。](docs/images/mobile/thumbs/date-picker.png)](docs/images/mobile/date-picker.png) | |

## 示例库

[Flow Lab](example-vault/00%20Start%20Here.md) 是一个全英文 GPGPU 示例课程，也是可直接打开的工作库：**46 篇笔记、88 条带标记任务、4 幅矢量图和 10 张 Mermaid 图**。从 [00 Start Here](example-vault/00%20Start%20Here.md) 和 [Plugin Tour](example-vault/Plugin%20Tour.md) 开始。课程排期与答案是合成示例，研究引用保留出处。

![示例库首页与每日时间线分屏。](docs/images/desktop/note.png)

## 安装

需要 **Obsidian 1.13.0 或更高版本**。在 **设置 → 第三方插件 → 浏览** 中搜索 **Gantt Calendar**，安装并启用。Tasks 与 Dataview 均为可选。

<details>
<summary>手动安装、BRAT 与更新</summary>

- 从同一个 [Release](https://github.com/sustcsugar/obsidian-gantt-calendar/releases) 下载 `main.js`、`manifest.json` 和 `styles.css`，放入库内的 `.obsidian/plugins/gantt-calendar/`。
- 使用 [BRAT](https://github.com/TfTHacker/obsidian42-brat) 时添加仓库 `sustcsugar/obsidian-gantt-calendar`。
- 更新前备份笔记与设置。手动更新只替换以上三个文件，保留 `data.json`。

</details>

## 快速开始

把下面两行粘贴到任意笔记，把日期换成今天，再从命令面板运行 **Gantt Calendar: Day**：

```markdown
- [ ] 🎯 Run the all-ones input #validation 🔺 🛫 2026-12-19 09:00 📅 2026-12-19 10:30
- [ ] 🎯 Spot-check the last column #validation #kernel ⏫ 🛫 2026-12-19 09:30 📅 2026-12-19 10:15
```

把第二个时间块拖到 11:00，再查看原笔记：时长、标签和优先级保持不变，只有日期被改写。新安装默认读取 Tasks 语法，需要开头的 `🎯 ` 前缀；可在 **设置 → Gantt Calendar → 任务** 修改或清空，也可以启用 Dataview。需要引导时请打开 [Plugin Tour](example-vault/Plugin%20Tour.md)。

## 任务语法

日期格式为 `YYYY-MM-DD` 或 `YYYY-MM-DD HH:mm`。Tasks emoji（`🛫`、`⏳`、`📅`、`➕`、`✅`、`❌`）与 Dataview 行内字段（`start::`、`scheduled::`、`due::`、`created::`、`completion::`、`cancelled::`）可以单独或混合使用。复选框表示状态：`[ ]` 待办、`[/]` 进行中、`[x]` 已完成、`[-]` 已取消。优先级使用 `🔺 ⏫ 🔼 🔽 ⏬`，标签使用普通 `#tag`。

跨笔记层级使用隐藏字段 `%%[tid:: id]%%` 与 `%%[parent:: id]%%`。周期任务使用 `🔁 every day` 或 `[repeat:: every week]`，可追加 `when done` 或 `until YYYY-MM-DD`。更多可运行示例见 [Task Workbench](example-vault/Projects/Task%20Workbench.md)。

## 飞书同步

飞书同步为可选项，OAuth 授权仅在桌面端完成。支持导入、导出与双向同步，并提供推送筛选、字段级冲突处理和可重试的待确认写入。**请先备份笔记库，并使用隔离账号测试**——测试同步会写入真实任务，跨设备可靠性仍在持续开发中。

## 开发

使用 Node.js 24+、npm 与 Chrome。运行 `npm ci`、`npm run build` 和 `npm run verify`；迭代时使用 `npm run dev`。专项检查包括 `npm run test:visual`、`npm run bench:gantt`、`npm run bench:browser`、`npm run check:docs` 与 `npm run check:tasks`；可用 `npm run vault -- create` 创建隔离验收库。详见[开发导航](docs/agents/development.md)与[验收清单](docs/agents/validation.md)。提交信息请使用英文。

## 开发路线图

- [x] 跨笔记显式父子任务
- [ ] 根据 Markdown 缩进推断子任务
- [ ] 依赖驱动自动排期

后续方向还包括嵌套标签、多行任务、Outlook 与飞书日历订阅、Microsoft To Do 以及 CalDAV。详见[当前任务](TODO.md)与[文档导航](docs/README.md)。

[文档](docs/README.md) · [示例库](example-vault/00%20Start%20Here.md) · [报告问题](https://github.com/sustcsugar/obsidian-gantt-calendar/issues) · [MIT 许可](LICENSE)

反馈问题时请附上 Obsidian 与插件版本、平台、最小合成任务以及预期和实际行为。请移除个人笔记、令牌与同步凭证。
