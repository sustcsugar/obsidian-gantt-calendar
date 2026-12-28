# TSK-226 设置卡片显示新增项目列并默认开启可持久化

Status: done
Priority: P1
Area: 视图
Verification: verified
Closed: 2026-12-27
Depends-On: TSK-225
Related: TSK-227, TSK-215
SPEC: SPEC-002 R04 · REQ-02 / AC-02

## 目标与来源

设置卡片显示新增项目列并默认开启可持久化

来源 · SPEC-001/002 R01-R06（2026-12-26 主人授权开发 R01–R06）

## 输入与输出

- 输入：`plugin.settings` 中新增五个布尔键；旧配置缺键。
- 输出：设置页任务卡片显示控制五行各多一个「项目」开关；旧配置缺键时默认 `true` 且其他偏好不变；切换后 `saveSettings` 持久化。

## 确切改动文件

- `src/settings/types.ts`：`taskViewShowProject`、`dayViewShowProject`、`weekViewShowProject`、`monthViewShowProject`、`sidebarShowProject`。
- `src/settings/constants.ts`：五键默认 `true`。
- `src/settings/builders/CardDisplaySettingsBuilder.ts`：`getSharedChips` 追加项目项。
- `src/i18n/locales/en.json`、`zh.json`：`settings.cardDisplay.chips.project`。
- `src/components/TaskCard/TaskCardConfig.ts`：`showProject?: boolean`。
- `src/components/TaskCard/presets/{TaskView,DayView,WeekView,MonthView,SidebarView}.config.ts`：读取对应键，`?? true`。
- `src/ui/components/TaskCard.tsx`：`ProjectBadge` 按 `config.showProject` 渲染。
- `tests/cardProjectSetting.test.ts`：新增。

## 禁止范围

不改设置页其他组、不改 `SettingsManager` 之外的数据格式、不改 `ProjectBadge` 内部归属逻辑；不改 R07 相关内容。

## 前置依赖

TSK-225（短名）。

## 怎样算完成

1. 定向测试：五个预设从缺键旧配置读出 `showProject===true`；显式 `false` 透传到卡片配置。
2. 人工：旧配置启动后五行均有项目开关且为开；逐组关闭仅该组卡片隐藏项目名，其余四组不变；重启后保持。

## 进展

- 2026-12-26 · needs-triage → partial · 2026-12-26 已实现：五键默认 true，设置五行新增项目开关（en/zh），预设与四主视图透传 showProject，TaskCard 按开关渲染。tests/cardProjectSetting.test.ts 3/3。待人工：旧配置与重启持久化核对。

- 2026-12-27 · R10 隔离 Obsidian 1.16.2，构建 72B098C6，CDP 桌面验收。缺五键的旧配置启动，设置 → 视图 → 任务卡片显示控制五行「项目」全开，原 taskViewShowTags=false 保留。逐行切换与磁盘一致，周、任务、侧栏关，日、月开，同一 PID 重载渲染进程后保持。未做整进程冷启动，不计重启通过。 工作区证据目录 `.sugar/outputs/verify/r10-menu-72B098C6/`，见 legacy.json、shots/columns.png、matrix.json、reload.json。

- 2026-12-27 · R10 修复复测 · 隔离 Obsidian 1.16.2，00B38B6B，桌面 CDP。旧配置缺五键，五行全开且 taskViewShowTags=false 保留。22 个矩阵快照设置与磁盘一致。日、月开，周、任务、侧栏关，PID 56328 退出后 PID 56456 冷启，五键、磁盘与设置页一致。见 after/legacy-loaded.json、after/matrix.json、cold/cold.json。 插件开发树证据目录 `artifacts/r10-fix/`，汇总见 REPORT.md。
