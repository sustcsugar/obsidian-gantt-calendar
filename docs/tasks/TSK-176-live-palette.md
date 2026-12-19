# TSK-176 让两页侧栏与现有主视图实时响应状态配色

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression
Related: TSK-174

## 目标与来源

让两页侧栏与现有主视图实时响应状态配色

来源 · TSK-174 · B1 B2 · T03

## 验收

先记录旧版状态切换前后差异；下一帧更新背景和文字，返回隐藏页首帧正确，自定义状态重启保留，编辑草稿及滚动不丢，缓存和同步重配次数不增加

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → ready-for-agent · 拆票完成，尚未实施。无前置阻塞。

## 实施与验证

[规格与验收矩阵](../plans/2026-12-19-calendar-list-spec.md) · B1 B2 · T03

写入范围包括 TaskStatusCard、TaskCard、SidebarApp、主视图和移动端挂载点、main.ts 设置保存及主题样式 及对应自动化测试。

验证入口为两侧栏页先后打开，白改灰并切换明暗主题。使用隔离合成数据，先记录现状再验证通过条件。将命令、环境、实际结果和未覆盖项回填本页，设备未测须单列。

- 2026-12-19 · ready-for-agent → partial · T03 ui174 和 calendarHierarchy 覆盖原地改色、主题及两个常驻页切换复选框。修复无文档宿主启动回归。待桌面调色落盘与重启实测。

- 2026-12-19 · partial → partial · 隔离桌面 Obsidian 中调用配色保存后，已打开浮层卡片即时显示 rgb(119,136,153)，设置文件含对应颜色值。两个侧栏页的组件回归通过。待真机与重启。
