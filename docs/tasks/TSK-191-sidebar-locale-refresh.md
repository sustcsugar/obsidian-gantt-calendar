# TSK-191 侧栏改用 settingsVersion 后切换语言时标签不刷新

Status: needs-triage
Priority: P2
Area: 视图
Related: TSK-176,TSK-110
Verification: reproduced

## 目标与来源

现象：GCSidebarView.refreshSettings 由重挂载改为 bumpSettings 后，SidebarApp 的标签仍用旧语言，直到切换标签页或其他重渲染才更新。原因：DesktopSidebar 只订阅 tasksReady，settingsVersion 变化不触发外壳重渲染，i18n.t 在渲染期求值的结果被保留。期望：设置变更后常驻面板与外壳文案都重新读取，同时保留 B2 的状态。实际：jsdom 探针渲染 SidebarApp → setLanguage('en') + bumpSettings 后标签仍为“任务列表/每日时间线”，强制重渲染后变为 Task List/Daily Timeline。证据：artifacts/174/review 探针记录；2026-12-19 复核。

来源 · TSK-174 审查 · TSK-176 写入范围

## 验收

1) 在侧栏已打开时切换语言，标签与面板文案无需切换标签页即更新；2) 连续调色仍不重挂载，保留滚动、筛选、搜索、折叠与浮层；3) 补一条覆盖语言切换的组件回归。

## 进展

- 2026-12-19 登记。
