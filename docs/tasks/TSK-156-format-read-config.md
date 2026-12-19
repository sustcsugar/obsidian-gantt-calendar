# TSK-156 隔离读取配置并保留未启用格式的字段

Status: needs-info
Priority: P1
Area: 解析
Verification: reproduced
Depends-On: TSK-103
Related: TSK-105

## 目标与来源

隔离读取配置并保留未启用格式的字段

来源 · [F03 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

仅 Tasks 读取 [due:: 2026-12-20] 时不参与排期；改标签后原文仍在，切回双格式恢复 due

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [F03 / AC-F03](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/tasks/taskParser/main.ts、step3.ts、utils.ts、设置与写回适配（确需时）。
- 公开测试入口 · tests/taskFieldContract.test.ts、tests/taskUpdater.test.ts；parseSingleTaskLine/updateTaskProperties。
- 通过条件 · 仅 Tasks 读取 [due:: 2026-12-20] 时不参与排期；改标签后原文仍在，切回双格式恢复 due。
- 剩余阻塞与解除条件 · Q4 标题显示规则待确认；原文保留先由 TSK-105 验证。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
