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
