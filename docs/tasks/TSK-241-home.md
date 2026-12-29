# TSK-241 七类卡片与筛选联动

Status: partial
Priority: P1
Area: 首页
Verification: needs-regression

## 目标与来源

[五轮确认规格](../plans/SPEC-003.md) · 七类卡片与筛选联动。前置 TSK-240 的公开接口通过定向测试。范围为 home 子组件、随想及任务卡接入。

## 验收

从首页与 tests/homeLayout.test.ts 核对 AC-06、AC-09、AC-10、AC-11、AC-16、AC-17、AC-18、AC-19、AC-20、AC-23、AC-24 的逐项预期。

## 进展

- 2026-12-29 登记。
- 2026-12-29 筛选交集测试先失败再通过。homeView 覆盖多钟共用、隐藏仍计时、无目标明细与查看原文，原浏览器 390、320、1280、820 场景通过。另以 Chrome 合成宿主核对保存失败回退、单卡重试、永久删除确认、任务写回回执、快增入口，详见 SPEC-003。真实提醒、遮蔽与任务写回未做设备验收。
