# TSK-160 统一表单及直接改期的字段并发校验

Status: open
Priority: P0
Area: 写回
Verification: needs-regression
Depends-On: TSK-105, TSK-155
Related: TSK-001, TSK-139, TSK-141

## 目标与来源

统一表单及直接改期的字段并发校验

来源 · [W04 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

提交前外部改无关字段被保留，同目标冲突拒绝或明确重试，响应丢失不会重复提交

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [W04 / AC-W04](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/tasks/taskUpdater.ts、现有表单、甘特、日周月、命令及飞书写回调用方（确需时）。
- 公开测试入口 · tests/taskUpdater.test.ts、tests/ganttWriteback.test.ts、tests/feishuSync.test.ts；updateTaskProperties。
- 通过条件 · 提交前外部改无关字段被保留，同目标冲突拒绝或明确重试，响应丢失不会重复提交。
- 剩余阻塞与解除条件 · 前置完成后先核对不同入口的冲突语义与现有通过保护。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
