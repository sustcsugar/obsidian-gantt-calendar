# TSK-170 适配 Tasks 圆括号字段并保留高级任务属性

Status: open
Priority: P1
Area: 格式
Verification: unverified
Depends-On: TSK-103, TSK-105
Related: TSK-157

## 目标与来源

适配 Tasks 圆括号字段并保留高级任务属性

来源 · [E01 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

(due:: 2026-12-19) 正确读取，id/dependsOn/onCompletion 与未知字段在无关操作中原样保留，不隐式删除完成任务

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [E01 / AC-E01](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/tasks/taskParser、taskSerializer、taskUpdater；仅语法与保真。
- 公开测试入口 · tests/step3.test.ts、tests/step4.test.ts、tests/serializer-roundtrip.test.ts、tests/taskUpdater.test.ts；解析与编辑。
- 通过条件 · (due:: 2026-12-19) 正确读取，id/dependsOn/onCompletion 与未知字段在无关操作中原样保留，不隐式删除完成任务。
- 剩余阻塞与解除条件 · 字段契约及无损写回；onCompletion 行为扩展不在本票。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
