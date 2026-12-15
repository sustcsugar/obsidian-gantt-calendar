# TSK-116 核实飞书限流、重试幂等与重入保护

Status: needs-triage
Priority: unknown
Area: 同步
Verification: needs-regression
Related: TSK-056, TSK-066, TSK-117

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 限流或响应丢失可能重复创建。
- 观察与依据 · FeishuProvider.ts 对 5xx 有延时重试，429 会进入 400 以上的错误分支。syncManager.ts 有 isSyncing，旧引擎并发路径未用模拟服务联测。
- 下一步 · 模拟 429、超时、服务端已创建但返回 5xx，再并发手动和自动同步。核对请求数、唯一远端记录和下一轮恢复。
- 去重 · 与 TSK-056, TSK-066, TSK-117 相关，验收目标独立。

## 目标与来源

核实飞书限流、重试幂等与重入保护

来源 · [report-full-review-2026-12-13 §5](../archive/report-full-review-2026-12-13.md)

## 验收

以模拟服务覆盖 429、超时、5xx 后响应丢失与手动自动并发。验证不重复创建，统计批量请求数，避免在真实账号注入故障。

## 进展

- 2026-12-15 登记。
