# TSK-210 首页展示项目进度、计划日期和投入统计

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression

## 目标与来源

首页展示项目进度、计划日期和投入统计

来源 · 用户要求首页项目展示与统计、项目起止日期和结项提示

## 验收

按项目统计真实叶子、日期风险、投入趋势，支持在项目内创建任务

## 进展

- 2026-12-23 登记。

- 2026-12-23 · needs-triage → partial · 已实现项目起止日期、项目统计、复盘同期比较与首页结项入口，待真实设备回归。

### 2026-12-23 · 统计口径

- 项目笔记的 gc-project-start、gc-project-due 是可选日期，校验日历日期及先后。首页展示项目、进度和未来七天到期及逾期风险，可进入编辑、创建任务、查看笔记或确认结项。项目进度统计真实未取消的叶子，完成趋势统计有完成日期的真实任务。上期同期和本期均按左闭右开日历区间计算。
- tests/projectInsights.test.ts 检查跨项目父子、活动统计、闰日与月末。Chrome 合成页面覆盖 320、390、820、1280 像素。真实触屏和字体回归仍待确认。

### 2026-12-23 · 全量验证

- npm run verify 的 12 步全部通过，运行编号 e64ff878-4f64-4b56-b287-dc90972cd8f2，Jest 82 套 1056 项，lint 0 错误 59 警告。node scripts/check-evidence.mjs 核对九组性能样本通过。
- 桌面 · Obsidian 1.16.2 合成库展示计划日期与临期标记，从项目卡片创建成功。浏览器截图见本地 artifacts 下的 projects、daily-focus、project-new 各宽度文件。触屏 · 仅有 Chrome 模拟，用户单独验收的 M11 除外。
