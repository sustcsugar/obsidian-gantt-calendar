# TSK-164 统一重命名删除与文件刷新发布的生命周期

Status: open
Priority: P1
Area: 数据层
Verification: needs-regression
Depends-On: TSK-153
Related: TSK-012, TSK-115

## 目标与来源

统一重命名删除与文件刷新发布的生命周期

来源 · [D06 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

连续改名、删除叠加慢读与发布失败后无幽灵任务、旧路径或索引残留；重试恢复

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [D06 / AC-D06](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/data-layer/MarkdownDataSource.ts、TaskRepository.ts。
- 公开测试入口 · tests/incrementalMatchesRescan.prop.test.ts、tests/taskRepositoryKeyMigration.test.ts；vault rename/delete/modify。
- 通过条件 · 连续改名、删除叠加慢读与发布失败后无幽灵任务、旧路径或索引残留；重试恢复。
- 剩余阻塞与解除条件 · 生命周期保护完成；先复核旧路径竞态。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
