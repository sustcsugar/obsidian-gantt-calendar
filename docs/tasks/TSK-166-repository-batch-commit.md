# TSK-166 批量变更提交完整仓库快照后再通知消费者

Status: open
Priority: P1
Area: 数据层
Verification: unverified
Depends-On: TSK-155, TSK-164
Related: TSK-005, TSK-010, TSK-106

## 目标与来源

批量变更提交完整仓库快照后再通知消费者

来源 · [D10 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

批量新增、迁移、删除期间消费者观察一致集合及索引，事件语义保留；不把中间快照当作完成

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [D10 / AC-D10](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/data-layer/TaskRepository.ts、EventBus.ts、MarkdownDataSource.ts、src/TaskStore.ts、calendarStore.ts（确需时）。
- 公开测试入口 · tests/taskRepositoryKeyMigration.test.ts、tests/taskRepositoryInitialLoad.test.ts、tests/eventStorm.test.ts；onChange订阅。
- 通过条件 · 批量新增、迁移、删除期间消费者观察一致集合及索引，事件语义保留；不把中间快照当作完成。
- 剩余阻塞与解除条件 · 身份与文件生命周期前置，先复现消费者观察中间状态。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
