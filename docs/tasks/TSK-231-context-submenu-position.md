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
