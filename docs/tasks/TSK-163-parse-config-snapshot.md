# TSK-163 让解析配置切换与仓库快照原子一致

Status: open
Priority: P1
Area: 数据层
Verification: unverified
Depends-On: TSK-153, TSK-156, TSK-162
Related: TSK-048, TSK-115

## 目标与来源

让解析配置切换与仓库快照原子一致

来源 · [D05 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

快速切换筛选、格式与状态映射，扫描失败保留最近成功快照；重试结果与全扫一致

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [D05 / AC-D05](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/TaskStore.ts、src/data-layer/MarkdownDataSource.ts、TaskRepository.ts。
- 公开测试入口 · tests/incrementalMatchesRescan.prop.test.ts、tests/taskStore.whenReadyFailure.test.ts；initialize/updateSettings。
- 通过条件 · 快速切换筛选、格式与状态映射，扫描失败保留最近成功快照；重试结果与全扫一致。
- 剩余阻塞与解除条件 · 前置及合成失败复现。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
