# TSK-188 验证跨端配色、窗口化与任务操作组合

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression
Depends-On: TSK-176,TSK-181,TSK-185,TSK-186,TSK-187
Related: TSK-174

## 目标与来源

验证跨端配色、窗口化与任务操作组合

来源 · TSK-174 · B1 B2 P1 P2 P3 S1 S2 · T02 T03 T04 T05 T06 T07

## 验收

所有挂载点实时配色，窗口外搜索与周期行准确，触屏长列表无重复，拖动取消与重启分别符合 S2 和 S1，普通样式更新保留状态

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → open · 拆票完成，尚未实施。等待前置票验收通过并附证据。

## 实施与验证

[规格与验收矩阵](../plans/2026-12-19-calendar-list-spec.md) · B1 B2 P1 P2 P3 S1 S2 · T02 T03 T04 T05 T06 T07

写入范围包括 移动库与窗口列表接入、浮层配色挂载、跨端交互回归测试 及对应自动化测试。

验证入口为长列表搜索预览、浮层调色拖动、移动端切换分支。使用隔离合成数据，先记录现状再验证通过条件。将命令、环境、实际结果和未覆盖项回填本页，设备未测须单列。

- 2026-12-19 · open → partial · T02–T07 已集成。calendarHierarchy、mobileWorkspace、ui174 与 Chrome 长列表通过。桌面已验证开合及 Esc，未覆盖真实触屏及连续调色中拖动。
