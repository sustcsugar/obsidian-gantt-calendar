# TSK-155 明确任务身份契约并拒绝无法证明的同名写回

Status: ready-for-agent
Priority: P0
Area: 写回
Verification: reproduced
Related: TSK-001, TSK-005, TSK-012, TSK-068, TSK-141

## 目标与来源

明确任务身份契约并拒绝无法证明的同名写回

来源 · [D07 W05 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

无持久身份的同名删除重建不能凭标题猜测写入；唯一持久身份插行、改名后定位；位置键与 stableId 职责保持一致

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [D07 W05 / AC-D07、AC-W05](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/tasks/taskUpdater.ts、src/data-layer/taskIdentity.ts、MarkdownDataSource.ts、TaskRepository.ts（身份接口确需时）。
- 公开测试入口 · tests/taskUpdater.test.ts、tests/taskIdentity.test.ts、tests/taskRepositoryKeyMigration.test.ts；updateTaskProperties/locateTaskLine。
- 通过条件 · 无持久身份的同名删除重建不能凭标题猜测写入；唯一持久身份插行、改名后定位；位置键与 stableId 职责保持一致。
- 剩余阻塞与解除条件 · 核心保护可先实施；Q5 不自动补 tid，未来持久身份策略待确认。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
