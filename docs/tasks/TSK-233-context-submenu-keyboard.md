# TSK-233 子菜单键盘 Esc 逐层焦点与外点分窗移动兼容

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression
Depends-On: TSK-231
Related: TSK-232, TSK-113
SPEC: SPEC-001 R02 · REQ-02 / AC-02（键盘与关闭）

## 目标与来源

子菜单键盘 Esc 逐层焦点与外点分窗移动兼容

来源 · SPEC-001/002 R01-R06（2026-12-26 主人授权开发 R01–R06）

## 输入与输出

- 输入：键盘 Enter/→/←/↑/↓/Esc、点击菜单与子面板外部、弹出时窗口移动或缩放、触屏返回。
- 输出：Enter 或 → 打开子面板并聚焦首项；← 返回父项；Esc 先关子面板并把焦点归还触发项，再按 Esc 关主菜单并返回卡片；外点一次关闭全部；窗口 resize/移动时子面板跟随或整体关闭；手机端返回按钮/外点关闭二级。

## 确切改动文件

- `src/ui/components/MenuSections.tsx`：roving `tabIndex`、方向键与 Esc 处理。
- `src/ui/components/ContextMenu.tsx`：关闭时 `requestAnimationFrame` 聚焦卡片触发元素；`useMenuDismiss` 覆盖子面板；监听 `resize`/`scroll` 关闭。
- `src/ui/components/useMenuDismiss.ts`：仅在需要时扩展。
- `tests/submenuKeyboard.test.ts`：新增（jsdom 键盘事件序列）。

## 禁止范围

不改长按手势阈值；不改主菜单位置算法；不改命令。

## 前置依赖

TSK-231。

## 怎样算完成

1. 定向测试：Esc 序列只关子面板且焦点在触发项；第二次 Esc 关主菜单且焦点回卡片；外点关闭；resize 关闭。
2. 人工：桌面分窗拖动与缩放无残留面板；手机点击进入二级后可返回，无叠层残留。

## 进展

- 2026-12-26 · needs-triage → partial · 2026-12-26 已实现：Enter/→/空格打开并聚焦首项，←/Esc 关子面板并归还焦点；useMenuDismiss 把 Esc 委托给打开的子菜单、外点排除子面板；resize/scroll 关闭子面板；ContextMenuTrigger 关闭后焦点回卡片。tests/submenuKeyboard.test.ts 3/3。待人工：分窗拖动与手机返回。
