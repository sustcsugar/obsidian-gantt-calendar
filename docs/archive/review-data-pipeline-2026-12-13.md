# 数据链路审查：Pipeline / 写回与缓存 / 调用与交互（2026-12-13）

分支 `perf/100x-data-pipeline`，worktree `.worktrees/perf-100x`。
三路只读子审查的取证汇总，每条标 `[实测]`（脚本计时或计数）/ `[读码]` / `[推算]`；
已有结论见 `report-full-review-2026-12-13.md`，本文只补它没覆盖的链路细节与量化。
性能改动与前后数字见 `perf-100x-2026-12-13.md`。

规模基准（真实库抽样）：2517 个 `.md` / 1054 个含任务 / **7336 条任务行** / 单文件最多 85 条。

---

## 1. 数据流（每跳函数与行号）

```
① 首扫
TaskStore.initialize:152 → MarkdownDataSource.initialize:120 → scanAllFiles:335（批 50，批间 setTimeout(0)）
  → parseFileForScan:454 → metadataCache.getFileCache:464（listItems）→ vault.read:471 → 解析:474
  → allTasks → notifyInitialTasks:157 → TaskRepository.handleSourceChanges:162
    （taskCache Map<"path:line",GCTask> + fileIndex Map<path,Set<id>>；末尾只发一次 tasks:loaded:255）
  → TaskStore:98 失效缓存 + notifyListenersDebounced(75ms/500ms):364 → GCMainView:67 / GCSidebarView:69
  → calendarStore.notifyTasksUpdated:141（去重）→ pruneTagFilters:100

② 单文件 modify（编辑 / 拖拽写回）
vault 'modify':500 → scheduleFileDebounce:249（每文件一个 50ms 定时器，无全局限流）
  → processFileModification:266 → 全文读:418 + 逐行 parseTaskLine:423 拼 listItems（与扫描路径不同源）
  → detectChangesByIds:691（指纹:737 / 行号漂移二次匹配:748-799）→ changeHandler
  → TaskRepository.handleSourceChanges:162 → 逐任务 emit task:updated:214 → TaskStore:111 防抖 75ms
  → 一次 notifyListeners → 各视图各自全量重算

③ 视图投影（每个视图一份，跨视图零共享）
WeekView:62 全库 filter+sort → :67 虚拟实例 → :72 再排一次 → :77 周模型
MonthView:110 同上 → :132 再排 → buildMonthTimelineModel:732（:796/:804 每周边重扫全表）
DayView:76/:84 同上 → 日模型
TaskView:38-66 先按日期窗过滤再排序（唯一已按窗取数的视图）
GanttView:57-84 filter+sort+虚拟(1 年) → :181 tasksSignature:249（全量拼串）→ 全量或增量
```

---

## 2. Pipeline 热点（N=7000 / k≤85 实测）

| 位置 | 成本（实测） | 结论 |
|---|---|---|
| 三视图全库 filter→sort→model→再 sort | 周 12.01ms / 月 7.93ms / 日 5.95ms，排序占 72–90% | **已修**：窗口预筛后 10k 任务 10.01ms → 1.43ms |
| 月模型每周边重扫 anchored/spans | W×N≈3.5 万次判定，模型 3.06ms@5000 | 预筛后已降到亚毫秒；桶化留 T32 |
| 每视图第二次 `sortTasks` | 0.52ms/视图 | **已删** |
| `dueDate` 并列时走 Collator 做二级比较 | 并列 1.96ms vs 唯一 0.37ms | 未改：可用 `(time,line,path)` 数字兜底，5× |
| 甘特增量 `querySelector` | 2.1 万次/刷新 @7000 | **已修**：O(改动)，见性能报告 |
| 指纹计算 | 0.4µs/任务，85 任务 0.09ms，7000 任务 2.8ms | 低收益，不要先做 |
| 逐行 `parseTaskLine` | 0.10µs/行 → 1 万行日记 1ms | 不是热点 |
| 侧栏隐藏面板 | 2.6ms/刷新 | **已修**：懒挂载 |

补充证据（避免白花工）：`generateMonthCalendar` 0.21ms/月；`i18n.t` 0.14µs/次；`repo.getAllTasks` 0.02ms@10k。

**二审查互补结论**：数据层本体不是瓶颈（4000 任务全解析 12–21ms，单文件增量 0.25–0.30ms）。
可感知延迟来自"渲染 + 提交次数 + 甘特全量重建"，不是解析。

---

## 3. 写回与缓存

| 位置 | 类别 | 问题 | 证据 |
|---|---|---|---|
| `taskUpdater.ts:258,277` + `:246` | 正确性 P0 | 序列化基准是**缓存对象**而非刚读到的行；编辑器里已把任务勾完，随后拖日期会把 `[x]` 写回 `[ ]` | [实测] `serializeTask(cached,{priority})` 产出 `- [ ] …` |
| `taskDataAdapter.ts:104-116` | 正确性 P0 | 甘特写回不拷贝 `checkboxSymbol`，自定义状态 `[a]` 被抹平（绕过了本轮上游的保留逻辑） | [实测] |
| `taskUndo.ts:117-123` | 正确性 P1 | 撤销把 `content`（含元数据原文）当描述写回 → 标签/日期重复 | [实测] |
| `MarkdownDataSource.ts:423-429` vs `:464-469` | 正确性 P1 | modify 路径逐行扫、扫描路径用 metadataCache：代码块里的 `- [ ]` 在编辑后"多出一个任务" | [实测] 3 vs 2 |
| `MarkdownDataSource.ts:471→488` | 正确性 P1 | 先 read 后 stat，期间并发写会让缓存记为"新 mtime + 旧内容"，此后扫描恒跳过 | [读码] |
| `taskUpdater.ts:27-30` | 正确性 P1 | 混排行 `📅 2026-12-13 [due:: …]` 的第二个 due 被丢弃 | [实测] |
| `MarkdownDataSource.ts:754-799` | 正确性/性能 | 行号漂移二次匹配只在 ID 集**不相交**时生效；插一行后 k 条任务全部错配重发（k=300 → 299 条 updated） | [实测] |
| `processFileModification:266` | 性能 | 写回后同文件解析 2 次（refreshFile 1 + 50ms 事件 1），入口无 mtime/size 门闩，`pendingFileChecks` 可再叠 1 次 | [读码] 留 T37 |
| `refreshFile` 路径 | 性能 | 一次写回 store 提交 2–3 次，其中 1 次纯浪费 | **已修** → 1 次 |
| `MarkdownDataSource` 无负缓存 | 性能 | 不含任务的文件不写缓存，每次全量扫描重读 | [读码] 留 T33 |
| 跨模块文件锁 | 正确性 | `dailyNoteHelper.ts:270`、`FeishuTaskSync.ts:910` 在 `withFileLock` 之外，read+modify 并发后写覆盖前写 | [读码] |

缓存分层（现状）：

| 层 | 存什么 | 键 | 失效 |
|---|---|---|---|
| L1 `TaskStore` | 任务数组 | 单槽 | 任一 `task:*`、`refreshFile`、`notifyNow` |
| L2 `TaskRepository` | `GCTask` + `fileIndex` | `path:line`（`storeTask` 迁移规范 ID） | deleted / deletedFilePaths / clear |
| L3 `MarkdownDataSource` | taskIds + 指纹 + mtime | 文件路径 | 仅 `scanAllFiles` 的 mtime 命中；modify 路径不走命中 |

---

## 4. 调用与交互

| 位置 | 类型 | 问题 | 成本 |
|---|---|---|---|
| `calendarStore.ts:146` | 重复渲染 | 去重条件 `(数组引用, filePath)`，而 `refreshFile` 传的是 `undefined` → 永不命中 | **已修**（+ 内容级兜底） |
| 4 套写回链（视图/卡片/表单/命令） | 重复取数 | 同一次写盘 2–4 次通知；`TaskStore` 里 `changedFilePath` 无消费者 | **部分修**，剩余命令与表单的 `onRefresh` 仍多一次 |
| `WeekTimelineGrid.tsx:143-148` | 重复渲染 | 落点预览 4 个 state（dropLine/dropPreview/dragOverCol/alldayDragDay），每跨一个 15min 吸附点整网格重渲约 800 元素 | 未修（T21b）：应按 `showGhost:633-645` 的 ref 范式直改样式 |
| `WeekTimelineGrid.tsx:341-356` | 强制布局 | effect 依赖 `model`，每次刷新销毁重建 30s interval，并立刻 `offsetTop` 读布局 | 未修 |
| 5 份 `findTaskById` 线性扫描 + 3 份 `tasks.filter(!cancelled)` | 重复取数 | 每次拖放 O(N) 扫 + 新数组 | 未修：应放一个 `Map<taskId,task>` 到 store/插件级 |
| `SidebarApp.tsx:50-58` | 重复渲染 | 两面板常驻 | **已修**（懒挂载 + 保活） |
| `GanttView.tsx:115,126` | 状态分叉 | 只 bump `updateSeq`，先按旧数据重绘，125ms 后跳一次 | **已修**：改为 `refreshFile(filePath)` |
| `TaskView.tsx:36-92` | 重复取数 | 3 次 filter + 排序后又用内联比较器排一次；`new Date()` 在 memo 内跨零点冻结 | 未修 |
| `Toolbar.tsx:87-92` | 状态分叉 | 手动刷新走 `setTasks`，不 bump `updateSeq` | 未修 |

一次「拖 2 小时同列」的账（改后）：dragover 8 轮整网格渲染（未修）→ drop 1 次写盘 → 1 次 store 提交（改前 2–3）→ 1 次视图投影（10ms→1.4ms @10k）→ 甘特增量 O(改动)（改前 O(N)）。

---

## 5. 建议顺序（正确性优先，其次才是性能）

1. T34 写回基准改重读行（P0，丢数据）
2. T35 甘特写回补 `checkboxSymbol`（P0，丢数据）
3. T36 撤销 `content→description` 反演（P1）
4. T22/T20 已完成的性能项（本轮）
5. T21b 拖拽落点出 state（体感最明显，未修）
6. T31 甘特全量行窗口化（唯一还能拿到 10× 以上单次收益的地方）
7. T37/T33 解析门闩与负缓存（写回/刷新路径的重复 IO）
8. 统一 `findTaskById` / 去重链收敛（代码治理 + 少量性能）
