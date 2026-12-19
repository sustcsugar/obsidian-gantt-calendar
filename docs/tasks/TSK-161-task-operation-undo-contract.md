# TSK-161 完善组合任务操作的提交凭据与安全撤销

Status: needs-info
Priority: P1
Area: 写回
Verification: needs-regression
Depends-On: TSK-105, TSK-155, TSK-160
Related: TSK-003, TSK-034, TSK-139

## 目标与来源

完善组合任务操作的提交凭据与安全撤销

来源 · [W06 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

改期、删除、改挂、周期完成撤销后索引及原文正确；后续无关编辑保留，冲突不误写

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [W06 / AC-W06](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/tasks/taskUndo.ts、taskUpdater.ts、recurringTaskCompleter.ts、taskHierarchyUpdater.ts、表单及命令。
- 公开测试入口 · tests/taskUndo.test.ts、tests/taskUpdater.test.ts；实际撤销服务。
- 通过条件 · 改期、删除、改挂、周期完成撤销后索引及原文正确；后续无关编辑保留，冲突不误写。
- 剩余阻塞与解除条件 · Q8 周期/组合操作撤销范围、部分成功反馈及重做待确认。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
