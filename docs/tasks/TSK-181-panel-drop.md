# TSK-181 从溢出浮层拖出任务安全改期

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression
Depends-On: TSK-180
Related: TSK-174

## 目标与来源

从溢出浮层拖出任务安全改期

来源 · TSK-174 · A6 · T02

## 验收

取消恢复浮层与滚动，成功时仅目标源行按原规则改期，受限预览和冲突不写入，禁止浮层手动排序

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → open · 拆票完成，尚未实施。等待前置票验收通过并附证据。

## 实施与验证

[规格与验收矩阵](../plans/2026-12-19-calendar-list-spec.md) · A6 · T02

写入范围包括 月浮层拖动生命周期、MonthView 落点及改期测试 及对应自动化测试。

验证入口为拖出真实区间，分别取消和落到新日期。使用隔离合成数据，先记录现状再验证通过条件。将命令、环境、实际结果和未覆盖项回填本页，设备未测须单列。

- 2026-12-19 · open → partial · T02 calendarHierarchy 取消拖动与两端移位、原笔记保护通过。待桌面真实指针拖放与冲突验证。
