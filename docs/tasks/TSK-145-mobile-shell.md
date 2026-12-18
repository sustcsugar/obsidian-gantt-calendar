# TSK-145 移动端 V3 隔离入口和极简任务侧栏

Status: partial
Priority: P1
Area: 移动端
Verification: needs-regression

## 目标与来源

移动端 V3 隔离入口和极简任务侧栏

来源 · V3 设计定稿

## 验收

独立日期、五分钟复位、任务行和主视图定位，窄桌面保持原样

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → partial · 已接入移动入口与独立日期侧栏，待设备验收。

- 2026-12-19 · partial → partial · 2026-12-19 · 合成组件测试验证侧栏切日不改主视图，五分钟及跨日复位边界通过。Chrome 模拟桌面 1140px 依次打开六视图，360px 仍为桌面入口。待 Obsidian 原生右侧栏显隐和手势验收。
