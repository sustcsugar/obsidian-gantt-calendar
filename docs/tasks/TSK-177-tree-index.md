# TSK-177 跨文件聚合真实任务并验证甘特行为等价

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression
Related: TSK-174

## 目标与来源

跨文件聚合真实任务并验证甘特行为等价

来源 · TSK-174 · P1 C7 · T05 T08

## 验收

同一缓存版本共享索引及完整进度，状态和关系变化与全量重算一致，重复、自引和环不吞行，甘特筛选提升规则不变，切换折叠不重建索引

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → ready-for-agent · 拆票完成，尚未实施。无前置阻塞。

## 实施与验证

[规格与验收矩阵](../plans/2026-12-19-calendar-list-spec.md) · P1 C7 · T05 T08

写入范围包括 tasks/hierarchy、任务缓存发布入口、gantt/adapters 及层级测试 及对应自动化测试。

验证入口为甘特打开多文件合成项目，完成叶子、改挂和删除父项。使用隔离合成数据，先记录现状再验证通过条件。将命令、环境、实际结果和未覆盖项回填本页，设备未测须单列。

- 2026-12-19 · ready-for-agent → partial · T05/T08 共享 calendarStore.hierarchy，listProjection 与甘特回归覆盖跨文件、完整统计和异常关系。万行结果见 189。
