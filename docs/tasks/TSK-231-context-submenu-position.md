# TSK-231 安排日期与设置优先级悬停子面板右开翻转避让

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression
Depends-On: TSK-230
Related: TSK-113, TSK-232, TSK-233
SPEC: SPEC-001 R02 · REQ-02 / AC-02

## 目标与来源

安排日期与设置优先级悬停子面板右开翻转避让

来源 · SPEC-001/002 R01-R06（2026-12-26 主人授权开发 R01–R06）

## 输入与输出

- 输入：带 `children` 的菜单项，鼠标悬停（桌面）或点击（触屏）。
- 输出：子面板默认在触发项右侧；按测量尺寸，右侧越界则左开，上下越界则偏移，内容可滚动。悬停与打开均不写入，点击才执行。

## 确切改动文件

- `src/ui/components/MenuSections.tsx`：渲染 `children` 项为 `aria-haspopup="menu"` + 展开图标；悬停延迟打开。
- `src/ui/components/ContextMenu.tsx`：子面板 portal、测量与翻转（可复用 `useLayoutEffect` 避让模式）；`menuRef` 包含子面板以支持外点判定。
- `src/ui/components/submenuGeometry.ts`：新增纯函数 `placeSubmenu(triggerRect, panelSize, viewport, gap)` 返回 `{side:'right'|'left', x, y}`。
- `src/styles/components/react-base.css`：子面板样式与最大高度滚动。
- `tests/submenuGeometry.test.ts`：新增。

## 禁止范围

不改手机底部面板（触屏在面板内以内联展开或二级面板，按最小改动）；不改 `DropdownMenu`；不改命令。

## 前置依赖

TSK-230。

## 怎样算完成

1. 定向测试：右缘触发返回 `left`；底缘返回上移 y；窄窗两侧都不足时取较宽侧并夹在边距内。
2. 人工：正常右开、右缘翻转、窄窗、缩放、分窗定位均可见可点；触屏点击打开并可返回。

## 进展

- 2026-12-26 · needs-triage → partial · 2026-12-26 已实现：submenuGeometry.placeSubmenu 右开→右缘翻转→上下偏移，SubmenuItem 以 portal 渲染子面板，触屏内联展开。tests/submenuGeometry.test.ts 7/7（含 TSK-232）。待人工：右缘翻转、窄窗、缩放、分窗。

- 2026-12-27 · R10 隔离 Obsidian 1.16.2，构建 72B098C6，CDP 桌面验收。主窗默认右开、右缘左开，510×480 窄窗及 125% 缩放可见。将任务视图移到新窗口 → 右键 Alpha，菜单却出现在主窗；主窗悬停安排日期后两层均在主窗，分离窗无菜单。手机返回未验。 工作区证据目录 `.sugar/outputs/verify/r10-menu-72B098C6/`，见 keys.json、trajectory.json、pop.json、shots/pop-open-{main,popup}.png。

- 2026-12-27 · R10 修复复测 · 隔离 Obsidian 1.16.2，00B38B6B，桌面 CDP。先复现分窗右键跑到主窗。两层 portal、定位、指针、定时器与清理改用所属窗口。主窗右开、左翻、窄窗、125% 缩放通过。分窗两层位置正确，但 Motion 时间轴约 −206 秒导致入场透明和退场残留，见 after/keys.json、after/pop.json、after/cleanup.json。分窗桌面改为静态容器，DOM 卸载红转绿，motion.log 14/14。补丁待实载，手机返回未验。 插件开发树证据目录 `artifacts/r10-fix/`，汇总见 REPORT.md。

- 2026-12-27 · R10 补验 · 补构建 A7AB5FE0，独立 userData 实载一致。分窗主层及子层均 opacity=1、可见且各行中心命中，主窗无误挂。点优先级再点最高仅 Alpha 行增加 🔺，移动缩放收子层，外点无残留。主窗另测悬停、点击、键盘与外点正常。见 artifacts/r10-fix/patch 下 preflight.json、pop.json、hit.json、actual-clicks.json、main-menu.json。未验手机。
