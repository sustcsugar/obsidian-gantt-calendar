# TSK-159 提供单任务格式转换预览与撤销

Status: needs-info
Priority: P2
Area: 格式
Verification: unverified
Depends-On: TSK-157, TSK-158, TSK-161
Related: TSK-104, TSK-105

## 目标与来源

提供单任务格式转换预览与撤销

来源 · [F08 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

取消零写入，纯格式和混合转换后字段、身份、精度、未知内容等价，撤销恢复原文

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [F08 / AC-F08](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/tasks/taskParser、taskSerializer、taskUpdater、taskUndo、任务操作 UI 与 i18n。
- 公开测试入口 · tests/serializer-roundtrip.test.ts、tests/taskUndo.test.ts；转换交互入口。
- 通过条件 · 取消零写入，纯格式和混合转换后字段、身份、精度、未知内容等价，撤销恢复原文。
- 剩余阻塞与解除条件 · Q1/Q2/Q8 及转换交互范围待确认。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
