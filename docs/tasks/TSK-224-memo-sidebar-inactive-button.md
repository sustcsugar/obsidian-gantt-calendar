# TSK-224 桌面侧边栏随想按钮在未选中时仍显示黑底

Status: done
Priority: unknown
Area: 视图
Verification: verified
Closed: 2026-12-27
Related: TSK-215

## 目标与来源

桌面侧边栏随想按钮在未选中时仍显示黑底

来源 · R05 用户反馈（2026-12-26）

## 复现与证据

类型 · Bug。来源为用户报告，桌面宿主版本与主题未提供，尚未复现。

1. 用隔离体验库在桌面打开插件侧边栏。
2. 选中任务列表或每日时间线，将指针移开并观察未选中的随想按钮。
3. 切到随想，再来回切换三项，对照各按钮的普通底色和激活底色。

报告现象为随想按钮在未选中时仍为黑底。预期它使用与同组其他未选中按钮一致的底色。与 [TSK-217](TSK-217-memo-sidebar-wheel.md) 的侧栏滚动缺陷分别验收。

## 验收

未选中的随想、任务列表和每日时间线按钮使用一致的未选中底色，仅当前选中的按钮使用激活底色。验证浅色、深色主题的默认、悬停和键盘焦点。

## 进展

- 2026-12-26 登记。待在桌面复现，核对浅色和深色主题、鼠标移入移出及 Tab 焦点。轮换选中三项，始终只有当前项使用激活底色，焦点提示清晰。
- 2026-12-26 作为 SPEC-002 R05 实施单元复用本票。输入：`SidebarApp.tsx` 三个 `.gc-sidebar__tab-btn`。输出：未选中随想按钮与同组未选中按钮同底色，仅 `--active` 用激活底色。改动文件：`src/styles/components/sidebar.css`、必要时 `src/styles/components/toolbar.css` 第 762 行覆盖段；禁止改 `MemoView` 与按钮结构。前置：无。验收同上节，补浅/深主题桌面截图核对。

- 2026-12-26 · needs-triage → partial · 2026-12-26 R05 已实现：sidebar.css 新增 .gc-sidebar__tab-bar button.gc-sidebar__tab-btn 规则，未选中透明、悬停/激活沿用同组底色。tests/sidebarMemoTabBackground.test.ts 1/1。待人工：浅/深主题桌面截图核对。

- 2026-12-27 · R10 隔离 Obsidian 1.16.2，构建 72B098C6，CDP 桌面验收。浅、深主题轮换任务列表、每日时间线和随想，移出后两项均透明，只有选中项用激活色。三项均抽查悬停，Tab 和 Shift+Tab 到随想时有 2px 轮廓。未复现随想黑底。另两项为 div，Tab 跳过，不据此宣称全组键盘可达。 工作区证据目录 `.sugar/outputs/verify/r10-menu-72B098C6/`，见 theme.json、shots/{moonstone,obsidian}-*.png。
