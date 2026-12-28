# TSK-232 子菜单动态三角保护含间隙与方向并有界退出

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression
Depends-On: TSK-231
Related: TSK-113
SPEC: SPEC-001 R02 · REQ-02 / AC-02（斜穿不误切换）

## 目标与来源

子菜单动态三角保护含间隙与方向并有界退出

来源 · SPEC-001/002 R01-R06（2026-12-26 主人授权开发 R01–R06）

## 输入与输出

- 输入：触发项矩形、子面板实际矩形（含翻转方向）、主菜单与子面板间隙、最近指针位置与方向。
- 输出：按实际停靠方向生成安全三角（覆盖触发项到子面板近边的间隙）；指针在三角内时保留当前子面板并抑制相邻项抢占；明确垂直移往相邻项或超时（建议 300ms）后释放。

## 确切改动文件

- `src/ui/components/submenuGeometry.ts`：新增 `buildSafePolygon(trigger, panel, side)` 与 `pointInPolygon`。
- `src/ui/components/useSubmenuHover.ts`：新增 hook，管理打开/保留/关闭延迟与指针方向判定（参考 menu-aim 斜率）。
- `src/ui/components/MenuSections.tsx`：接入 hook。
- `tests/submenuSafePolygon.test.ts`：新增。

## 禁止范围

不改变命令执行时机；不改主菜单位置逻辑；不引入新依赖（不装 floating-ui/radix）。

## 前置依赖

TSK-231。

## 怎样算完成

1. 定向测试：右开与左开两方向下，斜穿路径上的采样点均在多边形内；沿主菜单垂直移动到相邻项中心点在多边形外；超时后状态为关闭。
2. 人工：沿真实翻转方向斜穿到目标，面板保持、数据不变、点击仅执行一次；垂直换项及时切换；停留超时释放。

## 进展

- 2026-12-26 · needs-triage → partial · 2026-12-26 已实现：buildSafePolygon 按实际停靠方向、离开方向与间隙生成安全三角（延伸≤160px），SubmenuItem 以 document pointermove 做保护判定与 300ms 有界退出，相邻项在保护未命中时立即释放。待人工：斜穿、垂直换项、超时释放。

- 2026-12-26 · partial → partial · 2026-12-26 复盘主人反馈（一级行内小幅上下挪动即切换子面板）。复现原因：enter/leave 事件顺序使兄弟行 onMouseEnter 在保护点被清空后直接 80ms 切换；普通项 enter 用进入点判定且零容差导致立即关闭；楔形只从行边缘起算无抖动带；待打开计时返回原行不取消。修复：新增 submenuIntent 纯状态机（容差 8px、容错带 500ms 不续期、候选停留 240ms、明确垂直 90ms、楔形停滞 450ms、水平进展 3px 刷新）与 useSubmenuController 单一轨迹采样；enter/leave 只登记候选，点击与键盘即时，Esc 后抑制悬停重开。真实挂载轨迹回归 tests/submenuHoverTrajectory.test.ts 12 用例（左翻转、贴底上移、上下斜走、越入相邻行 3–8px、跨普通命令、停留、点击、Esc、触屏），全量菜单相关 14 套件 167 用例通过。

- 2026-12-27 · R10 隔离 Obsidian 1.16.2，构建 72B098C6，CDP 桌面验收。主窗 CDP 鼠标左右两向各 6 轨迹。日期与优先级斜穿、越相邻行约 4–6px 上下抖动后入二级均保持，12 条轨迹文件哈希不变、modify 为零。垂直移至相邻中心 120ms 仍在原项，480ms 已换项；停留释放，明确点击 45ms 已切回。日期目标点击各只写一次，日期结果另见 TSK-230。未核实 90ms 快切和实体鼠标手感。 工作区证据目录 `.sugar/outputs/verify/r10-menu-72B098C6/`，见 trajectory.json、switch.json、dates.json。

- 2026-12-27 · R10 修复复测 · 隔离 Obsidian 1.16.2，00B38B6B，桌面 CDP。两向 12 条轨迹斜穿与上下轻微越界保持，无 modify，文件哈希不变。相邻中心超出 14px 恰等于阈值，走普通停留，120ms 原项、480ms 已切，明确点击 45ms 已返回。另移 31px 命中快切，纯状态机 89ms 不切、90ms 切，CDP 实测 99.2 / 114.6ms 含渲染。计时测试并行曾失败两例，原断言串行 12/12，相关 4 套 77/77。未验实体鼠标。见 after/trajectory.json、after/switch.json、after/fast.json、final-targeted.log。 插件开发树证据目录 `artifacts/r10-fix/`，汇总见 REPORT.md。
