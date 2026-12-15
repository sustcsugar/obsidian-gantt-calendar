Status: done
Priority: P1
Area: 甘特
Closed: 2026-12-15

# TSK-013 甘特父子任务独立勾选、树形列表与摘要条

## 问题

有下级的行无法勾选。子树达到 100% 时，待验收的父任务也会显示为已勾选。分支只靠缩进和细小箭头识别，筛选隐藏子项后，用户更难判断为什么任务无法操作。

## 证据

以 [一期规格](../plans/2026-12-15-gantt-hierarchy-ux-spec.md) 的 A–E 三层样例在基线 `c6796c3` 复现。

1. 依次点击 A、B、D。A、B 走聚合行禁用分支，只有 D 可以发出完成请求。勾完 D 后，A 的笔记仍为待办，界面却会显示勾选。用 `git show c6796c3:src/gantt/wrappers/svgGanttRenderer.ts` 查看第 971–977 行的禁用条件和第 812 行的勾选态计算。
2. 仅筛「总览」。A 的全量父身份保留，当前可见子行数为零，箭头、计数一起消失。用 `git show c6796c3:src/gantt/adapters/taskDataAdapter.ts` 查看第 196、217–227 行的层级适配，再对照上述渲染器第 895 行的徽标条件。
3. 模拟笔记写入被拒。视图丢弃异步结果，渲染器无法从该回调获知失败。用 `git show c6796c3:src/ui/views/GanttView.tsx` 查看第 155 行的回调，用 `git show c6796c3:src/gantt/handlers/taskUpdateHandler.ts` 查看第 135–138 行的错误处理。

## 验收

- G01–G15 通过，覆盖独立完成、计数和排期、树线、折叠恢复、筛选、关系编辑、撤销、写回失败和增量刷新。
- V01–V06 通过，覆盖日、周、月、年视图双向操作或计数回归、视图筛选隔离和失败恢复。
- 按规格记录主题、键盘、触屏、重启和性能验收结果。类型检查、完整测试与生产构建通过，静态检查无新增问题。

## 关联

- [竞品与现状审查](../archive/report-gantt-hierarchy-ux-review-2026-12-15.md) · [原父子关系方案](../plans/2026-11-27-task-hierarchy.md)
- [TSK-001 写回基准](TSK-001-writeback-base-cached-object.md) · [TSK-002 自定义符号](TSK-002-gantt-writeback-checkbox-symbol.md) · [TSK-003 撤销](TSK-003-undo-content-as-description.md) · [TSK-012 增量插入](TSK-012-gantt-incremental-insertion.md)

## 结果

2026-12-15 已在 `codex/gantt-hierarchy-ux` 实施独立勾选、树形列表、摘要排期、折叠恢复与关系编辑。G01–G15、V01–V06 的视图及分段验证见[验收记录](../archive/report-gantt-hierarchy-ux-validation-2026-12-15.md)。完整 Jest 56 套件 645 例、类型检查和生产构建通过，ESLint 无新增问题。

`done` 记录开发与自动化验证完成。真实 Obsidian 的跨窗口修改、重启、键盘及移动端触屏仍待验收，见 [TSK-017](TSK-017-tree-qa.md)。

## 迁移来源 · 2026-12-15

开发验收完成。桌面与触屏验收见 TSK-017，补充 TSK-014。

> **45** [TSK-013 甘特父子任务重构一期](../tasks/TSK-013-gantt-hierarchy-ux.md) 已在 `codex/gantt-hierarchy-ux` 完成开发及自动化验证。独立勾选和写回、树形列表与摘要条、折叠恢复、关系编辑和撤销已实现。见 [G01–G15、V01–V06 验收记录与截图](../archive/report-gantt-hierarchy-ux-validation-2026-12-15.md)。Jest 56 套件 645 例、类型检查和生产构建通过，ESLint 0 错误、5 条已有警告。Chrome 3000 任务建索引 1.1 ms，勾选 8.7 ms，首次挂载 211.9 ms。真机验收另列。
>
> **I23** \| TSK-013 \| [甘特父子任务独立勾选、树形列表与摘要条](TSK-013-gantt-hierarchy-ux.md) \| done \| P1 \| 甘特 \| [一期规格](../plans/2026-12-15-gantt-hierarchy-ux-spec.md) · [日周月年联动回归与验收记录](../archive/report-gantt-hierarchy-ux-validation-2026-12-15.md) · 真机待验收 · TSK-001 / TSK-002 / TSK-003 / TSK-012 \|
