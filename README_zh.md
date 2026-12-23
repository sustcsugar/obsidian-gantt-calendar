# Obsidian Gantt Calendar

[English](README.md) · **简体中文**　|　[安装](#安装) · [首页](#首页) · [代码块](#代码块速查) · [项目](#创建项目与保存任务) · [界面截图](#界面截图) · [示例库](#示例库) · [任务语法](#任务语法) · [飞书同步](#飞书同步)

[![Obsidian 1.13+](https://img.shields.io/badge/Obsidian-1.13%2B-7C3AED?logo=obsidian&logoColor=white&style=flat-square)](https://obsidian.md)
[![最新版本](https://img.shields.io/badge/dynamic/json?label=version&query=%24.version&url=https%3A%2F%2Fraw.githubusercontent.com%2Fsustcsugar%2Fobsidian-gantt-calendar%2Fmaster%2Fmanifest.json&color=blue&style=flat-square)](https://github.com/sustcsugar/obsidian-gantt-calendar/releases)
[![Verify](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/verify.yml/badge.svg?branch=master)](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/verify.yml)
[![MIT 许可](https://img.shields.io/badge/license-MIT-2EA44F?style=flat-square)](LICENSE)

**写进笔记，放进日程，看见全局。**

任务留在原笔记。把散落在各处的任务汇入日历、甘特图和手机视图；拖动、编辑或勾选后，改动会直接写回原来的 Markdown 行。

![全屏甘特图：跨笔记分层任务、进度汇总和日期条。](docs/images/desktop/gantt.png)

**七个桌面视图** · **八种笔记嵌入视图** · 任务列表、每日时间线与随想侧栏 · 手机日程与任务库 · Tasks + Dataview · 跨笔记层级 · 周期任务 · 可选飞书同步

## 核心能力

| 能力 | 能做什么 |
| --- | --- |
| **七种视图** | 随想记录本地灵感。首页汇总任务成果和全年排期。日、周、月、任务视图与甘特图共用同一任务索引，编辑时写回原 Markdown。 |
| **直接操作** | 就地拖动、缩放、勾选或编辑任务；快速创建与编辑面板还提供批量粘贴、周期预览、外部修改保护和真实快照撤销。 |
| **两种任务语法** | Tasks emoji 与 Dataview 行内字段可以单独或混合使用，支持优先级、标签、自定义状态和周期任务。 |
| **跨笔记层级** | 父子任务可以位于不同笔记；甘特图汇总父任务日期与进度，但不改写原计划日期。 |
| **桌面与手机** | 桌面端可停靠任务列表、每日时间线与随想侧栏；手机端有日程、带状态/优先级/标签筛选的可搜索任务库和完整编辑器。独立甘特视图在桌面工具栏中打开。 |
| **项目笔记** | 用 Markdown 笔记管理项目，在首页查看进度与风险，在日记中绑定任务，或用[代码块](#代码块速查)嵌入项目面板。 |
| **菜单与撤销** | 桌面和手机共用状态、优先级和日期图标。桌面菜单可用方向键、Home 和 End 导航，按 Esc 收起最上层。任务消息、撤销和同步进度分开显示。最近一次可撤销操作的按钮保留 8 秒。 |
| **状态配色** | 桌面端在 **设置 → Gantt Calendar → 任务 → 任务状态** 中点击预设色块，或点圆形色样自选颜色。亮色与暗色主题的背景色、文字色可分别设置。 |
| **按工作方式设置** | 日记、时区与时间格式、农历节气节日、首页年度热力图、甘特日期字段、任务卡片内容与自定义状态。 |

## 工作区与随想

在**通用**设置里逐个开关主视图，至少保留一个。关闭默认视图会切换到首个可用视图。**首页**设置管理番茄时钟、项目看板、年度画像和热力图样式。桌面首页和任务视图从工具栏右侧筛选项目，树形任务的展开层级也在右侧。编辑任务时可直接点选项目名。

**日视图**顶部显示完成进度、已安排时间和冲突。点击小时或下一项定位时间线，选择 30 或 60 分钟，在 08:00–20:00 的空档预填新任务。

打开**随想**主视图、侧栏或运行**速记随想**。默认写入日记的 `## memos`，保存前检查日期和路径。随想设置可选择周记、月记、年记、独立笔记、单文件或白板，也可打开悬浮按钮和首页、日视图入口。使用标签、日期或关键词筛选，查看活动热力图和间隔复习队列。草稿、置顶、归档和复习进度保存在本机。导入 Thino 设置前可预览兼容字段，未映射字段保留在原插件。两款插件同时使用时请避免同时编辑同一记录。

可用 `from:2026-01-01 type:task` 或 `prop:topic=books` 等条件搜索。可为随想任务单独指定写入标题。多选后可复制、合并为图片或导出到新笔记。普通 Markdown 随想支持批量替换完整标签。按文件保存，冲突时停止，保留已完成的修改。

可从编辑器选区创建随想，或用 `obsidian://gantt-memo?text=Hello` 预填。支持 CLI 的桌面版可运行 `obsidian gantt-calendar:memo text="Hello" id=demo-1`。本机 HTTP 接口默认关闭，按需从随想设置启动。向页面显示的回环地址发送 JSON `{"text":"Hello","id":"demo-2"}`，使用 POST、`Content-Type: application/json` 与 `Authorization: Bearer <临时令牌>`。请求上限 32 KiB，本次插件会话内保留最近 256 个请求 ID 用于去重。

## 首页

在桌面视图栏点**首页**，手机端从日历或任务页点**更多 → 首页**。也可以运行**打开首页**命令，或在常规设置里将首页设为默认视图。

- **任务复盘**按周或月显示完成、新建、按期完成率和专注分钟数。月复盘在一行内展示整月的每日柱形，窄屏会减少日期刻度。进行中的周或月与上期同期对比。按期率只统计有截止日期且能判断是否按期的完成项。截止时间精确到分钟时，同日完成但缺少完成时刻的任务不参与计算。
- **完成记录**支持本期、全部、日期未知三种范围。点击复盘柱形、年度月份、最高完成日或常用标签可查看对应明细。按标题、标签或路径搜索，点任务定位到源笔记。
- **年度任务画像**按年展示完成量、活跃天数、最长连续天数、月度分布、每日热力图和常用标签。以上任务数据来自当前任务索引。修改、取消勾选或删除任务会改变统计。没有完成日期的已勾选任务仅出现在全部和日期未知记录中。取消项和周期预览不计入完成量。
- **年度热力图**默认按完成日着色。切到**按排期**后，每个任务优先取截止日，其次为计划日、开始日。排期包括已完成和未完成任务及设置上限内的周期预览，排除取消项。两种模式都按各自的日期口径展示标签脉络。点月份展开日历，点日期可查看完成记录或进入当日日视图。点年份回到今年。原年视图快捷键与默认视图设置会打开**首页 · 年度排期**。笔记内嵌的复盘只显示当前范围的完成统计。
- **番茄时钟**默认每轮专注 25 分钟，完成后切到 5 分钟短休，当天每四轮切到 15 分钟长休。各段手动开始，可暂停、继续或重置。可填写主题或搜索未完成任务带入标题。切换视图后计时继续，重开时按时间戳恢复。只有完整专注轮次计入结束日。主题、计时状态和记录保存在本机当前库的本地存储中，不修改笔记，也不跨设备同步。系统挂起期间可能延迟提醒。每种时段可在空闲时单独设为 1–180 分钟。
- **番茄时钟 → 统计**按周或月显示分钟、轮数和活跃天数。点击日期柱查看主题、结束时间、项目和时长。选择全部历史可跨期查看。年度画像可按标签和月份查看已完成任务。

## 项目笔记和嵌入视图

在 Markdown 笔记中运行 **将当前笔记设为项目**，确认后插件会添加唯一的 `gc-project-id` 属性。也可以手动填写文本属性，例如 `gc-project-id: gc-170`。保留这个 ID 就能在重命名笔记后继续使用同一条项目命令。复制项目时请给副本更换 ID。

### 代码块速查

编辑 Markdown 笔记时，运行 **插入日历代码块**。插件会在普通笔记中插入 `view: calendar`，在项目笔记中插入 `view: project`。也可以直接粘贴下方示例，在阅读视图或实时预览中查看。所有示例都用 `gantt-calendar`，块内按 YAML 写配置，无需加 `---`。

**项目主页** · 在项目笔记中粘贴下面的代码块，即可汇总本项目的任务，包括存放在日记中、显式绑定到此项目的任务。

```gantt-calendar
view: project
```

**跨笔记清单** · 把 `gc-170` 换成目标笔记顶部的 `gc-project-id`，在任意笔记中按截止日期查看该项目的未完成任务。

```gantt-calendar
view: list
project: gc-170
status: open
sort: due
```

**完成记录** · 在普通笔记中列出全库已完成任务，按完成日期从早到晚排列。在项目笔记中使用相同的代码块，范围自动缩小到该项目。

```gantt-calendar
view: list
status: done
sort: completion
```

| `view` | 显示内容和操作 |
| --- | --- |
| `project`（默认） | 显示进度和逾期数。初始打开列表，可切换到月历、甘特图或复盘。需要能解析到唯一项目。 |
| `overview` | 只看完成数、总数、进度条和逾期数。排除取消项，开启层级时只计叶子任务。 |
| `list` | 逐条查看、勾选和编辑任务，适合搭配 `status` 和 `sort`。 |
| `calendar` | 按月显示每日任务数，点日期查看当天列表。新建时预填所选日期为截止日。 |
| `gantt` | 以甘特图查看当前范围的任务，使用独立的视图状态。 |
| `review` | 周/月复盘、完成记录、年度完成热力图和标签统计。 |
| `home` | 在复盘基础上加入番茄时钟和专注历史。项目面板、项目统计和年度排期切换请到完整首页查看。 |
| `pomodoro` | 只显示番茄时钟和专注历史。同一设备、同一库共用计时器，指定项目后按项目筛选历史。 |

**范围与排序**

- 只接受 `view`、`project`、`status`、`sort` 四个字段。空块或省略 `view` 时默认为 `project`。日、周、年没有独立的代码块类型。
- `project` 填唯一的项目 ID。省略时优先继承所在笔记的项目。普通笔记中，`view: project` 必须提供 ID，其余七种视图默认使用全库已索引任务。指定的 ID 不存在或重复时会提示检查项目。纯数字 ID 要加引号。
- `status` 筛选任务状态。`all`（默认）保留全部，`open` 排除已完成和已取消，`done` 只保留已完成且未取消的任务，`cancelled` 只保留已取消任务。筛选先于统计，查看项目整体进度或复盘时建议省略此项。
- `sort` 可按 `due` 截止日期、`scheduled` 计划日期、`start` 开始日期、`completion` 完成日期或 `description` 任务描述升序排列。未指定时保留输入顺序。日期缺失的排在最后。已勾选但没有完成日期的任务仍可出现在 `done` 列表中，按完成日期排序时不会借用截止日期。图表仍按各自的时间轴展示。
- 代码块排除周期预览。删除代码块会保留原任务，在块内编辑任务会写回源笔记。

### 项目归属与状态

- 项目内的任务默认继承所属笔记。可在其他笔记的任务行加入 `%%[gc-project:: gc-170]%%` 关联项目，或使用 `%%[gc-project:: none]%%` 解除继承。`none` 仅可用于任务行，不能填入代码块的 `project`。任务仍需符合全局筛选条件。
- `gc-project-status` 默认为 `active`。兼容旧字段 `gc-status`，两者同时存在时优先使用新字段。保存项目设置时会将旧字段迁移为新字段。`paused` 需确认后添加，已结项或归档的项目可查看。重复 ID 不提供直达命令。项目变更后若保存被阻止，请在表单顶部重新选择目标。

### 创建项目与保存任务

在首页、任务列表或命令面板点 **新建项目**。默认在 `Projects` 下创建带项目面板的 Markdown 笔记。在项目设置中可修改文件夹、模板笔记的库内路径和二级任务标题（只填标题文字）。自定义模板支持 `{{title}}` 和 `{{date}}`。需要面板时在模板中加入 `view: project` 的代码块，模板中不要写固定项目 ID。遇到同名笔记可改名，或确认将已有普通笔记设为项目。

| 操作 | 任务原文写到哪里 |
| --- | --- |
| 全局新建、侧栏加号，未选项目 | 今日日记，沿用日记标题设置 |
| 选择 A，位置为自动 | A 的任务小节 |
| 选 A，固定到日记或另一份笔记 | 指定文件，任务行记录 A 的 ID。普通笔记追加在文末 |
| 只固定到项目 B | 默认继承 B。选“无项目”可解除继承 |
| 编辑已有任务，改绑或解绑 | 在原笔记修改任务行。选择“跟随所在笔记”移除覆盖字段 |
| 移动到项目笔记… | 已绑定时直接移入所属项目。未绑定时选择并确认目标，同步绑定和移动 |

选择器中搜不到项目时可点 **新建项目**，创建后会保留任务草稿和固定位置。取消任务会保留已创建的项目。移动前请先保存其他修改。移动会核对两端文件，遇到缩进子项、附注或可能失效的相对链接会停止。两份文件保持未变时可以撤销移动。若提示核对两端，请先检查原文再重试。

在 **项目管理** 中编辑目标（`gc-goal`）、暂停、结项、归档或恢复。解除项目身份只移除 ID，显式引用会显示为缺失。若复制项目导致 ID 冲突，请选中副本并确认分配新 ID，原有显式引用保留旧 ID。任务列表可按项目筛选和分组，首页的复盘、完成记录及年度画像按任务当前归属统计。专注记录保留开始时的项目，历史无项目记录不会自动补绑。

### 项目计划和统计

在新建或编辑项目时选择日期，或在项目笔记顶部填写可选的 YAML 日期属性。

```yaml
---
gc-project-id: gc-170
gc-project-status: active
gc-project-start: 2026-12-01
gc-project-due: 2026-12-31
---
```

- **首页 → 项目** 汇总全部项目任务，不受复盘周期限制。卡片显示名称和进度，可新建任务、编辑属性或打开笔记。任务截止日晚于项目时保存前会提示。日期不会自动改写任务。进度排除取消项和虚拟任务，开启层级时只统计叶子任务。非空项目全部完成后可以确认结项。
- **项目统计** 随复盘周或月切换，按完成日期统计完成数，按专注结束日汇总分钟数，显示与上期同期的差值。完成数包含有完成日期的父任务，因此可能与进度不同。
- **按标签绑定** 在编辑项目时先预览，确认后只绑定具有该标签且未归属、未显式排除的真实任务，保留标签和位置。遇到冲突会停止，已保存的行保留。
- **写入保护** 保存时重新检查日记日期、项目和文件。日记模板声明其他项目时需要确认，取消后已创建的日记保留。跨文件移动期间本机只保存路径、内容摘要和插入位置与长度。发生中断时暂停飞书同步，在项目管理中检查两端。只有两端内容匹配且原文仍在时才能确认撤销多出的插入。发生其他变化请手动核对两份笔记再解除暂停。

### 命令与快捷键

| 创建命令 | 默认写入位置 | 建议快捷键 |
| --- | --- | --- |
| 创建任务 | 今日日记 | Ctrl / ⌘ + Shift + J |
| 创建任务到当前笔记 | 当前 Markdown 笔记，位置固定 | 按需绑定 |
| 创建任务到当前项目 | 当前活动项目笔记 | Ctrl / ⌘ + Shift + K |
| 创建任务到项目… | 搜索并选择项目 | Ctrl / ⌘ + Shift + L |
| 创建任务到项目 · 项目名 | 指定项目，即使打开了其他笔记 | 按项目单独绑定 |

在 **设置 → 快捷键** 搜索 **Gantt Calendar** 自行绑定。插件保留已有快捷键设置。通用创建和侧栏加号默认写入当天日记。项目面板预选对应项目，保存时追加到 `## 任务` 或 `## Tasks`，没有标题时自动补建，标题重复时停止写入。创建表单顶部可以切换项目和今日日记。

命令面板还能新建、打开及管理项目，编辑、归档、恢复当前项目或解除项目身份。光标位于已索引的真实任务行时，可编辑、绑定、解绑、移动、打开所属项目或为该任务开始番茄时钟。另有打开任务复盘、打开完成记录、开始、暂停或继续、结束番茄时钟等命令，按当前上下文显示。

## 界面截图

桌面截图使用 Obsidian 1.15.1 en-US 与独立英文示例库，窗口为 `1680 × 1050`（`week.png` 为 `1680 × 1600`，均按 1.5× 截取）。手机截图来自 Obsidian 桌面端的移动模拟，视口为 `390 × 844`，并非实体设备；实体触屏验收仍待完成。点击缩略图可查看原尺寸。

### 桌面端

| 日视图 | 周视图 | 月视图 |
| :---: | :---: | :---: |
| [![日视图：小时时间线旁打开当日日记。](docs/images/desktop/day.png)](docs/images/desktop/day.png) | [![周视图：全天任务与七列小时网格。](docs/images/desktop/week.png)](docs/images/desktop/week.png) | [![月视图：跨日任务条与溢出标记。](docs/images/desktop/month.png)](docs/images/desktop/month.png) |
| **首页年度热力图** | **任务视图** | **日期范围** |
| [![首页按月展示全年完成日期与数量。](docs/images/desktop/year.png)](docs/images/desktop/year.png) | [![任务视图：列出状态、优先级、日期和标签。](docs/images/desktop/tasks.png)](docs/images/desktop/tasks.png) | [![任务日期范围菜单：全部、日、周、月与六个日期字段。](docs/images/desktop/task-date-filter.png)](docs/images/desktop/task-date-filter.png) |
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

使用 Node.js 24+、npm 与 Chrome。运行 `npm ci`、`npm run build` 和 `npm run verify`；迭代时使用 `npm run dev`。专项检查包括 `npm run test:visual`、`npm run bench:gantt`、`npm run bench:browser`、`npm run check:docs` 与 `npm run check:tasks`；可用 `npm run vault -- create` 创建隔离验收库。详见[开发导航](docs/agents/development.md)、[界面组件清单](docs/agents/ui-components.md)与[验收清单](docs/agents/validation.md)。提交信息请使用英文。

## 开发路线图

- [x] 跨笔记显式父子任务
- [ ] 根据 Markdown 缩进推断子任务
- [ ] 依赖驱动自动排期

后续方向还包括嵌套标签、多行任务、Outlook 与飞书日历订阅、Microsoft To Do 以及 CalDAV。详见[当前任务](TODO.md)与[文档导航](docs/README.md)。

[文档](docs/README.md) · [示例库](example-vault/00%20Start%20Here.md) · [报告问题](https://github.com/sustcsugar/obsidian-gantt-calendar/issues) · [MIT 许可](LICENSE)

反馈问题时请附上 Obsidian 与插件版本、平台、最小合成任务以及预期和实际行为。请移除个人笔记、令牌与同步凭证。
