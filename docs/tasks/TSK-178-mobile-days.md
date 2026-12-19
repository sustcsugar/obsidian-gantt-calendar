# TSK-178 在移动月历选中日期查看完整跨日任务

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression
Related: TSK-174

## 目标与来源

在移动月历选中日期查看完整跨日任务

来源 · TSK-174 · M1 · T07

## 验收

先核对已有 V3 能力，仅补缺口；指示器与下方列表日期一致，覆盖项仅一次，无桌面浮层，侧栏日程仍按时间

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → ready-for-agent · 拆票完成，尚未实施。无前置阻塞。

## 实施与验证

[规格与验收矩阵](../plans/2026-12-19-calendar-list-spec.md) · M1 · T07

写入范围包括 MobileAgenda、MobileWorkspace、TaskRows、mobile/model 及对应自动化测试。

验证入口为手机月历选择三日区间中间日，滑动并收展。使用隔离合成数据，先记录现状再验证通过条件。将命令、环境、实际结果和未覆盖项回填本页，设备未测须单列。

- 2026-12-19 · ready-for-agent → partial · T07 mobileV3、mobileWorkspace 合成区间中间日及月历计数通过。待手机滑动、横竖屏。
