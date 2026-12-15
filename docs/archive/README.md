# 历史资料

[返回现行导航](../README.md) · [当前任务](../../TODO.md) · [已关闭任务](../tasks/README.md)

这里保留当时的设计、审查结论和操作记录。确认现状时请核对任务详情、代码和测试。历史命令及授权仅适用于原会话。

## 按日期和任务

- 2026-12-15 的[方案时间线](timeline-2026-12-15.md#方案时间线)按原稿日期排列，另列入库日期。查审查结论可跳到[报告复审](timeline-2026-12-15.md#顶层报告复审--2026-12-15)或[缺陷复核](timeline-2026-12-15.md#重点缺陷复核)。
- 按 TSK 编号查[基线任务逐项对照](timeline-2026-12-15.md#任务详情逐项对照)。新增任务、复验与后续决定从[任务流程](../agents/task-tracker.md#查询与分诊)查找。

## 按类型

| 类型 | 示例 |
|---|---|
| 设计和研究 | [同步算法](feishu-sync-algorithm.md) · [甘特交互研究](report-gantt-hierarchy-ux-review-2026-12-15.md) |
| 审查和分析 | [代码审查](code-review/) · [性能实测](perf-100x-2026-12-13.md) · [数据链路](review-data-pipeline-2026-12-13.md) |
| 实现与验收 | [甘特引擎](report-gantt-engine-2026-12-15.md) · [字段格式](report-task-fields-2026-12-15.md) · [工程验收](report-project-2026-12-15.md) |

完整目录用 `node scripts/docs.mjs inventory` 获取。以下示例查找与某项任务相关的归档，按时间线日期或文件日期排序。按类型查找时将条件换为 `d.type === "report"` 等。旧稿的推断值标为 inferred，日期不明保留 unknown。

```sh
node scripts/docs.mjs inventory | node -e '
const { documents } = JSON.parse(require("node:fs").readFileSync(0, "utf8"))
for (const d of documents.filter(d => d.status === "archived" && d.tasks?.includes("TSK-065"))
    .map(d => [d.timelineDate ?? d.created, d.type, d.file]).sort()) console.log(...d)'
```

## 后续归档

[归档命令](../agents/documentation.md#变更状态和归档)在此追加新条目。历史快照保留原有结论。
