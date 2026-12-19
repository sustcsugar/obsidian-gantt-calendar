# TSK-158 统一创建与无格式任务的默认写入格式

Status: needs-info
Priority: P1
Area: 格式
Verification: reproduced
Depends-On: TSK-156
Related: TSK-103, TSK-141

## 目标与来源

统一创建与无格式任务的默认写入格式

来源 · [F07 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

相同配置下桌面、移动、飞书和无格式任务首次加字段选择一致；旧笔记格式不迁移

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [F07 / AC-F07](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/settings/types.ts、constants.ts、TaskSettingsBuilder.ts、src/utils/dailyNoteHelper.ts、taskUpdater.ts、MarkdownDataSource.ts、FeishuTaskSync.ts 及 i18n。
- 公开测试入口 · tests/taskUpdater.test.ts、tests/ganttCreateChild.test.ts、tests/feishuSync.test.ts；真实创建与首次改期入口。
- 通过条件 · 相同配置下桌面、移动、飞书和无格式任务首次加字段选择一致；旧笔记格式不迁移。
- 剩余阻塞与解除条件 · Q2 默认值、新增字段策略、旧配置迁移待确认。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
