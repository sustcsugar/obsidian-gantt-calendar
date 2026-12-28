# TSK-227 项目开关切换后各视图卡片即时独立刷新

Status: done
Priority: P1
Area: 视图
Verification: verified
Closed: 2026-12-27
Depends-On: TSK-226
Related: TSK-176, TSK-215
SPEC: SPEC-002 R04 · REQ-02 / AC-02（即时刷新部分）

## 目标与来源

项目开关切换后各视图卡片即时独立刷新

来源 · SPEC-001/002 R01-R06（2026-12-26 主人授权开发 R01–R06）

## 输入与输出

- 输入：设置页切换任一项目开关。
- 输出：日、周、月、任务视图及侧栏任务列表、侧栏每日时间线中已挂载的卡片立即重渲染，无需重开视图；各组互不影响。

## 确切改动文件

- `src/ui/sidebar/TaskListPanel.tsx`、`src/ui/sidebar/DailyTimelinePanel.tsx`：核对 `useMemo([plugin.settings, settingsVersion])` 在 `saveSettings` 后失效；若 `settingsVersion` 不变则改用插件设置订阅或强制刷新。
- `src/managers/SettingsManager.ts` 或 `src/main.ts`：`refreshCalendarViews` 覆盖侧栏（按实际缺口最小改动）。
- `src/ui/views/{DayView,WeekView,MonthView,TaskView}.tsx`：仅在配置对象未随设置重建时调整依赖。
- `tests/cardProjectLiveRefresh.test.ts`：新增。

## 禁止范围

不改卡片渲染结构、不改设置页、不做全量重渲染之外的视图重建；不改移动端 shell。

## 前置依赖

TSK-226。

## 怎样算完成

1. 定向测试：模拟设置变更后，侧栏两面板与主视图拿到的卡片配置 `showProject` 与新设置一致。
2. 人工：按 SPEC-002 视图矩阵逐入口切换，卡片项目名即时出现/隐藏；其余四组保持原值。

## 进展

- 2026-12-26 · needs-triage → partial · 2026-12-26 核对：既有机制已覆盖（saveAndRefreshViews→refreshCalendarViews→bumpSettings；侧栏两面板与日视图依赖 settingsVersion，周/月/任务视图按 key 重挂载），本次无需改代码，补 tests/cardProjectLiveRefresh.test.ts 4/4。待人工：按视图矩阵逐入口切换核对。

- 2026-12-27 · R10 隔离 Obsidian 1.16.2，构建 72B098C6，CDP 桌面验收。日列表/时间线/全天、周时间线/全天、月日格/跨日条、任务、侧栏任务列表和每日时间线，开→关→开均即时映射，其余四键不变。例外：月视图点 12-27 的 +N → 在独立设置窗点击月视图「项目」，已展开列表消失（aria-expanded true→false），应保留并刷新。仅点击设置分组标题不关闭；重开列表后反向切换也关闭。 工作区证据目录 `.sugar/outputs/verify/r10-menu-72B098C6/`，见 matrix.json、more.json、panel.json。

- 2026-12-27 · R10 修复复测 · 隔离 Obsidian 1.16.2，00B38B6B，桌面 CDP。先复现月 +N 浮层重挂载。月视图稳定 key，卡片配置依赖 settingsVersion。原位开关后同节点、aria-expanded 始终 true，项目徽章 4→0→4，实挂载测试另验滚动位置保留。日列表、日周时间线与全天、月日格与跨日条、任务、侧栏两页均双向更新，其余键保持。见 before 与 after 的 panel.json、after/matrix.json、after/more.json。 插件开发树证据目录 `artifacts/r10-fix/`，汇总见 REPORT.md。
