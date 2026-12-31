# TSK-244 修复 Review CSS 兼容性与主页选择器警告

Status: partial
Priority: P1
Area: UI
Verification: needs-regression

## 目标与来源

修复 Review CSS 兼容性与主页选择器警告

来源 · Review branch

## 验收

源码和产物定向扫描清零，回归任务查询、表格和主页

## 进展

- 2026-12-31 基线 1cce5fd 在源码和 styles.css 各命中 1 条 multicolumn、3 条 css-display-contents、5 条 :has()。使用 Flex 分组、整行宽度的序号定位容器和显式主页状态。新增定向扫描及窄窗、编辑切换回归。Chrome 159 合成表格与明暗主页拖动已测，触屏为模拟，待真机与官方复审。
- 2026-12-31 追加 Review 源码三处。拖动按所属窗口调度与取消，补 pagehide 释放。悬浮节点由锚点文档 body.createDiv 创建并复用。Chrome 159 双窗夹具覆盖拖动完成、取消、焦点切换、卸载和关闭。CSS 阶段完整 verify 通过 1939 个测试，追加后重新构建，7 组 51 项定向测试通过。仓库 ESLint 0.6.0 未复现官网三条，定向语法检查 3 → 0。
