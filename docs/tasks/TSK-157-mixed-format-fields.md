# TSK-157 合并互补双格式字段并保护冲突原文

Status: needs-info
Priority: P0
Area: 解析
Verification: reproduced
Depends-On: TSK-103, TSK-104, TSK-105
Related: TSK-156

## 目标与来源

合并互补双格式字段并保护冲突原文

来源 · [F04 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

混合 ⏫ [due:: 2026-12-19] 两属性可读，各自改期或优先级只改目标，冲突字段按诊断保真

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [F04 / AC-F04](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/tasks/taskParser/main.ts、step4.ts、taskUpdater.ts、taskSerializer.ts、types.ts（确需时）。
- 公开测试入口 · tests/taskFieldContract.test.ts、tests/taskUpdater.test.ts；parseSingleTaskLine/updateTaskProperties。
- 通过条件 · 混合 ⏫ [due:: 2026-12-19] 两属性可读，各自改期或优先级只改目标，冲突字段按诊断保真。
- 剩余阻塞与解除条件 · Q1 冲突参与排期及解决策略待确认；安全保真由 TSK-105 先交付。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
