# TSK-186 在移动任务库提供触控树形操作

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression
Depends-On: TSK-184
Related: TSK-174

## 目标与来源

在移动任务库提供触控树形操作

来源 · TSK-174 · M2 C1 C2 C3 C5 C6 C7 S1 S2 P3 · T07 T05

## 验收

操作不串触，热区尽量 44px，长按可查看路径及递归操作，进度数字优先，缩进受限，重启恢复偏好，减少动态效果生效

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → open · 拆票完成，尚未实施。等待前置票验收通过并附证据。

## 实施与验证

[规格与验收矩阵](../plans/2026-12-19-calendar-list-spec.md) · M2 C1 C2 C3 C5 C6 C7 S1 S2 P3 · T07 T05

写入范围包括 MobileLibrary、TaskRows、移动菜单及样式 及对应自动化测试。

验证入口为手机横竖屏搜索、点箭头、勾选、编辑、长按及批量开合。使用隔离合成数据，先记录现状再验证通过条件。将命令、环境、实际结果和未覆盖项回填本页，设备未测须单列。

- 2026-12-19 · open → partial · T07 mobileWorkspace 覆盖移动任务库折叠、长按菜单、排序恢复。尚无手机实测证据。
