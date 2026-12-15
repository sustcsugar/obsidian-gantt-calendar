# 任务字段与 Markdown 解析器审查

2026-12-15 · [甘特引擎与排期规则](report-gantt-engine-2026-12-15.md) · [早期关系格式方案](../plans/2026-11-27-task-hierarchy.md)

**建议先优化 `parent` 字段的读写边界，继续使用 `%%[parent:: 父任务tid]%%`。** 可见排期继续使用 Tasks 或 Dataview 风格。无需迁移现有笔记，父任务上也无需再存一份子项清单或计算后的日期。本次已统一解析入口、隔离隐藏字段并修正日期别名。文末其余增强为建议。

## 1. 当前一条任务包含什么

以下两行可放在不同文件，假定已启用两种格式、未指定全局前缀。两行以父标识连接，行序和缩进不参与连接。

```markdown
- [ ] #发布 编写说明 %%[tid:: a1b2c3d4]%% 🔼 🛫 2026-12-14 📅 2026-12-16
- [ ] #审核 复核 %%[parent:: a1b2c3d4]%% [start:: 2026-12-15 08:15] [due:: 2026-12-17 09:15]
```

「复核」的截止日比「编写说明」晚一天，甘特父条延展到 17 日，父行 Markdown 仍是 16 日。移除子项的 `parent` 后不再汇总。这里的日期、复选框和标题属于任务本身，汇总范围与完成比例是显示层计算结果。

### 字段清单

| 领域 | 内存字段 | 读取或生成规则 |
|---|---|---|
| 文件定位 | `filePath`、`fileName`、`lineNumber` | 原文行号从 1 开始。缓存定位使用路径和行号，插行可能改变，不能持久引用 |
| 渲染身份 | `stableId` | 同一文件相邻两代任务之间匹配并复用，供 React 和 SVG 使用，不写入 Markdown |
| 原文与显示 | `content`、`description`、`tags` | content 为去掉列表、复选框和全局前缀后的内容，保留字段。description 清除已知格式标记、标签和注释，tags 存无井号的文本 |
| 状态 | `checkboxSymbol`、`status`、`completed`、`cancelled` | 保留复选框字符，状态由映射解释。完成使用 x 或 X，取消使用 -，未完成且含取消日期也会设置取消标志 |
| 计划和事实 | 六个日期及 `datePrecision` | 使用本地 Date，每个字段分别记录 day 或 time。明确写出的 00:00 与全天有区别 |
| 优先级 | `priority` | highest 🔺、high ⏫、medium 🔼、normal 默认无符号、low 🔽、lowest ⏬。字段式示例为 `[priority:: high]` |
| 周期 | `repeat` | `🔁 every day` 或 `[repeat:: every day]`。预览实例由运行时生成，不能作为真实父项 |
| 扩展与同步 | `metadataFields`、`feishuGuid` | 按出现顺序记录隐藏键值，`guid` 用于飞书身份。自定义字段可与关系键共存 |
| 父子关系 | `tid`、`parentTid` | 从隐藏键 `tid`、`parent` 派生。父项首次被引用时分配标识，只有作为父项的任务才需要分配。children 由索引反查 |
| 解析诊断 | `format`、`warning` | tasks、dataview 或无格式。两套标记同时命中时给出混用警告，按 Tasks 解释 |

定义见 [GCTask](../../src/types.ts)、[任务匹配](../../src/data-layer/taskIdentity.ts)、[符号映射](../../src/tasks/taskSerializerSymbols.ts) 和 [元数据操作](../../src/tasks/taskMetadata.ts)。

### 日期字段对照

下表列出本插件接受的主要写法。日期使用 `YYYY-MM-DD`，可追加空格和 `HH:mm`。读取别名后重新序列化使用规范符号。

| 语义 | 属性 | Tasks | Dataview 风格 |
|---|---|---|---|
| 创建 | createdDate | ➕ | `[created:: 2026-12-15]` |
| 开始 | startDate | 🛫 | `[start:: 2026-12-15]` |
| 计划执行 | scheduledDate | ⏳，兼容 ⌛ | `[scheduled:: 2026-12-15]` |
| 截止 | dueDate | 📅，兼容 📆、🗓、🗓️ | `[due:: 2026-12-15]` |
| 取消 | cancelledDate | ❌ | `[cancelled:: 2026-12-15]` |
| 完成 | completionDate | ✅ | `[completion:: 2026-12-15]` |

[Dataview 的任务元数据文档](https://blacksmithgu.github.io/obsidian-dataview/annotation/metadata-tasks/)区分任务的隐式字段、日期简写与其他元数据。[行内字段说明](https://blacksmithgu.github.io/obsidian-dataview/annotation/add-metadata/)给出方括号写法。表中列出本插件的兼容范围，跨插件查询时需分别验证时间、优先级和周期语义，尤其不能假设其他插件识别隐藏注释。

## 2. 从文件到任务再到写回

1. **选择候选行。** [MarkdownDataSource](../../src/data-layer/MarkdownDataSource.ts) 在首扫时利用 Obsidian 列表缓存取得行号，增量解析从变化的文件内容定位候选。候选识别与单行解释是两层工作。统一单行逻辑后，列表缓存滞后或代码块识别仍可能使两条路径选中不同候选。
2. **识别与筛选。** [step1](../../src/tasks/taskParser/step1.ts) 使用集中定义的 taskRegex 拆出缩进、列表符、复选框和正文。[step2](../../src/tasks/taskParser/step2.ts) 对去掉首尾空白的内容检查全局前缀，命中后移除。前缀是 startsWith 匹配。
3. **隔离注释。** [解析入口](../../src/tasks/taskParser/main.ts) 调用 [extractTicktick](../../src/tasks/taskParser/utils.ts)，提取 `%%[key:: value]%%` 后移除正文中的注释块。键和值去掉首尾空白，派生键大小写敏感，取第一项。目前值中无法安全嵌入未转义的右方括号。
4. **判定与解释。** [step3](../../src/tasks/taskParser/step3.ts) 只检测已启用的格式。[step4](../../src/tasks/taskParser/step4.ts) 提取状态、日期精度、优先级和周期。无格式任务仍可有复选框、标题、标签和关系元数据。混用行不要依赖两套日期自动合并。
5. **建立索引。** [taskHierarchy](../../src/tasks/hierarchy/taskHierarchy.ts) 用 tid 建立父引用和子列表。缺父、重复标识、环及不合法父项交给关系层诊断，解析器只解释本行。关系开关影响显示与操作，原文保留。
6. **更新。** [taskUpdater](../../src/tasks/taskUpdater.ts) 在写入时重新匹配目标，无法唯一确认则拒写。[taskSerializer](../../src/tasks/taskSerializer.ts) 合并状态、前缀、标签、描述、隐藏元数据、优先级、周期和六个日期。非状态操作保留原复选框字符，大写 X 规范为 x。写回可能调整空格和字段顺序，未知原文片段不保证逐字节保留。

## 3. 本次发现与修复

| 可复现输入 | 风险 | 已验证结果 |
|---|---|---|
| `- [ ] 编写说明 %%[desc:: #内部 📅 2040-12-31]%% [due:: 2026-12-15 00:00]` | 隐藏字段曾参与格式检测，导致混用警告、脏标签或错误截止日 | 识别为 Dataview，截止 2026-12-15 00:00，保留 time 精度，内部标签不外泄 |
| `- [a] 发布 %%[parent:: abcd1234]%% ⌛ 2026-12-15` | 单字段日期解析能读别名，格式检测及标题清理规则不一致 | 标题为「发布」，保留 a 和父引用，得到 scheduledDate |
| `- [ ] 发布 🔁 every day 🗓️ 2026-12-17` | 截止别名未能截断周期，或单独使用时被当作标题 | 📆、🗓、🗓️ 单独出现和跟随周期均能提取截止日，周期值保持 every day |
| 同一任务分别经过批量列表与单行解析 | 两份字段装配代码容易随改动漂移 | 批量路径统一调用 parseSingleTaskLine，对已选中的同一行比对完整结果 |

改动位于 [解析入口](../../src/tasks/taskParser/main.ts) 与 [正则表](../../src/utils/RegularExpressions.ts)。[字段契约测试](../../tests/taskFieldContract.test.ts)覆盖上述样例，[增量与重扫比较](../../tests/incrementalMatchesRescan.prop.test.ts)覆盖数据变更，完整回归见[引擎报告](report-gantt-engine-2026-12-15.md)。

## 4. 聚焦一个字段的格式决策

| parent 候选 | 优点 | 影响与取舍 |
|---|---|---|
| Markdown 缩进 | 原文层级直观 | 不适合跨文件，移动行会改变语义。可另做显式导入 |
| `[parent:: ...]` | 便于手写和查询 | 可见文本变长，需区分 Dataview 自身的任务父行语义和插件跨文件引用 |
| `🆔` 与 `⛔` | 适合描述任务依赖 | [Obsidian Tasks 的依赖关系](https://github.com/obsidian-tasks-group/obsidian-tasks/blob/main/docs/Getting%20Started/Task%20Dependencies.md)用于表示阻塞次序。某项属于项目并不意味着它必须等待项目完成 |
| `%%[parent:: a1b2c3d4]%%` | 已支持、单父、跨文件，改名和插行后保留关系 | 采用此方案，靠视图菜单与断链诊断提高可发现性。外部查询能力有限 |

**规范写法**　父任务第一次被引用时生成 8 位小写字母数字 tid，并检查已占用值。已有手写标识保留。改挂时只更新子项的 parent，解除时删除该键，保留它自己的 tid、guid 和其他元数据。更新同名键时保留首个位置并清理重复键。禁止把文件行号、飞书 guid 或临时 stableId 写入 parent。保存需复查本人、后代、目标是否存在及重复标识。跨文件操作分步写，父标识成功而子项失败时允许重试。

**下一阶段建议，尚未实施**

1. 在现有符号表上统一生成格式检测、字段提取、标题清理和周期终止规则，防止增加别名时再次漏改。每个字段增加单独出现、相邻、混用和空值用例。
2. 为重复 parent、非法日期、未闭合注释和不支持的嵌套值提供行列诊断。遇到歧义时保留原文并要求显式修复，不在读取时批量清洗。
3. 为单字段编辑记录原文范围，局部替换目标字段。用「解析 → 改挂 → 再解析 → 解除 → 再解析」验证除 parent 外状态、日期、标签、guid、其他元数据和未知片段均保持。现有序列化器尚不具备这个无损保证。
