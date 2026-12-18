# TSK-138 创建和编辑任务共用紧凑日期时间与连续选区

Status: partial
Priority: P1
Area: UI
Verification: needs-regression

## 目标与来源

创建和编辑任务共用紧凑日期时间与连续选区

来源 · V6 交互确认

## 验收

连续选区、精度、计划日期隔离和取消通过回归，桌面与触屏验收

## 进展

- 2026-12-18 登记。

- 2026-12-18 · needs-triage → partial · 已接入创建与编辑表单，选区逻辑测试通过，待完整验证与真机验收。

- 2026-12-18 · partial → partial · 基于 39d0a43 的工作区。Git Bash 全量 npm run verify 通过，63 套 809 项单测通过，check-evidence 核对九组样本通过。新增测试覆盖连续选区、同日、精度、Esc 与确认。Chrome 模拟宿主实测桌面及 360px 触屏布局，选区、滚轮、计划日期隔离通过。尚需 Obsidian 桌面与移动真机验证键盘、触摸惯性、主题和保存重开，暂不归档。
