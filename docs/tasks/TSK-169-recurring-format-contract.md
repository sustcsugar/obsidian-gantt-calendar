# TSK-169 统一双格式周期完成与下一实例继承契约

Status: needs-info
Priority: P1
Area: 周期
Verification: needs-regression
Depends-On: TSK-105, TSK-160
Related: TSK-134, TSK-139

## 目标与来源

统一双格式周期完成与下一实例继承契约

来源 · [A04 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

每日、周、月末、when done 和结束条件两种格式下一实例数、日期精度、身份一致；清旧 tid/guid

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [A04 / AC-A04](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/tasks/recurringTaskCompleter.ts、recurrenceCalculator.ts、taskUpdater.ts。
- 公开测试入口 · tests/recurrenceCalculator.test.ts、tests/taskUpdater.test.ts；completeRecurringTask。
- 通过条件 · 每日、周、月末、when done 和结束条件两种格式下一实例数、日期精度、身份一致；清旧 tid/guid。
- 剩余阻塞与解除条件 · Q5 外部 ID、依赖及自定义字段继承待确认；已有周期规则仍可先回归。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
