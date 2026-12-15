# TSK-060 修复缓存键分叉

Status: done
Priority: P0
Area: 数据层
Aliases: T19
Closed: 2026-12-13

## 迁移来源 · 2026-12-15

> **131** T19 P0 缓存键分叉（2026-12-13）：`TaskRepository.storeTask()` 写入时把键迁移到任务自身规范 ID 并同步 fileIndex；新增 `tests/taskRepositoryKeyMigration.test.ts`（红：同一任务 2 份 → 绿：1 份，且整文件删除不留幽灵）
