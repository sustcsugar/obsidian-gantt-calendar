# TSK-120 评估大型模块拆分及设置与网络解耦

Status: needs-triage
Priority: unknown
Area: 架构
Verification: unverified
Related: TSK-057, TSK-121

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · 大型模块应拆分并分离设置与网络。
- 观察与依据 · 甘特已抽出 drawBar.ts 和 taskDragController.ts。SyncSettingsBuilder.ts 仍创建请求适配器和飞书引擎。缺少修改频率与联动成本对照。
- 下一步 · 按提交历史分别统计渲染器、设置、同步引擎和 BEM 的共改频率，先界定连接测试的可观察结果再决定拆分。
- 去重 · 与 TSK-057, TSK-121 相关，验收目标独立。

## 目标与来源

评估大型模块拆分及设置与网络解耦

来源 · [report-full-review-2026-12-13 §8 P3](../archive/report-full-review-2026-12-13.md)

## 验收

按变更频率和耦合核对 SVG 渲染器、同步设置、飞书引擎与 BEM。记录已拆部分、剩余职责与测试边界后再决定拆分。

## 进展

- 2026-12-15 登记。

- 2026-12-18 飞书部分纳入 [飞书同步规格](../plans/2026-12-18-feishu-sync-quality-spec.md) FS-03/FS-05，由 TSK-142、TSK-057 交付可重放规划与统一入口。此票继续保留其他模块拆分及共改频率研究，避免重复实施。
