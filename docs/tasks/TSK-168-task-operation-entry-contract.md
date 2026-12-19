# TSK-168 收敛桌面移动甘特命令的任务操作契约

Status: open
Priority: P1
Area: 架构
Verification: needs-regression
Depends-On: TSK-105, TSK-160, TSK-161
Related: TSK-010, TSK-138, TSK-139, TSK-148

## 目标与来源

收敛桌面移动甘特命令的任务操作契约

来源 · [A01 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

四类格式上不同入口同操作产生等价业务属性、原文及冲突结果；保留已有交互

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [A01 / AC-A01](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/tasks 任务操作入口、src/ui 表单/视图、src/contextMenu/commands、甘特写回调用方。
- 公开测试入口 · tests/taskUpdater.test.ts、tests/ganttWriteback.test.ts、tests/calendarHierarchy.test.ts、tests/mobileV3.test.ts；实际业务入口。
- 通过条件 · 四类格式上不同入口同操作产生等价业务属性、原文及冲突结果；保留已有交互。
- 剩余阻塞与解除条件 · 写回与撤销契约前置。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
