# TSK-175 按周连续排布跨日任务并准确显示隐藏数

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression
Related: TSK-174

## 目标与来源

按周连续排布跨日任务并准确显示隐藏数

来源 · TSK-174 · A1 A2 A3 · T01 T08

## 验收

先留旧版重叠证据；19 日被占则 18–20 日整段隐藏且每天各加一，跨周独立，空行填普通项，零行仍有入口，旧上限失效。向浮层提供每日完整实例和隐藏数

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → ready-for-agent · 拆票完成，尚未实施。无前置阻塞。

## 实施与验证

[规格与验收矩阵](../plans/2026-12-19-calendar-list-spec.md) · A1 A2 A3 · T01 T08

写入范围包括 MonthView、week/timelineModel、month-view.css、MonthViewSettingsBuilder、配置类型与默认值 及对应自动化测试。

验证入口为桌面月历缩放并交换横条排序。使用隔离合成数据，先记录现状再验证通过条件。将命令、环境、实际结果和未覆盖项回填本页，设备未测须单列。

- 2026-12-19 · ready-for-agent → partial · T01 timelineModel 与 calendarHierarchy 合成数据通过，整段隐藏、零行与空位复用已覆盖。桌面密集日期入口已见，待多主题四角复测。
