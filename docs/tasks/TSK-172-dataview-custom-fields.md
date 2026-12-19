# TSK-172 读取与映射 Dataview 自定义任务字段

Status: needs-info
Priority: P2
Area: 格式
Verification: unverified
Depends-On: TSK-105, TSK-049
Related: TSK-104

## 目标与来源

读取与映射 Dataview 自定义任务字段

来源 · [E03 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

project、estimated-hours、中文键、YAML 同名字段原文保留；按批准映射、类型、筛选排序正确

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [E03 / AC-E03](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/tasks/taskParser、src/types.ts、任务筛选及设置（批准后）。
- 公开测试入口 · parseSingleTaskLine 与查询入口；tests/taskFieldContract.test.ts 及新增映射测试。
- 通过条件 · project、estimated-hours、中文键、YAML 同名字段原文保留；按批准映射、类型、筛选排序正确。
- 剩余阻塞与解除条件 · Q7 类型、用户映射、页面继承及优先级待确认；原文保真由 TSK-105 基础覆盖。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
