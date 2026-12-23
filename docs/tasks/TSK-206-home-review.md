# TSK-206 Home 视图集成任务复盘、完成记录和年度任务画像

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression

## 目标与来源

Home 视图集成任务复盘、完成记录和年度任务画像

来源 · 用户需要在 Home 视图中统一查看任务统计与年度画像

## 验收

桌面与手机可进入 Home，完成记录可搜索和定位，周期统计与年度画像可下钻且口径一致

## 进展

- 2026-12-23 登记。

- 2026-12-23 · needs-triage → partial · Home 已接入桌面和手机，自动化覆盖统计和记录下钻，待宿主复核。

## 2026-12-23 · 首版验收

- 范围 · 桌面、手机、命令面板与默认视图共用 Home。周月复盘、完成记录、年度任务画像与 [TSK-207](TSK-207-home-pomodoro.md) 共用一页。复盘读取当前任务索引，不写回任务。独立项目管理本轮只讨论用途。
- 口径 · 已完成且未取消的真实任务按完成日期归组，未记录日期单列。按期率只计算可判定的截止日期，未记录同日完成时刻时跳过精确截止时刻。周首日跟随设置，按日历天计算连续天数。多标签分别统计，总数不重复。
- 自动化 · tests/home.test.ts、tests/homeView.test.ts、tests/i18nKeyIntegrity.test.ts 共 10 项通过，覆盖合成 Markdown、闰日、年界、上期同期、虚拟任务、状态、日期精度、来源定位及两个入口。全量证据以 artifacts/verify-full.json 为准。
- 桌面 · Chrome 合成宿主 1280px 浅色、820px 深色通过，人工检查首页布局。触屏 · Chrome 390px 中文与 320px 英文模拟进入、图表明细、搜索、切换视图通过。测试宿主不绘制 Obsidian 图标。真实 Obsidian、系统字体和触摸仍需复核。
