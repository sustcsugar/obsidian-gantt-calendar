# TSK-092 测量侧栏隐藏面板重算

Status: needs-triage
Priority: unknown
Area: 性能
Verification: needs-regression
Related: TSK-049

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 已访问的隐藏面板仍随任务变化重算。
- 观察与依据 · SidebarApp.tsx 按 mountedTabs 保留已打开的列表和时间线。挂载状态不能证明隐藏时发生重算。
- 下一步 · 对照从未打开、打开后隐藏、当前可见三组，修改同一任务并采集各面板的提交数及耗时。
- 去重 · 与 TSK-049 相关，验收目标独立。

## 迁移来源 · 2026-12-15

> **I30** - `SidebarApp` 已懒挂载，但首次进入后的隐藏面板仍会随刷新重算（可再压）。
