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

- 2026-12-27 · R10 隔离 Obsidian 1.16.2，构建 72B098C6，CDP 桌面验收。右键 Alpha → ↓ → → 进入延期 1 天，← 返回、Enter 可再入。首次 Esc 回安排日期，第二次关闭主菜单但焦点落 body，未回卡片。子菜单首项按 ↓ 跳至主菜单编辑，按 ↑ 跳至取消任务。主窗外点关闭、resize 收子层。分离窗右键后主窗出菜单，分离窗 resize 和两次 Esc 仍残留。手机真机未验。 工作区证据目录 `.sugar/outputs/verify/r10-menu-72B098C6/`，见 esc.json、keys.json、pop.json。

- 2026-12-27 · R10 修复复测 · 隔离 Obsidian 1.16.2，00B38B6B，桌面 CDP。捕获阶段按当前子层导航，键盘关闭时聚焦触发卡片。主窗 ↓、↑ 循环、←、Enter、Esc 两层分别回安排日期与 Alpha，外点和 resize 通过。分窗键盘与焦点恢复，移动并缩放收子层，但主菜单因动画残留。分窗静态容器补丁已通过卸载测试，待实载。手机返回未验。见 after/esc.json、after/keys.json、after/pop.json、after/cleanup.json、motion.log。 插件开发树证据目录 `artifacts/r10-fix/`，汇总见 REPORT.md。

- 2026-12-27 · R10 补验 · 补构建 A7AB5FE0。分窗开子层、↓ 导航、Esc 回安排日期、再 Esc 回 Alpha，主窗菜单始终 0，分窗节点 1→2→1→0，外点与缩放清理正常。关闭后原菜单两处坐标点击命中卡片文字、随后打开的编辑器行。主窗同样通过导航与关闭测试。见 artifacts/r10-fix/patch 下 pop.json、hit.json、actual-clicks.json、main-menu.json。未验手机返回。

- 2026-12-27 · R10 触控专项 · TSK-229 调整外点后，实载 332A62A3 桌面主窗键盘上下、左右、Enter、两次 Esc 焦点与外点通过；分窗两层可见，缩放收子层、Esc 逐层返回卡片、外点关闭，旧坐标无拦截。CDP 触控外点通过，真机返回仍未验。见插件 artifacts/r10-fix/touch-final 下 esc.json、main-menu.json、pop.json、hit.json、actual-clicks.json、touch.json。
