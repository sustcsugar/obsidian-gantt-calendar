---
type: research
status: draft
created: 2026-12-23
reviewed: 2026-12-23
tasks: [TSK-213]
supersededBy: null
gaps:
  - item: 在隔离库中实测 3.0.10 的设置页、保存目标优先级以及桌面和手机交互
    task: TSK-213
  - item: 确认本地功能、进阶功能及外部服务的交付范围并形成实施规格
    task: TSK-213
---

# Thino 3.0.10 随想速记与配置继承调研

后续实施草案见[随想速记集成实施规格](2026-12-23-memo-integration-spec.md)，其中逐项补齐 v1 源码依据、132 个设置字段的迁移归类、历史兼容、跨端设计及社区插件改名研究。

## 结论与依据

主库实际启用的插件 ID 为 `obsidian-memos`，名称 Thino，版本 3.0.10，作者 Boninall，支持移动端。安装目录包含发布构建、样式、清单及设置 JSON。清单明确标注闭源。插件的历史源自 [usememos/memos](https://github.com/usememos/memos) 早期版本，Obsidian Memos 到 2.0.0 改名并转为商业闭源；[v1 源码](https://github.com/Quorafind/Obsidian-Thino/tree/v1) 和 [MIT 许可证](https://github.com/Quorafind/Obsidian-Thino/blob/v1/LICENSE) 仍可公开访问。[当前仓库](https://github.com/Quorafind/Obsidian-Thino) 以发布、文档和反馈为主。后续可以基于公开的 v1 代码保留所需版权和许可声明，并按可观察、可验证的行为独立实现其余功能，界面遵循 Gantt Calendar 的组件体系。

研究目标以本机 3.0.10 为准。官方较新的 4.x 桌面工作台、3.0.14 新增的 YAML 查询代码块和 3.0.15 的全局读取 API 均超出这一基线。3.0.1 引入 Journal、复习及 AI 等新能力，3.0.6 增加 Focus 外观。[版本记录](https://github.com/Quorafind/Obsidian-Thino/blob/main/CHANGELOG.md)

## 功能与界面盘点

| 区域 | 行为和组件 |
| --- | --- |
| 速记入口 | Ribbon、命令、快捷键、日记入口；进阶全局唤起、浏览器剪藏和 URI |
| 编辑器 | Markdown 所见即所得、标签补全、图片插入、任务/普通列表切换、日期选择、保存位置选择、快捷保存、剪贴板粘贴提示；进阶放大和选区工具栏 |
| 信息流 | 按创建时刻浏览卡片；时间、正文、图片、链接、置顶、源笔记及菜单；双击编辑，修饰键定位原文 |
| 检索与组织 | 全文、标签、日期范围和内容分类；保存查询、日历及热力图联动、标签管理和批量操作 |
| 管理与回顾 | 编辑、归档、删除、恢复、双链引用、发送到文件、每日回顾、随机回顾、FSRS 复习、记录目标与统计 |
| 外观与布局 | Modern、Classic、Focus 外观；列表、瀑布流/图库、对话、朋友圈、日历和表格等布局；手机上编辑器位置、侧栏和适配行为 |
| 分享 | 单条或多条记录输出图片、复制包含日期时间的文本、自定义署名和背景 |
| 数据来源 | 旧日记模式、Journal 日/周/月/年、单文件、独立 Markdown 文件及 Canvas；不同来源可同时索引 |
| 扩展 | 本地 HTTP API、Web 同步、外部剪藏/微信、Super AI 语义检索和对话、内容遮蔽；是否纳入 Gantt Calendar 待确认 |

上表采纳公开的 [基础界面说明（含 Modern 和 Classic 截图）](https://thino.pkmer.net/en/thino/01_thino-basic/01_thino-basic-tutorial/)、[编辑器](https://thino.pkmer.net/en/thino/01_thino-basic/thino-editor/)、[卡片](https://thino.pkmer.net/en/thino/01_thino-basic/thino-card/)、[布局](https://thino.pkmer.net/en/thino/01_thino-basic/thino-multi-layout/)、[多来源](https://thino.pkmer.net/en/thino/02_thino-advanced/thino-multi-souce/) 及 [3.0.x 更新记录](https://github.com/Quorafind/Obsidian-Thino/blob/main/CHANGELOG.md)。界面文字和功能说明来自文档，部分高级行为受版本和授权影响。读取运行中的桌面窗口超时，官方截图链接也无法直接取图，实际布局、选项名称、可用性和手机交互仍需实测。

## 本机设置盘点及映射建议

以下按功能归纳本地 `.obsidian/plugins/obsidian-memos/data.json` 中的非敏感字段。个人目录与模板路径由宿主日记设置解析，账户、密码、授权信息和密钥不纳入项目文档。名称为建议的 Gantt Calendar 设置内容，字段为已观测的 Thino 键，供后续规格讨论。

| 建议设置组 | 本机字段与值 | 兼容要求 |
| --- | --- | --- |
| 基本 | `Language=en`，`MobileAndDesktop=All`，`StartDate=Sunday`，`MemoDailyTarget=5` | 全局语言可跟随现有 i18n，独立保留速记周起始和目标 |
| 来源 | `MemoSaveLocation=DAILY`，`UseDailyOrPeriodic=Daily`，`EnabledLocationList` 只含 `DAILY`；`saveThinoType=FILE` | 将读取来源、默认保存目标分开；旧字段冲突时展示选择预览 |
| Journal | `JournalSettings.granularity=day`，`useIndependentSettings=false`，`headingDateFormat=YYYY-MM-DD`，独立日/周/月/年路径与模板为空 | 兼容独立与宿主周期设置；转换 Moment 与现有日期格式 |
| 读写范围 | `ProcessEntriesBelow=''`，`InsertAfter='## memos'`，`ProcessContentTarget=custom`，`InsertType=custom`，`DifferentInsertTarget=false`，`FetchMemosFromNote=false`，`FetchMemosMark='#memo'` | 读取范围为空与指定写入标题分别迁移，可选择其他任务写入标题，支持按标记读取普通笔记 |
| 数据格式 | `DefaultPrefix=List`，`DefaultTimePrefix=HH:mm`，`DefaultMemoComposition='{TIME} {CONTENT}'`，`InsertDateFormat=Tasks`，`UseMemoFixedStrings=false` | 普通列表、复选框、嵌套及多行 Markdown、日期字段格式、可选固定前后缀 |
| 编辑器 | `EditorType=obsidian`，`DefaultEditorLocation=Top`，`FocusOnEditor=true`，`ShowClipboardOnFocus=true`，`UseButtonToShowEditor=false`，`SaveMemoButtonLabel=NOTE`，`AutoSaveWhenOnMobile=false` | 上/下位置、自动聚焦、剪贴板、保存文字及图标、手机显式保存 |
| 启动 | `OpenDailyMemosWithMemos=true`，`OpenMemosAutomatically=false`，`NavbarButton=false` | 独立控制命令、启动和导航入口；宿主快捷键用户可配置 |
| 视图 | `DefaultThemeForThino=modern`，`MemoListView=list`，`ShowLeftSideBar=false`，`ShowScrollbar=false`，`showDayMark=false`，`dayMarkRange=day` | 速记列表外观、侧栏、日期分组和相关选项 |
| 卡片 | `ShowTaskLabel=true`，`HideDoneTasks=false`，`AppendDateWhenTaskDone=false`，`ShowSourcePath=false`，`doubleClickBehavior=edit-thino`，`ThinoCollapsedHeight=100`，`ThinoMaxHeight=0`，`OptimizeForCallout=true`，`ShowScrollToTopButton=true` | 任务标识与显示、来源、双击行为、卡片折叠、长内容和定位 |
| 筛选与标签 | `UseVaultTags=false`，`FilterByMetadata=false`，`addTagAutomatically=false`，`addTagPosition=End`，`addTagWithNewline=false` | 速记或全库标签、属性筛选、自动标签选项 |
| 分享 | `ShowTime=true`，`ShowDate=true`，`AddBlankLineWhenDate=false`，`SetCustomBackgroundImage=false`，`SetCustomMemoFooter=false`，`MinHeightForShare=200px` | 复制所含日期、时间与空行；分享背景、署名和图像尺寸；保留可用占位符语义 |
| 管理 | `DeleteThinoDirectly=false`，`DeleteFileName=delete`，`QueryFileName=query`，`CommentOnMemos=false`，`UseBlockLinkWhenDragging=false`，`DraggingBehavior=block-link` | 回收站、保存查询、评论、引用拖拽；以合成库验证文件实际格式 |
| 回顾 | `HeatmapColorScheme=default`，`fsrsRequestRetention=0.9`，`fsrsMaximumInterval=36500`，`fsrsEnableFuzz=true`，`fsrsEnableShortTerm=true`，`fsrsDailyLimit=100` | 热力图、目标与复习策略，独立于任务完成统计 |
| 进阶 | `EnabledHttpApi=false`，`startSync=false`，`superEnabled=false`，`wechat.enabled=false` | 如后续纳入则明确启用和连接配置，导入时保持关闭并提示用户重新授权 |

旧版文档将设置分为基本、核心、主题、分享和高级；3.0.1 的更新记录明确设置已改为侧栏导航弹窗，并拆出复习和 Super 设置。上述映射以 3.0.10 的持久化字段为准，设置界面建议融入 Gantt Calendar 的原生 `SettingPage` / builder 子页，提供「从 Thino 导入设置」入口、字段级预览与冲突提示。[设置说明](https://thino.pkmer.net/en/thino/02_thino-advanced/thino-settings/) · [3.0.1 更新](https://github.com/Quorafind/Obsidian-Thino/blob/main/CHANGELOG.md)

## 历史记录与主库兼容性

真实日记只读结构抽样统计（未保留笔记正文、个人路径或文件名）。在 1,047 份日期格式命名的 Markdown 日记中，688 份存在精确的 `## memos` 二级标题，其中无重复标题；87 份在该区间含共 126 条符合时间前缀列表形式的顶层记录。这是结构匹配结果，完整 Thino 数量仍待运行时解析器校验。日记模板也已包含独立的速记和任务标题。核心 Daily Notes 当前关闭，Periodic Notes 的日记与周记启用，两个日记配置的位置与模板相同，Gantt Calendar 已开启跟随宿主日记设置。

典型的合成兼容样本如下。

```markdown
## memos
- 09:30 今天状态很好，记录一个想法 #心情
- 12:15 午间读书笔记 [[示例链接]]
  - 进一步整理的想法
- [ ] 18:40 复习今日重点

## Tasks
- [ ] 普通日历任务
```

`ProcessEntriesBelow` 为空可能表示从整篇日记提取；3.0.13 还修复过保存类型持久化问题。当前设置快照中 `DAILY` 与 `FILE` 并存，实际保存位置仍待运行时核实。应结合现有记录、运行时设置与用户确认确定迁移结果。3.0.1 起 Journal 为新增模式，旧 DAILY 被标记为弃用，旧文件仍有兼容价值。

## 与 Gantt Calendar 的结合

- 复用 [日记设置与索引桥接](../../src/utils/dailyNoteSettingsBridge.ts) 解析日记路径、命名和模板，复用 [创建与写入基础设施](../../src/utils/dailyNoteHelper.ts) 中适用的保护和日期定位。速记标记和普通任务可以同一日记并存，普通列表进入独立速记索引，带复选框且符合任务规则的记录共享现有任务写回流程。
- 新建速记视图与 Home 轻量入口，日视图可以展示选中日期的速记，周/月及年度统计与相同日期筛选联动。手机共用现有导航、弹层、通知与日期控件。
- 兼容历史时间列表、任务列表、缩进子项、代码块、图片和链接。保留源路径与行范围，变更时重建或局部更新索引；同名日记、标题重复和并发编辑使用既有的原文校验与冲突处理。
- 设置迁移使用允许字段清单及版本适配；默认读取旧设置并展示当前值、候选值和实际目标。重复导入可预览，用户确认后才保存。为执行中的双插件共存准备同步、删除、恢复及冲突测试。
- 先验收导入和历史记录读取，再验收新建编辑、搜索回顾、桌面/手机信息流与设置，之后按范围扩展多来源、分享、复习及外部集成。

## 遗留

- [ ] 在隔离库中实测 3.0.10 的设置页、保存目标优先级以及桌面和手机交互
- [ ] 确认本地功能、进阶功能及外部服务的交付范围并形成实施规格
