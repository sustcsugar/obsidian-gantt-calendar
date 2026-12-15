# TSK-001 验证缓存滞后时写回保留文件的完成态和日期

Status: done
Priority: P0
Area: 写回
Closed: 2026-12-15
Aliases: T34
Verification: verified
Related: TSK-002, TSK-119

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · verified

- 原判断 · 写回优先级可能用缓存覆盖完成态或新日期。
- 观察与依据 · calendarHierarchy.test.ts 的 TSK-001 两例通过。缓存为待办、17 日截止，分别直接把文件改成已完成或 19 日截止，暂不发送 modify，调用 updateTaskProperties 写 high。原行保留新值、父引用与标签，邻行未变。重扫后甘特和日视图的勾选与日期一致。
- 下一步 · 保留两项回归，归档前复核验收范围。删除撤销另见 TSK-119。
- 去重 · 与 TSK-002, TSK-119 相关，验收目标独立。

## 历史问题

写回时用缓存里的任务对象当序列化基准，而缓存可能落后于文件。用户在编辑器里把任务勾成 `[x]`、50ms 内又在日历里拖日期，写回会把 `[x]` 改回 `[ ]`。

## 历史证据

- `taskUpdater.ts:258,277`：序列化基准来自传入的 task，不是刚读到的 `lines[idx]`。
- `taskUpdater.ts:246`：行校验只比 `content`/`description`，状态与日期变化不触发重定位。
- 实测：缓存为 todo、文件为 `- [x] 交报告`，写 priority 后得到 `- [ ] 交报告 ⏫`。

## 验收

- 用例：文件 `[x]` + 缓存 todo → 写回后该行仍为 `[x]`。
- 用例：文件日期已改 + 缓存旧日期 → 写回后日期取文件值。

## 关联

- 旧编号 T34
- 写回链路 spec

## 迁移来源 · 2026-12-15

> **140** T34 P0 写回基准改重读行 ← TSK-001：写回前按 `filePath:lineNumber` 重读该行作序列化基准，不再用缓存对象（编辑器里勾成 `[x]` 后 50ms 内拖日期会被改回 `[ ]`）；验收：红测试「缓存落后于文件 → 写回不覆盖」
>
> **I11** \| TSK-001 \| [写回基准用缓存对象，编辑器里的完成态被覆盖](TSK-001-writeback-base-cached-object.md) \| open \| P0 \| 写回 \| TODO T34, 写回链路 spec \|

## 复核前进展

- 2026-12-15 · open → open · 历史定位需重测。taskUpdater.ts 已在文件锁中经 latestTaskInFile 重读再序列化。保留完成态与日期竞态两项专项复验。

## 进展

- 2026-12-15 · open → done · 在 77a197a 执行 npm test -- --runInBand tests/calendarHierarchy.test.ts -t TSK-001，合成笔记两例通过。旧缓存更新优先级保留文件的完成态或新日期，重扫后甘特与日视图一致。删除撤销覆盖外部编辑另见 [TSK-119](TSK-119-write-coverage.md)。
