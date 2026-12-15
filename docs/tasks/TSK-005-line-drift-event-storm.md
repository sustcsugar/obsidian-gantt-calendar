# TSK-005 减少任务块上方插行产生的更新事件

Status: open
Priority: P1
Area: 数据层
Aliases: T40
Verification: reproduced
Related: TSK-012, TSK-071, TSK-115

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · reproduced

- 原判断 · 任务块上方插行会引发大量更新。
- 观察与依据 · 在 lineDrift.test.ts 的内存文件写 300 行，内容从 `- [ ] task0` 到 `- [ ] task299`。先调用 processFileModification 建基线，清空 onChange 记录，再在首行前插入 heading 并换行。第二次发布 updated 299、created 1、deleted 1。
- 下一步 · 分离行号迁移与内容变化，复测事件预算及路径行号键，确认重扫等价。TSK-012 只看渲染。
- 去重 · 与 TSK-012, TSK-071, TSK-115 相关，验收目标独立。

## 历史问题

任务身份是 `路径:行号`。在任务块上方插一行（周期性任务完成、删除任务）会让下方所有任务换 ID。当前的错位继承只在"旧/新 ID 集不相交"时生效，连续任务块必然相交，于是第一轮按 ID 错配，整块重发。

## 历史证据

- `MarkdownDataSource.ts:754-799` 的二次匹配条件。
- 实测 k=300：`updated=299 + created=1 + deleted=1`。

## 验收

- 用例：在 300 条任务块上方插一行 → `updated` 计数 ≤ 1（或按内容哈希配对后 ≤ 2）。

## 关联

- [缓存键与渲染身份](../agents/development.md)

## 迁移来源 · 2026-12-15

> **145** T40 P1 行号漂移事件风暴 ← TSK-005：一次插行不再让下方 k−1 条任务各发一条更新事件（需与 `taskIdentity` 三处配套改动）
>
> **I15** \| TSK-005 \| [行号漂移让一次插行产生 k−1 条更新事件](TSK-005-line-drift-event-storm.md) \| open \| P1 \| 数据层 \| 旧代理指引 的"任务身份跟行号走"决策（有意保持，改动需三处配套）, TODO T40 \|
