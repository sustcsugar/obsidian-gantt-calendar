# 全量审查报告：架构 / 性能 / UI·UX / 工程治理

- 日期：2026-12-13
- 范围：`src`（177 个 `.ts` + 32 个 `.tsx`，41,217 行）、`src/styles`（21 个 CSS，6,348 行）、`main.ts`、构建产物 `main.js` / `styles.css`、i18n、测试与发布链
- 性质：只读审查。除本文件与 `TODO.md` 外未改动任何源码（`git status` 无源码变更）
- 角色视角：软件工程师 / 架构师 / 数据结构与算法；前端设计工程师 / 前端架构师

> **2026-12-13 修复进度**（本报告之后的一次 TDD 落地，详见 `TODO.md` Phase F）
> - 已修：T19 缓存键分叉、T21a `TaskCard` memo 击穿、T23 状态符号往返、i18n `common.open`。
> - 已提速未合并：T20 仅换 Collator（2000 条描述排序 88.87ms → 2.79ms），三视图的“各排两次”仍在。
> - 未动：T22 甘特 O(N²)、T24 同步（`syncDirection` / 原子写 / 墓碑）、T25–T29。
> - 新增守卫：`tests/i18nKeyIntegrity.test.ts`、`tests/taskRepositoryKeyMigration.test.ts`、`tests/checkboxSymbolRoundTrip.test.ts`、`tests/bench/taskSorter.bench.ts`（`npm run bench` 带预算与退出码）。
> - 2026-12-13 第二批（稳定身份 + 甘特渲染装置）：`taskIdentity.ts` 落地稳定身份（内存态 `stableId`，不写笔记、不动同步状态键）；`tests/harness/` 把甘特渲染器装进 jsdom。**本报告 §4.2 的“4.3 万节点 / 约 1.6 万监听器”已被实测修正为 ≈3.7 万 / ≈1.8 万（每任务 18.6 节点、9 监听器）**；单条任务改动的增量更新实测做 **3N 次全文档查询**（300 行 876ms、600 行 4043ms，jsdom 绝对值偏慢，倍率可信）。
> - 2026-12-13 第三批（T22 已修）：改为渲染时登记 `id→元素` / `id→行号` 索引后，单条改动全文档查询 **3N+8 → 恒定 8 次**；耗时 300 行 876ms → 3.1ms、600 行 4043ms → 4.9ms、2000 行 20.7ms。§4.2 里“增量 O(N²)”一条可视为关闭；甘特仍会在**上方插行**时整图重建——那是 bar 按行索引摆放的布局问题，需 T31b 的身份定位。

---

## 0. 取证方式与可信度

| 结论类型 | 依据 | 可信度 |
|---|---|---|
| **实测** | `tsc --noEmit`、`eslint .`、`jest --coverage`、esbuild `--metafile` 复算；node v26 基准脚本；WCAG 对比度计算；grep/静态扫描计数 | 可复现，数字真实 |
| **代码确证** | 逐行读源码确认的调用链与算法 | 高 |
| **推算** | 由节点数/行数推得的量级（甘特 DOM 数、拖拽 reconcile 轮数） | 需 runtime profiling 定值 |

两条限制必须先说明：

1. 本机仓库无 `node_modules`，`npx` 因 `~/.npm` 属主为 root 报 EPERM。工具链是在 `/tmp` 安装同版本依赖跑通的（TS 5.9.3 / eslint 9 / jest 30.4 / node 26.13），**仓库未留 node_modules**。
2. 未在 Obsidian 的 Electron 内做运行时 profiling。凡写「推算」的性能数字，都给了打点位置，属于下一步 15 分钟内可测的事。

---

## 1. 结论摘要（按用户可感知程度排序）

1. **插入/删除一行会让任务重复显示，且这份重复不会被自动修好。** 行号漂移重配把任务从 `deleted+created` 降级为 `updated` 时用了旧 ID 做缓存键，而对象里的 `lineNumber` 已是新值——下一次内容编辑会以新 ID 再插一份，旧键永不回收。`TaskRepository` 无去重、无 `fileIndex` 更新，`checkDuplicates` 默认关闭。表现为同一任务渲染两张卡（React key 撞车，同一 `path:line`）。这是本次审查发现的**新缺陷**，`TODO.md`/`CLAUDE.md` 只记了「ID 跟行号走是有意决策」，没记这个后果。
2. **一次任务刷新可能付 3 次全量排序，其中每次最坏 92ms 主线程（实测）。** `taskSorter` 的比较器逐次调用 `localeCompare('zh-CN',{numeric:true})`，每比较一次构造一次 ICU Collator。2000 条标题排序：`localeCompare` 92.16ms / 提升 Collator 2.96ms / 纯码点比较 0.40ms。三个主视图各自在 `useMemo` 里排两次序。
3. **甘特图是唯一的量级爆炸点。** 全量 `render()` 对 2000 行任务推算建出约 4.3 万 SVG 节点、约 1.6 万个事件监听器；常规增量刷新对**每个任务**做一次全文档 `querySelector`（O(N²)），插入一行则因 ID 漂移升级为整图重建（清空容器 + 重建 + 恢复滚动）。
4. **周视图拖拽期间整网格在重渲染，且 `TaskCard` 的 `memo` 被内联箭头击穿。** 落点预览状态放在 `WeekTimelineGrid` 顶层，每跨一个 15 分钟吸附点就重渲 7 个 `DayColumn`；`hideTooltip={() => tooltip.hide()}` 使卡片 memo 全线失效。
5. **数据会被静默改写。** 解析端只认内置状态符号、写回端按 `settings.taskStatuses` 取符号，两边不对齐：`[X]`（大写）或自定义符号 `[a]` 的任务在任意属性编辑后被写成 `[ ]`。
6. **同步系统会「复活删除」与「整条覆盖」，且 UI 承诺不生效。** 删除无双向墓碑；「仅导入/仅导出」设置引擎全文不读；字段级合并 `mergeFields` 是死代码；状态文件非原子写、损坏即静默重置为 `{}`，基线一丢就以远端为准覆盖本地。
7. **设计 token 层是文档，不是机制。** 84 个 token 中 26 个零引用（整套 `--gc-space-1..6` 与 `--gc-bg-*` 一次没用过）；CSS 里仍有 47 处裸 hex、99 处 rgba、88 处裸 `font-size`（12 档字号，token 只有 5 档）、86 处裸 `border-radius`、54 处裸 `box-shadow`、12 处 `transition: all`。
8. **可读性成体系地不达标。** 标签药丸（文字=本色、底=10% 同色）实测对比度 1.79–3.50，11px 文本需 4.5:1；节日色作正文 2.20–3.82:1；甘特条用色相唯一编码优先级（1.92–2.80:1），同时违反 SC 1.4.3 与 1.4.1。
9. **图标有三个来源**：Lucide（`setIcon`，1.5px 线稿）、emoji（优先级徽标 16px 彩色字形 + 🔁 + ⚠️ + 同步进度）、CSS 字符（`'▲'/'‹'`）。emoji 徽标占 24px 时间线卡 83% 高度，是全库唯一彩色填充字形。
10. **键盘用户进不去。** 年视图 504 个 Tab 停靠点，任务卡不可聚焦（无 `role`/`tabIndex`/`onKeyDown`），日期面板内部全是 `tabIndex={-1}`，Modal 无 `role="dialog"`/`aria-modal`/焦点陷阱，全库 5 条 `:focus-visible`。`motion@13` 的 8 个组件不受 `prefers-reduced-motion` 约束。

底座比预期干净，这点也要说清楚：`tsc` 0 error、`eslint` 0 error/4 warning、441 个用例全过 2.96s、0 处 `any`、0 处 `@ts-ignore`、事件/Observer/React root 卸载对称。**问题不在卫生，在结构与设计系统。**

---

## 2. 架构与分层

### 2.1 依赖方向：三条反向边，一条环形

```
data-layer ──✗ 零 value 边──► ui
     │
     └──► tasks ──type──► settings/types ──► ui/store/calendarStore   ← 环
gantt ──value──► ui/views/week/timelineModel (848 行)                  ← 反向
gantt ──value──► ui/utils/platform                                     ← 反向
```

| 问题 | 证据 | 影响 |
|---|---|---|
| `settings/types.ts` 成了全局类型集散地 | `src/data-layer/...` 经 `tasks/taskSerializer.ts:5` 引 `settings/types` → 再引 `ui/store/calendarStore` | 数据层无法独立复用/测试；改 store 会牵动数据层类型 |
| 甘特引擎反依赖视图模型 | `src/gantt/adapters/taskDataAdapter.ts:8` → `ui/views/week/timelineModel`；`svgGanttRenderer.ts:25` → `ui/utils/platform` | 甘特层离了 UI 不能单测（该文件覆盖率 1.85%） |
| 甘特/任务层直接反查插件单例 | `svgGanttRenderer.ts:883,1314`；`taskUpdater.ts:64`；`taskSerializer.ts:167`；`MarkdownDataSource.ts:607`（`app.plugins.getPlugin('gantt-calendar')`） | 依赖注入形同虚设，正是覆盖率最低的几个模块 |

**改法**：`buildIntervalTimeLabel`、`isTouchNow` 移入 `dateUtils`/`utils`；`DateFieldType` 等视图态类型下沉 `src/types.ts`；渲染器构造时注入只读 `{settings, taskCache}` 快照，禁止跨层 `getPlugin`。

### 2.2 全局可变配置 + 全量重挂载

`plugin.settings` 有 **184 处直读**（`grep -c 'plugin\.settings\.'`）。设置不在任何响应式状态里，所以「设置变更 → UI 更新」只能靠 `App.tsx:71,83` 的 `key={`${viewType}-${settingsVersion}`}` 把整棵视图卸载重挂：丢滚动位置、重建 day/month 模型、重走 200ms 入场动画。

这是 T6 的正题，也是「每加一个设置项，视图都更慢」的结构性原因。落法：设置进 store 分片（`settings.views` / `settings.sync`），视图用字段级 selector；`key` 只绑真正改变结构的字段。

### 2.3 双同步引擎与「成功幻觉」

- `SyncManager`（`src/data-layer/sync/syncManager.ts`，523 行）实际闲置：自动同步走 `syncFeishuTasks` → `FeishuTaskSync`（`managers/SyncManagerBridge.ts:99`、`commands/feishuCommands.ts:8`）。
- 新框架里 `applyRemoteChanges` 空实现（`syncManager.ts:411`）、`toDelete` 永不填充、`versionTracker` 纯内存不持久化（`versionTracker.ts:161-179`）、`mergeFields`/`createDefaultMergeRules` 零调用方（`sync/conflictResolver.ts:223-265,334-343`）。合并迁移时，这些点必须写成 T16 的验收项，否则「迁移完成、仍然报成功但不干活」。
- 设置层直接发网络请求（`SyncSettingsBuilder.ts:560,583` OAuth 换 token/取用户），并 value import 7 个 data-layer 模块：配置层与传输层耦合，且该文件覆盖率 0%。

### 2.4 巨型文件是唯一扩展点

`svgGanttRenderer.ts` 1772 / `SyncSettingsBuilder.ts` 1321 / `FeishuTaskSync.ts` 1243 / `bem.ts` 1229 / `WeekTimelineGrid.tsx` 983 / `MarkdownDataSource.ts` 883 / `timelineModel.ts` 848。新交互只能往同一文件加分支，review 成本与并发冲突线性上升。`bem.ts` 单文件承载 35 个类名命名空间，是纯机械可拆的。

---

## 3. 数据层与任务身份（算法与正确性）

### 3.1 前提需要重审：身份 = `path:line`

`CLAUDE.md` 把「ID 跟行号走」记为 2026-08 的有意决策，理由是内容指纹只做变更检测、不做身份。审查结论是**这个前提的代价已经外溢到四个消费者**，并且规避它的补丁本身引入了新缺陷：

- 甘特 ID（`taskDataAdapter.ts:151-157`）含行号 → 插行后全变 → `GanttView.shouldFullRefresh` 按位置比对首处不等即 `true` → `destroyEngine()+buildEngine()` 整图重建；
- React key 取 `filePath:lineNumber`（`src/ui/utils/taskKey.ts:18`）→ 卡片全卸载重挂；
- 数据层 diff 需要「二次匹配」两轮配对（`MarkdownDataSource.ts:748-799`），复杂度从 O(N) 升到 O(k²)，并有 500 条静默降级上限；
- 缓存键与对象字段分叉（见 3.2），产生重复任务。

**建议的重审路径**（增量、可回滚，不是重写）：

1. 先补回归测试：`detectChangesByIds` 覆盖「上插一行 / 上删一行 / 同内容多任务 / 改名 / 真删除」五类，锁定当前行为。
2. 身份改为 `文件名-行号-内容短哈希`（甘特与 React key 同步），diff 改为「内容哈希优先匹配、行号兜底」；这会让插行变成 0 事件而不是 N 个 updated。
3. 迁移期双写：`taskKey` 保留旧值做兜底，等 3.2 修复上线后再切。

收益：插行不再触发甘特整图重建、不再触发卡片重挂、二次匹配的 O(k²) 与 500 上限可以整段删除。这是本次审查里**唯一能同时消掉性能与正确性问题**的改动。

### 3.2 P0：缓存键与 `lineNumber` 分叉 → 重复任务

`MarkdownDataSource.ts:793-795`：

```ts
// 用旧 ID 做 updated，保持缓存键稳定
// （新任务对象的 lineNumber 已经是新值，写回正确）
changes.updated.push({ id: oldId, changes: {}, task: newTask });
```

- `this.cache.set(filePath, parseResult.cache)`（`:275`）把 `taskIds` 写成**新** ID 列表；仓库 `handleSourceChanges` 走 `this.taskCache.set(id /*=oldId*/, newTask)`（`TaskRepository.ts:205`）只写不删。
- 下一次该文件编辑：`oldCache.taskIds` 已是新 ID，与 `newIdMap` 命中 → `updated{id:newId}` → `taskCache.set(newId, …)`。此时仓库同时持有 `oldId` 与 `newId` 两个键。
- **触发条件**：行号漂移（在任务上方插/删一行）+ 该任务随后内容变化。指纹未变时会被 `:737` 跳过，所以第一次漂移不显形——这正是它难被发现的原因。
- **后果**：`getAllTasks()` 直接 `Array.from(taskCache.values())`（`TaskRepository.ts:57-59`），无去重；视图按 `path:line` 做 key → 两张同 key 卡；真删除时只删新 ID，旧键变幽灵任务常驻到重启。`enableDuplicateCheck` 默认 `false`（`TaskStore.ts:66`），全程静默。

**改法**：漂移配对时显式迁移键（`delete(oldId)` + 补 `fileIndex`），或让 `updated` 携带 `{oldId, newId}` 由仓库原子迁移；`getAllTasks` 加一层按 `path:line` 的去重保险（有 `enableDuplicateCheck` 的日志代码可以转正成断言）。

### 3.3 复杂度与热点

| 位置 | 问题 | 量级 | 改法 |
|---|---|---|---|
| `MarkdownDataSource.ts:789-790` | 在 `for (oldId of unmatchedOld)` 内 `deleted.filter` + `created.findIndex` | O(k²)，k 上限 500（`:766`），超限静默退回全量 added+removed | 先把 deleted/created 建成 `Map<id, item>`，O(1) 摘除 |
| `MarkdownDataSource.ts:734-746` + `:444/487` | 指纹 `JSON.stringify` 重复算 2–3 次 | 500 任务文件每次防抖约 1500 次序列化 | 复用 `parseResult.cache.taskFingerprints` |
| `taskParser/step2.ts:85` | `removeGlobalFilter` 每次调用 `new RegExp` | 首扫 1 万任务 = 1 万次编译 | 按 filter 值缓存编译结果 |
| `calendarStore.ts:118` | `pruneTagFilters` 在 `selectedTags` 循环内 `Array.from(tagSet)` | 每次刷新把标签全集重分配一次 | 提到循环外 |
| `MarkdownDataSource.ts:419-429` | modify 路径对**每一行**跑 `taskRegex` 合成 listItems（扫描路径只遍历 listItems） | 上万行日记每 50ms 窗口全行扫描 | 加代码块/frontmatter 区间跳过；或复用 metadataCache 就绪分支 |
| `MarkdownDataSource.ts:377-381` | 增量判定只看 `mtime` | 保留 mtime 的同步工具/批量写/`git checkout` 永不重解析 | 加 size 或内容哈希；`read` 后再 `stat` |
| `MarkdownDataSource.ts:464-469` | listItems 为空直接 `return null`，不重试 | 大库首启索引未完成 → 文件静默无任务 | 首扫后对无缓存条目文件延迟重试 / 监听 `metadataCache.resolved` |
| `MarkdownDataSource.ts:500-515` | 按文件各起 50ms 定时器，无全局限流 | 批量写 100 文件 → 50ms 内最多 100 路整文件解析并发 | 全局小并发队列 + 跨文件批处理 |
| `TaskStore.ts:334-339` | `refreshFile` 绕过 `processingFiles` 门闩，且事件路径必然再解析一次 | 每次写回双份全文读取 + 解析 | 统一入口，解析前比对 mtime+size |

### 3.4 重扫路径不 diff：点一次「刷新」就制造重复

`scanAllFiles`（`:335-404`）对 mtime 变化的文件重新解析，结果**一律作为 `created` 发出**（`TaskStore.ts:189-198` 配置未变时不清仓库）。只要该文件此前发生过行号漂移，重扫后新旧行号各留一份 → 立即重复。入口是用户可见的工具栏「刷新」按钮。

### 3.5 解析/写回符号表不对齐（静默数据损坏）

- 解析：`taskParser/step4.ts:108-128` 只按内置状态表解析，大小写敏感，不读 `settings.taskStatuses`（`taskStatus.ts:458-463`）。
- 写回：`taskSerializer.ts:170-189` 按 settings 的 key 取符号。
- 结果：`[X]` → `{status:'todo', completed:true}`；自定义 `[a]` → `todo`。此后任意编辑（拖拽改期、表单保存）写出 `[ ]`，`[X]` 被改成未完成、`[a]` 被抹平。

**改法**：解析传入 `settings.taskStatuses` 并做大小写归一；未知符号保留原文、不参与重写。

### 3.6 写回非原子 + 锁覆盖不全

`taskUpdater.ts:142` `vault.read` + `:304` `vault.modify`（不是 `vault.process`）；锁只在本模块内（`:10-20,230`），`dailyNoteHelper.ts:264-296` 完全在锁外，`FeishuTaskSync.ts:910` 用 `process` 也在锁外。并发（改期 + 同步回写/新建到日记）后写者覆盖前者。

**改法**：统一 `vault.process` + 跨模块共享的 per-file 队列。

### 3.7 标签正则误判（影响标签树与筛选）

`RegularExpressions.ts:505` 的 `#([a-zA-Z\u4e00-\u9fa5][a-zA-Z0-9_/\u4e00-\u9fa5]*)` 无前置边界：
- `https://x.com/page#section` → 误判标签 `section`；`[doc](https://a.com/p#frag)` → 误判 `frag`；`removeTags`（`:496`）还会啃掉链接 URL 片段；
- `#2024年目标`、`#1on1` 因首字符限制被丢弃；`#work-out` 被截断成 `work`。

**改法**：加前置边界（行首/空白）+ 排除 `](…)` 内部；字符集补 `-`；数字开头改为允许。

---

## 4. 性能瓶颈

### 4.1 排序（实测，最划算的一处）

`taskSorter.ts:43,50,66,70` 每次比较都 `localeCompare(…, 'zh-CN', { numeric: true })`。node v26 合成数据，2000 条：

| 比较器 | 每次排序耗时 |
|---|---|
| `localeCompare` per compare（现状） | **92.16 ms** |
| `new Intl.Collator` 提升到模块级 | **2.96 ms** |
| 纯码点比较（下界参考） | 0.40 ms |

而每个视图在 `useMemo` 里**排两次序**：`WeekView.tsx:62-74`、`MonthView.tsx:110-136`、`DayView.tsx:76-84`。真实 `sortTasks` 在混合字段数据上是 9.5–17ms@2000（并列值会走廉价分支），但纯标题排序就是上表的 92ms。

**改法**（两条，各一行）：
1. 模块级 `const COLLATOR = new Intl.Collator('zh-CN', { numeric: true })`，比较器改成 `COLLATOR.compare(a.description, b.description)`。
2. 合并两次排序：`scoped` 与 `virtualInstances` 先拼再排一次。

### 4.2 甘特图（推算 + 局部实测）

| 问题 | 证据 | 量级 |
|---|---|---|
| 全量 `render()` 清空重建 | `svgGanttRenderer.ts:258-349`（`container.empty()` 在 `:269`）、逐行建树 `:785-914`、任务条 `:1108-1293` | 2000 行 ≈ 4.3 万 SVG 节点（每行约 10 个：行组、背景、2 个 `foreignObject`、序号/内容 div、2 条分隔线；每条约 9 个：lead/bar/progress/badge/4 个手柄）；约 1.6 万个监听器（每条 6 个：click/mouseenter/mouseleave + 拖拽 3）。耗时待测，预估 300–1500ms |
| 任务列表 `foreignObject` 宽度写死 2000 | `:791,800,822,855` | 每行两个 2000px 宽 HTML 子树参与布局，与容器宽度无关 |
| 增量刷新 O(N²) | `:1399-1426` 对 `allTasks.forEach` 每项 `svg.querySelector('[data-task-row=…]')` | 2000 任务 = 2000 次全文档查询；jsdom 相对量级 32.4s vs Map 索引 49ms（≈659×，只可用于定性） |
| 单条更新 M×N | `:1521` `this.tasks.findIndex(...)` | 每次改一条扫全表 |
| 门槛过低触发全量 | `:203` `added+removed > 5` 或越界 → `render()` | 任何批量变更、ID 漂移、同步拉回远期日期 |
| 悬停逐行改 class 字符串 | `:590-707` 每 `mousemove` 做 `split/filter/join/setAttribute` | 高频 mousemove 下的小型 GC 源 |

**改法**（按收益排序）：
1. 建 `id → 元素` 的 `Map`（或复用 `rowBgElements` 的索引），增量只处理 added/removed/modified，删掉 N 次 `querySelector`。
2. 行窗口化：按 `scrollTop/rowHeight ± 8 行` 切片渲染任务列表与任务条；`pointermove` 与 `scroll` 用 rAF 合并。
3. 事件委托到 SVG 根，按 `data-task-id` 分派，干掉 1.6 万个监听器与闭包。
4. `foreignObject` 宽度改容器实测宽度（`ResizeObserver`），避免每行 2000px 布局。

### 4.3 周视图拖拽（结构确定）

| 问题 | 证据 | 量级 |
|---|---|---|
| 落点状态在网格顶层 | `WeekTimelineGrid.tsx:143-148`（`dropLine`/`dropPreview`/`dragOverCol`/`alldayDragDay` 四个 `useState`）+ `:810-831` 每 `dragover` 更新 | 每跨一个 15 分钟吸附点 = 7 个 `DayColumn` + 全部时间块 reconcile；拖 3 天 ≈ 288 轮 |
| `TaskCard` memo 击穿 | `:538` 内联箭头 → `:917` `onClick`；`TaskCard.tsx:72` 是 `memo`，其注释自己就写了「调用方需用 useCallback 稳定 onRefresh」 | 每轮里 N 张卡从「跳过」变「全渲」 |
| 落点预览应为 ref | 同文件 `showGhost`（`:629-641`）已是「直接改 DOM、不进 state」的正确范式 | 照抄即可 |
| effect 依赖 `[model]` | `:341-356`、`DayTimelineCanvas.tsx:469-481` 只为重算一条时间线像素位置 | 每次刷新多一轮渲染 |

一次「拖 2 小时同列」的完整账（代码确证）：拖动期间 ≈8 轮整网格渲染、0 次写盘；drop 时 1 次 `vault.modify` + 1 次整文件重解析 + **2 次**数据刷新（`refreshFile()` 立即 notify 一次，`refreshTasks()` 的 `updateSeq++` 再白渲一次，后者数据还是旧的）。

**改法**：`hideTooltip` 用 `useCallback`；落点预览改 ref + 直改样式；已 `await refreshFile()` 的路径删掉 `refreshTasks()`。

### 4.4 侧栏与任务视图：常驻 + 全量

`SidebarApp.tsx:52-59` 两个 Tab 面板**同时挂载**，靠 `display:none` 切换——2000 张卡常驻，隐藏的那个也随每次刷新重渲。`TaskListPanel.tsx:341-348`、`TaskView.tsx:118+` 均无窗口化。

### 4.5 虚拟化：T7 应重写，不是照做

- **月视图不需要**：格内已 `slice(0, taskLimit)`（`MonthView.tsx:281`），上限 5×42=210 张。真正无界的是横跨条（`:249-271` 只限 lane，超出者 `stackedIndex` 堆同层）→ 给 `spanBars` 加 `slice` + 「+N」折叠即可。
- **需要窗口化的是**：甘特行、`TaskListPanel`、`TaskView`。
- **不要引入 react-virtuoso**：DOM 列表用 `content-visibility:auto` + `contain-intrinsic-size`（零依赖，保留 Ctrl-F 与 a11y）；SVG 行手写窗口（SVG 子元素不吃 `content-visibility`）。日期桶索引只对列表有意义，实测模型构建本身是 3.2ms@2000，**不值得为它加一层依赖**。

建议把 T7 拆成：T7a 甘特行窗口 + 事件委托；T7b 列表 `content-visibility`；T7c 横跨条上限。

### 4.6 首扫与产物

| 指标 | 数值 |
|---|---|
| `main.js` | 937,796 B（minified），gzip **266,401 B** |
| 构成（metafile 复算，与产物吻合） | 自有 src 583.4KB (63.9%)、react-dom 176.5KB (19.3%)、motion 全家 128.4KB (13.7%)、i18n JSON 91.9KB (9.8%)、uuid 1.1KB、zustand 0.7KB |
| 自有代码最大项 | `zh.json` 55.0KB + `en.json` 36.9KB、`SyncSettingsBuilder` 30.0KB、`svgGanttRenderer` 27.2KB、`bem.ts` 25.9KB |
| 首扫 | 分批 50、批间 `setTimeout(0)` 让出主线程，线性无 O(N²)；风险在 `listItems` 空即跳过且不重试 |

两个可以立刻减重的点：i18n 两个 JSON 里 **417 个键没有任何引用**（1,029 键中用 612），且是打包体积的第二大类目；`motion` 只用到 `AnimatePresence`/`motion.div` 的淡入与轻微位移，128KB 换的是能被 CSS transition 覆盖的能力（见 6.5）。

---

## 5. 同步系统（数据风险最高的一块）

| 严重度 | 问题 | 证据 | 后果 |
|---|---|---|---|
| 高 | 删除不传播、双向复活 | `FeishuTaskSync.ts:574-590,1008-1032`（无删除远端调用） | 本地删行 → 下轮变 feishu-only → pull-create 追加回来；远端删 → 本地变 obsidian-only → push-create 重建 |
| 高 | 状态基线可静默清零 | `feishu-sync/syncState.ts:50-74`（直写、解析失败回落 `{}`）、`FeishuTaskSync.ts:209`（仅同步结束落盘） | 崩溃/损坏 → 所有已匹配对命中「无记录→以飞书为准」（`:610-615`）→ 本地未推送编辑被整条覆盖 |
| 高 | 「仅导入/仅导出」不生效 | `syncDirection` 只出现在设置 UI 与类型（`settings/types.ts:139`、`SyncSettingsBuilder.ts:102`），引擎全文不读（`grep` 确证） | UI 承诺与实际行为不符 |
| 高 | 冲突只产出单方向，字段级合并是死代码 | `FeishuTaskSync.ts:638-648,968-1005`；`conflictResolver.ts:223-265,334-343` 零调用 | 本地改 A + 远端改 B → 必丢一侧且无提示 |
| 高 | newest-win 基准错 | `FeishuTaskSync.ts:986-997`：远端 `updated_at` 比 `record.lastSyncAt`（上次同步完成时间），本地编辑时间从未记录 | 远端动过就恒判远端赢；时钟偏斜系统性偏向一侧 |
| 高 | 幂等缺失 | `FeishuProvider.ts:591-596`（无 `client_token`）、`:356-384`（POST 参与 5xx 重试）；`FeishuTaskSync.ts:821-832`（create→写 GUID→写 state 三步不原子） | 超时后重复创建 |
| 高 | 自动同步无可重入保护 | `SyncManagerBridge.ts:97-106`、`FeishuTaskSync.ts:132` 无 `isSyncing` | 慢同步与手动同步并发 → 重复 push、state 写竞争 |
| 高 | 429/超时/退避缺失 | `FeishuProvider.ts:591-612`（仅 5xx 重试，其余 ≥400 直接 throw；`requestUrl` 无 timeout/abort） | 限流即整轮失败；请求悬挂则同步卡死 |
| 中高 | 无 batch、每轮 2N+ 请求 | `FeishuProvider.ts:277-309,317-384` | 易触发限流 |
| 中高 | 模糊匹配只比标题 0.6 | `FeishuTaskSync.ts:507-522,537-556` | 短标题错配 → pull 覆盖错误本地行并写 GUID 永久绑定；O(n·m·L²) 在主线程 |
| 中高 | 指纹口径不对称 | `FeishuTaskSync.ts:664-685`（不含 tags/status/scheduled/created）；`:621-623`（`updated_at` 不等即 changed） | 本地改标签/状态永不同步；远端无关触碰 → 幻影 pull |
| 中高 | 字段无法回退/清空 | `taskMapper.ts:45-47,64-66`；`FeishuProvider.ts:422-424` | high→normal 不收敛 |
| 中 | 失败/跳过不可见 | `SyncResultDialog.tsx:50-67` 不渲染 errors；`FeishuTaskSync.ts:844-851+176-188` 把 skipped 记为 success | 用户看到「同步成功」但实际没做 |
| 中 | `APIDataSource` 分页每页清缓存 | `APIDataSource.ts:310-343` | 只留最后一页，前页被判删除 |
| 中 | CalDAV 无 `If-Match`、token 刷新永不触发 | `CalDAVDataSource.ts:158,222-254`；`CalDAVClient.ts:80-112,374-389` | 盲覆盖远端；过期后静默停更 |
| 中 | ICS 折行被 `trim` 破坏、`TZID` 被忽略、`VEVENT` 不可达 | `ICSTaskTransformer.ts:225,231,303-337,82` | 长描述截断、时区偏移、all-day 差一天 |
| 中 | 密钥明文 + 日志泄露 + OAuth 缺 `state` 校验 | `SyncSettingsBuilder.ts:961-975,436-448`；`FeishuOAuth.ts:112-123,140` | 任意插件可读 `data.json` 里的 secret |
| 低 | MS To Do provider 不可用 | `MicrosoftTodoProvider.ts:86,232-233` | 写死 `/lists/tasks/tasks` 必 404 |

**用户可见的优先级**：`syncDirection` 与 `tasklistGuid` 的 UI 承诺 → 删除墓碑 → 状态文件原子写 → 冲突字段级合并 → 429/超时/幂等。

---

## 6. UI / 交互 / 视觉

### 6.1 设计系统：有规范，没有机制

`docs/ui-style-guide.md` 存在，`tokens.css` 自称「全插件唯一视觉值源」，但实测：

| 项目 | 数字 |
|---|---|
| 定义 token | 84 个 |
| 零引用 token | **26 个**（`--gc-space-1..6` 全体、`--gc-bg-*` 全体、`--gc-text-*` 别名、`--gc-elev-4`、`--gc-selected-wash` 等） |
| `var(--gc-*)` 总引用 | 310 处（CSS 6,348 行） |
| CSS 裸 hex | 69 处（其中 22 处在 `tokens.css` 里做定义/回退），即**47 处真硬编码** |
| 裸 rgba/hsl | 99 处 |
| 裸 `font-size: Npx` | 88 处，实际 12 档字号（7/9/10/11/12/13/14/15/16/18/22/48）vs token 5 档 |
| 裸 `border-radius` | 86 处 vs token 28 处 |
| 裸 `box-shadow` | 54 处 vs `--gc-elev-*` 6 处 |
| `transition: all` | 12 处 |
| `:focus-visible` | 5 条 |

T8 的验收指标「硬编码 169 → <20」是按行数定的，会漏掉上面更大的一致性缺口。建议改成三条可判定标准：① `src/styles` 里出现裸 hex 的文件数 = 0；② 每个视图的今天/悬停/焦点三态都引用 token；③ 字号只允许 token 的 5 档。

另外两处**必然失效**的声明：
- `gantt.css:301` `font-family: var(--font-ui-medium)` —— Obsidian 的 `--font-ui-medium` 是**字号**不是字体栈，整条被丢弃，SVG 文字退回默认字体。
- `toolbar.css:70-93,131-150,510-546` 的 `view-toggle-btn` / `date-mode-btn` / `today-btn` / `time-granularity-btn` 对应的 bem 常量在 `bem.ts` 里定义，但 `Toolbar.tsx` 从未引用（`grep` 确证 0 次），约 250 行是永不渲染的死 CSS。**T8 之前必须先删，否则会把死代码一起 token 化。**

### 6.2 对比度（实测，WCAG）

| 组合 | 比值 | 判定 |
|---|---|---|
| 标签药丸 黄 / 绿 / 橙 / 粉 / 蓝 / 紫 文字本色 on 10% 同色底 | 1.79 / 2.09 / 2.53 / 3.13 / 3.18 / 3.50 | 11px 文本需 4.5:1，**全不合格** |
| 农历橙 `#e8a041` on `#fff` | 2.20 | 不合格 |
| 节气绿 `#52c41a` on `#fff` | 2.27 | 不合格 |
| 待办橙 `#ff7a45` on `#fff` | 2.59 | 不合格 |
| 节日红 `#e74c3c` on `#fff` | 3.82 | 不合格（仅够大字号） |
| 优先级黄 `#eab308` / 绿 `#22c55e` / 橙 `#f97316` 作甘特条填充 | 1.92 / 2.28 / 2.80 | 非文本图形需 3:1，且色相是唯一编码（SC 1.4.1） |

深色主题下这些色反而合格（7.36–8.69），说明调色板是照深色底调的，浅色主题缺一档深墨。

**改法**：药丸改成「文字 `var(--text-normal)` + 色只留在 4px 圆点与 `color-mix` 边框」；新增 `--gc-tag-{hue}-ink`（每色一档 ≥4.5:1 的深色，黄需到 `#8a6100` 量级）；甘特条改「浅填充 + 2px 深边 + 优先级符号」双编码。

### 6.3 图标：三个来源，一个该留下来的

| 来源 | 使用点 | 问题 |
|---|---|---|
| Lucide（`setIcon`，`Icon.tsx`） | 工具栏、导航、空态 | 应作为唯一来源 |
| emoji | `TaskCard.tsx:42` `PRIORITY_ICONS`（16px 彩色字形 + 20×20 圆底，占 24px 时间线卡 83% 高度）、`🔁`、`⚠️`、同步进度 | 唯一彩色填充字形，与 1.5px 线稿并列 = 廉价感来源 |
| CSS 字符 | `'▲'/'▼'/'‹'/'›'`、`content` 三角 | 不可缩放、不跟随 `currentColor` 语义 |

**改法**：`PRIORITY_ICONS` 改成 Lucide 名映射（`chevrons-up` / `chevron-up` / `equal` / `chevron-down` / `chevrons-down`，12px，`color: var(--gc-priority-*)`），同一份 map 同时喂卡片徽标、右键菜单（现在是 `🔺 + 文本`）与甘特条；CSS 字符换 8px `<Icon>` 或纯 `border` 三角。

### 6.4 层级与密度

- **周视图表头把 40% 宽度交给 padding**：`week-view.css:7` `padding: 12px 20%`；`:26-48` 星期/日号/农历全是 16px/500 等权。136px 宽的日列扣掉 54px padding 只剩 82px 给三块 16px 文本 → 中文可断行成两行、农历被 52px 行高裁掉，且日期号失去主角地位。
  改法：`padding: 10px 8px`；日号 18px/600、星期 11px muted、农历 10px faint + `ellipsis`。
- **时间线四档字号挤 24px**：9px 延续箭头、10px 时刻、11px 刻度、12–13px 正文。1px 差无意义区分反而糊。改法：只留两级（刻度 11px muted / 正文 12px normal），≤10px 全部禁止。
- **「今天」有三套画法**：月/年用 accent；周视图用硬编码 `rgba(255,107,107,.1)` + `var(--color-red)`（2.51–3.80:1）；日视图只有当前时间线，没有今天标记。应抽 `--gc-today-bg` / `--gc-today-ink`。
- **hover 位移过重**：`theme.css:16-40` 卡片 `translateX(4px)`，`:44` 年视图日格 `translateY(-1px) scale(1.06)`。1.06 的缩放在日历格上是 2010 年的手感，且触发重绘。改法：hover 只改 `background`/`box-shadow`，位移收敛到一个 `--gc-lift` 开关，触屏置 0。

### 6.5 动效

| 问题 | 证据 | 说明 |
|---|---|---|
| `prefers-reduced-motion` 只管 CSS | `tokens.css:156-164` 只覆盖 `transition-duration`/`animation-duration`；8 个文件 `import { motion } from 'motion/react'`，全库 `MotionConfig`/`useReducedMotion` **0 处** | Motion 用 WAAPI/rAF 写内联样式，CSS 那条 `@media` 对它完全无效 → 开了「减少动态效果」的用户照样吃整屏横移与 400ms 淡入 |
| 切视图 400ms 空窗 | `App.tsx:68-88` `AnimatePresence mode="wait"` + 200ms exit + 200ms enter | `mode="wait"` 必须等旧视图淡完才挂新视图；Obsidian 原生切视图是瞬切 |
| 设置变更触发整树重挂 | `App.tsx:71,83` key 含 `settingsVersion` | 勾一个开关 = remount + 400ms 动画 + 丢滚动位置 |
| 悬浮窗 CSS/Motion 双驱动 | `tooltip.css:26-30` 声明 opacity/transform transition，`TooltipProvider.tsx:141-149` 又用 `motion.div` 动同一属性 | 每帧内联样式再套一层 transition，动画被拉长/抖；延迟 400ms 在 42 格扫视时也偏急 |
| 月历整屏滑动 | `MonthView.tsx:211-222` `mode="popLayout"` 平移整个 42 格网格 + 双份 DOM | 大月视图会卡 |

**改法（成本极低，收益直接）**：`App.tsx` 包一层 `<MotionConfig reducedMotion="user">`（1 行）；视图切换去掉 exit 或改 `mode="sync"`；设置变更从 key 里摘掉；tooltip 只留一条驱动链。

### 6.6 交互逻辑缺陷

| 问题 | 证据 | 用户感知 |
|---|---|---|
| 月视图劫持滚轮翻月 | `MonthView.tsx:70-78` 非空 `deltaY` 即 `preventDefault`；但 `base.css:306-311` 在 ≤520px 让月视图 `overflow-y:auto` | 窄窗/分栏时第 5–6 周永远滚不到 |
| 甘特拖拽全程无日期反馈 | `taskDragController.ts:228-269` 只改 SVG 坐标；周视图有 `resize-tip` 可复用 | 拖 3 格松手前不知道落到哪天，只能看结果再撤销 |
| 甘特拖拽缺 `pointercancel` | `:224-225` 只绑 `pointermove/pointerup` | 触屏被系统手势打断后 `isDragging` 卡真、监听泄漏 → 下次指针移动「幽灵拖动」 |
| 下拉菜单定位不随滚动更新 | `DropdownMenu.tsx:110-117`：`left: anchorRect.right - 200`（硬编码 200，与 CSS `min-width:180/max-width:320` 不符）；`top` 只钳顶不钳底；无 scroll/resize 重定位 | 窗口底部打开时菜单大半在视口外；容器滚动后与按钮脱锚。`ContextMenu.tsx:122-139` 反而做了完整翻转，两套策略 |
| 触屏长按 500ms 静默等待 | `timelineTouchCreate.ts:12-15`（500ms / 12px 抖动）；到点才 `vibrate` + 显 ghost | 按下到 500ms 界面零变化，用户以为没响应；12px 在拇指抖动下容易超阈值而**无声放弃** |
| 三套手势阈值 | `ContextMenu.tsx:92` 10px、画布 12px、甘特触屏 0ms 直接拖 | 同一手势在不同视图手感不同 |
| Modal 无焦点陷阱与对话框语义 | `Modal.tsx:44-54` 只聚焦面板 + Esc；无 `role="dialog"`/`aria-modal`；遮罩不锁背景滚动（全库 `inert` 0 处）；`:117` `aria-label="Close"` 硬编码英文 | Tab 会跑到弹窗背后的日历上继续操作；读屏把弹窗当普通 div |
| 悬浮窗两套运行时 | `utils/tooltipManager.ts` 命令式 + `ui/components/TooltipProvider.tsx` React | 几何/内容内核共享但行为分叉，改一处必漏一处 |

`Modal` 的根治办法：Obsidian `minAppVersion 1.13` = Chromium ≥116，直接换原生 `<dialog>` + `showModal()`，免费拿到 top-layer、背景 `inert`、Esc、焦点圈定。

### 6.7 可达性（键盘用户基本不可用）

| 问题 | 证据 |
|---|---|
| 年视图 **504 个 Tab 停靠点** | `YearView.tsx:113-119` 每个日格 `role="button" tabIndex={0}`，12×42；`MonthView.tsx:300-301` 同样 42 个 |
| 任务卡不可聚焦 | `TaskCard.tsx:383-407` 根 `<div>` 无 `role`/`tabIndex`/`onKeyDown` |
| 日期面板内部全 `tabIndex={-1}` | `DateTimePicker.tsx:259,322,347-360,385`；`role="dialog"` 无 `aria-modal`/`aria-label`，日格无 `aria-selected` |
| 翻月按钮读屏念「小于小于」 | `DateTimePicker.tsx:347-360` 文案为 `"<<"`、`"<"` |
| 无障碍属性稀疏 | 全库 40 处 `aria-*`、7 处 `role=`、5 条 `:focus-visible`、6 处 `outline:none` |

**顺序很重要**：先修「进得去」（roving tabindex + 卡片可聚焦 + 原生 dialog），再谈 T11 快捷键体系。现在的瓶颈不是「没有加速键」，是「键盘根本进不了任务卡」。

### 6.8 i18n 与文案

- 底子好：`zh.json` 1,029 键 / `en.json` 1,027 键，键结构一致。
- **`common.open` 两个语言都缺**，而 `DescriptionWithLinks.tsx:66` 在用它做 `title` → 悬浮提示真的显示 `common.open: [[路径]]`（`grep -c '"open"'` 两边都是 0）。
- **417 个键零引用**（占 40%），翻译债务同时是打包体积（91.9KB）。
- **类型谎言**：`i18n.ts:81` 声明返回 `string`，实际返回数组；于是 10 个数组型键在 11 个调用点写 `as unknown as string[]`（`Toolbar.tsx:29`、`MonthView.tsx:203`、`DateTimePicker.tsx:231`…）。新增 `tArray(): string[]` 即可。
- 硬编码中文/英文：`main.ts` 的 `任务缓存初始化失败` 与 ribbon 名 `甘特日历`、`DropdownMenu.tsx:142` 的 `'无选项'`、`Modal.tsx:117` 的 `"Close"`。
- **中文与 emoji 直接写进用户文件**：`createNoteFromTask.ts:108-164` 写 `## 任务信息` / `- **截止日期**`（英文 UI 也一样）；`FeishuTaskSync.ts:146-358` 进度文案是 `🔄 飞书同步:` + 硬编码中文。

---

## 7. 工程治理

| 项目 | 实测 |
|---|---|
| `tsc --noEmit` | 0 error |
| `eslint .` | 0 error / 4 warning（`conflictResolver.ts:232` 未用变量；`statusBarPresenter.ts:47,55` `prefer-window-timers`；`taskUndo.ts:22` `prefer-create-el`） |
| `jest` | 35 suites / 441 tests 全过，2.96s |
| 覆盖率 | 语句 28.79%、分支 16.75%、函数 21.38%、行 **29.6%**；199 个 src 文件中 **44 个从未被加载 = 5,155 行** |
| CI | 无 `.github/`（T17 未做），门禁只存在于发布者本机 |
| 产物口径 | `main.js` 在 `.gitignore`，`styles.css` 入库 —— 不一致 |

**测试盲区 top5**（恰好覆盖唯一在跑的同步引擎与甘特渲染器）：

| 模块 | 行数 | 行覆盖 |
|---|---|---|
| `gantt/wrappers/svgGanttRenderer.ts` | 1,772 | 1.85% |
| `settings/builders/SyncSettingsBuilder.ts` | 1,322 | 0%（从未加载） |
| `data-layer/feishu-sync/FeishuTaskSync.ts` | 1,244 | 2.36% |
| `ui/views/week/WeekTimelineGrid.tsx` | 984 | 5.74% |
| `data-layer/sources/api/providers/FeishuProvider.ts` | 722 | 3.21% |

**死代码 / 重复实现**：
- 不可达模块 4 个（147 行）：`tasks/taskParser/index.ts`、`utils/currentTimeLine.ts`、`settings/builders/index.ts`、`settings/utils/index.ts`。
- 死符号约 20 个：`bem.ts` 的 `PriorityClasses`/`TagHierarchyClasses`/`CreateTaskModalClasses`、`modalHost.isModalHostReady`、`reactBridge.rerenderRoot`、`taskSorter.getSortDisplayText`、`taskStatus.isDefaultStatus`、`MarkdownDataSource.detectChanges/diffTasks`（无调用方且 `updated` 不带 `task`，一旦复活会写出无法清除的旧值）、`conflictResolver.createDefaultMergeRules`、`ICSTaskTransformer.extractUID`。
- 同一概念三份：当前时间线（`currentTimeLine.ts` 死 + `WeekTimelineGrid.tsx:354` + `DayTimelineCanvas.tsx:479` 两个 30s interval）。
- 5 个右键命令复制粘贴同一骨架（`setPriority`/`cancelTask`/`postponeTask`/`restoreTask`/`setTaskStatus`）。
- 配置默认值 3 处（`feishuCommands.ts:37` 自己注释「与 SyncSettingsBuilder 逻辑一致」+ `SyncManagerBridge.hasSyncCapability`）。

**文档漂移**：`CLAUDE.md:14` 写「270 用例」（实 441）；`BaseBuilder.ts:22` 注释 `minAppVersion=1.11.0`（manifest 1.13.0）。

**生命周期**（无致命泄漏，但有悬空引用）：`main.ts:236` 的 `onLayoutReady` 回调不可取消，卸载后仍会跑 `taskCache.initialize()`；`main.ts:278` `onUpdate` 无对应 `offUpdate`，且 `TaskStore.clear()` 不清 listener；`GCMainView.ts:29` 把 `plugin.calendarView` 指向自己且 `onClose` 不置空（`DayView.tsx:170` 又把它 `as unknown as Component` 用）；`utils/logger.ts:14` static 持有 plugin。

---

## 8. 优先级路线图

排序标准：用户可感知痛苦 ÷ 改动成本，且优先消掉「会毁数据」和「会一直变慢」的。

### P0 — 本周（都是小改动，收益可验证）

| # | 事项 | 改动点 | 验收 |
|---|---|---|---|
| 1 | 修缓存键分叉 | 漂移配对改为显式迁移键（`delete(oldId)` + 补 `fileIndex`），`getAllTasks` 加去重保险 | 新增用例「插行 → 改内容 → 断言任务数不变」；JS 层不可重复 |
| 2 | Collator 提升 + 合并双排序 | `taskSorter.ts` 模块级 `Intl.Collator`；三视图各删一次 `sortTasks` | 2000 条排序基准 ≤5ms（现最坏 92ms） |
| 3 | 修 `TaskCard` memo 击穿 + 落点预览出 state | `WeekTimelineGrid.tsx:538` 改 `useCallback`；`:143-148` 走 ref 直改样式（照抄 `showGhost`） | 拖 3 天不出现整网格重渲（Profiler `onRender` 计数） |
| 4 | 甘特增量 O(N²) | `:1399-1426` 建 `id→元素` Map；`:1521` 用行索引 | 2000 任务一次刷新中 `querySelector` 调用数为 0 |
| 5 | 解析/写回符号对齐 | `step4` 传 `settings.taskStatuses` + 大小写归一；未知符号保留原文 | 用例：`[X]`、`[a]` 编辑后原样保留 |
| 6 | 补齐 i18n 缺键 | `common.open`；`任务缓存初始化失败`/`甘特日历`/`无选项`/`Close` 走 `i18n` | 英文界面无中文、无裸 key |
| 7 | 同步：`syncDirection` 生效 + 状态文件原子写 | 引擎入口按方向过滤；`tmp+rename` + 损坏即中止并提示 | 选 export-only 时不产生 pull |

### P1 — 两周

| # | 事项 | 说明 |
|---|---|---|
| 8 | 可达性三件套 | 年/月视图 roving tabindex；任务卡 `role="button" tabIndex=0` + Enter/Space/Shift+F10；Modal 换原生 `<dialog>` |
| 9 | 对比度整改 | 标签药丸改墨色 + 圆点；`--gc-tag-{hue}-ink`；甘特条双编码 |
| 10 | 图标收口 | `PRIORITY_ICONS` → Lucide 映射，一处定义三处复用 |
| 11 | `<MotionConfig reducedMotion="user">` + 去 `mode="wait"` | 各 1 行，手感与 a11y 同时改善 |
| 12 | 动效与 token 的「减法版 T8」 | 先删 26 个零引用 token + 250 行死 CSS，再按原值替换 `--gc-space-*`/`--gc-font-*`（零视觉变化），最后才动颜色 |
| 13 | 数据层补测 | `detectChangesByIds` 五类用例；`MarkdownDataSource` 目前零测试 |
| 14 | 删除墓碑 + 冲突字段级合并 | 同步的正确性底线 |
| 15 | CI | `tsc + eslint + jest + esbuild --metafile`（带体积阈值） |

### P2 — 一个月

| # | 事项 | 说明 |
|---|---|---|
| 16 | 任务身份改造（3.1 的三步） | 消掉甘特整图重建、卡片重挂、O(k²) 二次匹配 |
| 17 | 甘特行窗口化 + 事件委托 | 4.3 万节点 → 可见行量级 |
| 18 | T6 设置进 store | 删 `settingsVersion` 全量重挂 |
| 19 | T7 拆成 T7a/T7b/T7c | **不要引入 react-virtuoso** |
| 20 | 写回统一 `vault.process` + per-file 队列 | 数据安全 |
| 21 | 429/超时/幂等/并发锁 | 同步可用性 |

### P3 — 结构性重写（先立项，别夹在功能里做）

- 同步双引擎收敛（T16），并把「`applyRemoteChanges` 空实现、`versionTracker` 不持久化、`mergeFields` 无调用方」写成验收项；
- 巨型文件拆分（`svgGanttRenderer`、`SyncSettingsBuilder`、`FeishuTaskSync`、`bem.ts`）；
- 设置层与网络层解耦；
- 悬浮窗统一到一个运行时；
- `motion` 的去留：若只用淡入与位移，CSS transition 足够，可减 128KB（13.7% 产物）。

---

## 9. 附：本次用到的度量命令

```bash
# 产物
ls -l main.js && gzip -c main.js | wc -c          # 937,796 B / 266,401 B gzip
npx esbuild main.ts --bundle --minify --metafile=/tmp/meta.json --outfile=/tmp/b.js \
  --external:obsidian --external:electron         # 构成占比

# 设计系统
grep -rho "var(--gc-" src/styles | wc -l                # 310
grep -rn "gc-space" src/styles/*.css src/styles/*/*.css   # 仅 tokens.css 定义，0 使用
grep -rhoE "font-size: *[0-9]+px" src/styles | wc -l      # 88
grep -rho "border-radius: *[0-9]*px" src/styles | wc -l   # 86
grep -rn "transition: *all" src/styles | wc -l            # 12
grep -rn ":focus-visible" src/styles | wc -l              # 5

# 质量门禁
npx tsc --noEmit ; npx eslint . ; npx jest --coverage
```

排序基准脚本（node，合成 2000 条中文标题）：`localeCompare` 92.16ms / 提升 Collator 2.96ms / 码点比较 0.40ms。

**下一步最值得花 15 分钟做的事**：在 `svgGanttRenderer.render()` 首尾与 `GanttView.buildEngine()` 外包 `performance.mark/measure`，用 `PerformanceObserver` 的 `longtask` 交叉验证 2000 行全量重建的真实耗时。这个数字决定第 17 项是 P1 还是 P2。

---

## 10. 术语表：这份报告用的词，以及它们在别处的名字

本节的每条术语都对照过原始出处（链接已逐一打开确认用法）。

| # | 术语 | 一句话 | 在报告里对应 | 出处 |
|---|---|---|---|---|
| 1 | 稳定身份键（Identity Field） | 给对象一个不随其在文档中位置变化而变的键，维持内存对象与存储行的同一性 | §3.1/§3.2 任务 ID = `path:line` | [Fowler, Identity Field](https://martinfowler.com/eaaCatalog/identityField.html) |
| 2 | 内容寻址（content addressing） | 用内容哈希当地址：内容相同则地址相同，内容变则地址变 | §3.1 身份掺内容短哈希 | [IPFS CIDs](https://docs.ipfs.tech/concepts/content-addressing/) |
| 3 | 墓碑（tombstone） | 删除时写入带时间戳的删除标记而非移除值，防止邻居把旧值复制回来（否则产生 zombie） | §5 同步删除复活 | [Cassandra Tombstones](https://cassandra.apache.org/doc/latest/cassandra/managing/operating/compaction/tombstones.html) |
| 4 | 幂等键（idempotency key） | 客户端生成的一次性标识，服务端据此认出「同一次意图的重试」 | §5 `create→写 GUID→写 state` 三步不原子 | [IETF Idempotency-Key](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/) |
| 5 | 丢失更新（lost update）/ 条件写 | 两个写者各自 read-modify-write，后写者用旧快照覆盖前者；用 If-Match 比对版本可拒绝这类写 | §3.6 `vault.read` + `vault.modify` | [MDN If-Match](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/If-Match) |
| 6 | 三路合并（3-way merge） | 以共同祖先为 base 分别与两端比较，只有同一字段双边都改才判冲突 | §5 冲突只产出单方向 | [git-merge](https://git-scm.com/docs/git-merge) |
| 7 | 协调（reconciliation，按 key 复用） | 用稳定 key 对齐新旧两棵树，key 相同复用节点、key 变则卸载重挂 | §4.3 插行后卡片全量重挂 | [React Rendering Lists](https://react.dev/learn/rendering-lists) |
| 8 | 设计令牌与别名（design token / alias） | 把颜色、间距、字号命名成唯一值源，组件只引用名字 | §6.1 26 个零引用 token | [DTCG Format Module](https://www.designtokens.org/tr/drafts/format/) |
| 9 | 窗口化 / 包含（windowing / containment） | 只渲染视口中的行，其余保留尺寸占位，让布局与绘制被跳过 | §4.2 甘特 4.3 万节点、§4.4 侧栏常驻 | [MDN content-visibility](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/content-visibility) |
| 10 | 模态语义（modal / inert / accessible name） | 对话框打开时背景必须 inert、焦点圈在内部、有可访问名 | §6.6 Modal 无 `role`/`aria-modal`/焦点陷阱 | [W3C APG Dialog (Modal)](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) |
| 11 | 巡游 tabindex（roving tabindex） | 组合控件里只有当前元素在 Tab 序列中，方向键移动焦点并搬移 `tabindex` | §6.7 年视图 504 个 tab stop | [W3C APG Keyboard Interface](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/) |
| 12 | 事件委托（event delegation） | 只在容器挂一个监听，靠冒泡按 `target` 分派 | §4.2 约 1.6 万个监听器 | [MDN Event bubbling](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting/Event_bubbling) |

三条主线（把上面 11 个问题归并后的读法）：**身份不稳定**（1/2/7）、**写入不安全**（3/4/5/6）、**语义层缺位**（8/9/10/11/12）。
