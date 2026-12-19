# TSK-105 单字段编辑保留非目标原文

Status: open
Priority: P0
Area: 写回
Verification: reproduced
Depends-On: TSK-103
Related: TSK-001, TSK-002, TSK-003, TSK-103

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · reproduced

- 原判断 · 单字段编辑会重排未改动的片段。
- 观察与依据 · 在 calendarHierarchy.test.ts 的 TSK-002 中把输入和期望的标签均移至标题后，输入为 `- [a] 复核 #发布 🛫 2026-12-16 📅 2026-12-17`，整条右拖一天。实得 `- [a] #发布 复核 🛫 2026-12-17 📅 2026-12-18`。日期正确，标签移到标题前。
- 下一步 · 加入单端点、改挂、解除和重读用例，逐字节比对空格、标签、未知字段、guid 及符号。TSK-002 只要求拖动保留状态。
- 去重 · 与 TSK-001, TSK-002, TSK-003, TSK-103 相关，验收目标独立。

## 目标与来源

单字段编辑保留非目标原文

来源 · [report-task-fields-2026-12-15 §4.3](../archive/report-task-fields-2026-12-15.md)

## 验收

记录字段原文范围。对改挂、重读、解除的全过程逐字节比较非目标片段，包括未知字段、空格、guid 与状态。

## 进展

- 2026-12-15 登记。

- 2026-12-19 · [双格式及任务数据架构规格（草案）](../plans/2026-12-19-task-format-data-architecture-spec.md) W01–W03、F04 衔接本任务，正式拆票前核对验收与待决项。

## 双格式专项实施交接 · 2026-12-19

- 规格与验收 · [W01 W02 W03 / AC-W01、AC-W02、AC-W03](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 专项写入范围 · src/tasks/taskParser、taskUpdater.ts、taskSerializer.ts、taskMetadata.ts（确需时）。
- 公开测试入口 · tests/taskUpdater.test.ts、taskFieldContract.test.ts、calendarHierarchy.test.ts；updateTaskProperties 和关系写回。
- 通过条件 · 字段范围原文切片正确；改期仅改日期，其他标签、空白、CRLF、块 ID、任意未知字段和混合行另一格式的已知字段原样保留；插入删除只动必要分隔。
- 专项前置 · TSK-103。仅约束本节新增验收，原目标与历史证据继续适用。
- 剩余阻塞及解除 · TSK-103 字段契约；原文保护不依赖 Q1 冲突策略或 F04 语义合并。
- 证据 · 专项调查与规格第 2、4 节，新增验收尚未实施，先补行为测试。
