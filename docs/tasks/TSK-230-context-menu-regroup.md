# TSK-230 右键菜单精简分组并移除完成按钮保留命令语义

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression
Related: TSK-231, TSK-232, TSK-233
SPEC: SPEC-001 R02 · REQ-02/AC-02、REQ-03/AC-03

## 目标与来源

右键菜单精简分组并移除完成按钮保留命令语义

来源 · SPEC-001/002 R01-R06（2026-12-26 主人授权开发 R01–R06）

## 输入与输出

- 输入：`TaskCard.tsx` 现有六组 `menuSections`；`postponeTask` 的 `useTodayAsBase` 参数。
- 输出首层：编辑｜安排日期 ›｜设置优先级 ›｜（项目 ›）｜（层级 ›）｜建笔记 ›｜标记 ›｜取消或恢复｜删除。无「完成」项；虚拟任务仍无菜单。

## 确切改动文件

- `src/ui/components/TaskCard.tsx`：重排 `menuSections`；优先级、安排日期、建笔记、标记状态、项目、层级改为带 `children` 的子菜单项（`TSK-231` 渲染）。安排日期子面板内两组分别加「延期」与「设置截止」标签，继续调用 `postponeTask(..., false)` 与 `postponeTask(..., true)`，只改 `dueDate`。
- `src/i18n/locales/en.json`、`zh.json`：`contextMenu.schedule`、`contextMenu.postponeGroup`、`contextMenu.setDueGroup`、`contextMenu.mark`、`contextMenu.more`。
- `tests/contextMenuSections.test.ts`：新增，断言首层键集合、无 `complete`、子项映射与两组日期命令参数。

## 禁止范围

不改 `src/contextMenu/commands/*` 的实现与日期语义；不改 `projectActions`/`hierarchyActions` 条件与危险操作保护；不改勾选完成逻辑。

## 前置依赖

无（子菜单字段先以可选 `children?: ContextMenuItemDef[]` 声明，TSK-231 负责渲染）。

## 怎样算完成

1. 定向测试通过：首层无完成项；延期/设置截止各 1/3/7 天调用参数正确；项目与层级项按原条件出现。
2. 人工（AC-03）：冻结今天 12-26、任务截止 12-30：延期 1 天→12-31；设置截止明天→12-27；无截止两者→12-27；仅 `dueDate` 变化。卡片勾选仍可完成。

## 进展

- 2026-12-26 · needs-triage → partial · 2026-12-26 已实现：新增 taskMenuSections.buildTaskMenuSections，首层 编辑｜安排日期›｜设置优先级›｜项目›｜层级›｜建笔记›｜标记›｜取消或恢复｜删除，无完成项；延期/设置截止在同一子面板分组标注，仍调用 postponeTask(fromDue) 只改 dueDate。tests/contextMenuSections.test.ts 4/4。待人工：AC-02 命令去向对照、AC-03 冻结日期核对。

- 2026-12-27 · R10 隔离 Obsidian 1.16.2，构建 72B098C6，CDP 桌面验收。首层 9 项无完成，6 个子菜单可达，复选框可完成。冻结渲染器本地 2026-12-26，右键截止 12-30 的两张任务 → 安排日期，点「延期 1 天」写成 12-27（应 12-31），点「延期到明天」写成 12-31（应 12-27）。无截止两者均为 12-27。每次 1 次 modify，开始日不变，标题后的 #abc 被移至标题前。AC-03 失败。 工作区证据目录 `.sugar/outputs/verify/r10-menu-72B098C6/`，见 groups.json、fixture.md、dates.json、date-after.md。

- 2026-12-27 · R10 修复复测 · 隔离 Obsidian 1.16.2，00B38B6B，桌面 CDP。TaskCard 将菜单 fromDue 取反传入命令 fromNow，不改命令。冻结 12-26，原截止 30 日延期 1 天得 31 日、设明天得 27 日，缺截止均 27 日。开始日与时刻保留，延期保留原截止 17:35。设置截止分支按既有命令用当前 12:00，未保留 17:35，待裁定时刻需求。六次悬停无写入、点击各一次，#abc 仍被既有序列化器移到标题前。首层 9 项无完成、六组可达、勾选完成。3/7 天仅测映射。见 red-date.log、after/groups.json、after/dates.json、after/date-after.md。 插件开发树证据目录 `artifacts/r10-fix/`，汇总见 REPORT.md。

- 2026-12-27 · R10 补验 · 命令时刻已按协调者指示确认沿用 fromNow。首版 00B38B6B 冻结 12-26 12:00，原截止 12-30 17:35，延期为 12-31 17:35，设明天为 12-27 12:00，原开始 12-24 10:45 均保留。见 artifacts/r10-fix/after/dates.json。补包只复验菜单，未重复写日期。
