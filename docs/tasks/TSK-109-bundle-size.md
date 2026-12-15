# TSK-109 为生产构建增加体积回归检查

Status: needs-triage
Priority: unknown
Area: 工程
Verification: unverified
Related: TSK-076, TSK-125

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · 构建体积需要回归门槛。
- 观察与依据 · esbuild.config.mjs 和验证步骤未见基于 metafile 的体积判断。无同一生产配置下的体积样本或预算。
- 下一步 · 记录压缩前后总体积与 motion 贡献，先确定统计口径和阈值，再用超限产物验证退出码。
- 去重 · 与 TSK-076, TSK-125 相关，验收目标独立。

## 目标与来源

为生产构建增加体积回归检查

来源 · [report-full-review-2026-12-13 §8.15](../archive/report-full-review-2026-12-13.md)

## 验收

现有 verify 未检查 metafile。记录基线及 motion 贡献，比较保留与替换成本，确认预算后用超限样本验证失败。

## 进展

- 2026-12-15 登记。
