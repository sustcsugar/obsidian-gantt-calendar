# TSK-124 核验远端 Verify 并校准 Linux 甘特性能预算

Status: needs-triage
Priority: unknown
Area: 性能
Verification: needs-regression
Related: TSK-125

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · Ubuntu 性能预算缺远端校准。
- 观察与依据 · verify.yml 已安排验证与证据留存。本轮无同一提交的 Ubuntu 运行链接、浏览器环境和多轮数据，本地 Jest 无法支撑阈值变更。
- 下一步 · 复用 TSK-125 的真实运行链接，核对 Node、Chrome、CPU 和三档原始样本，在相同环境重跑后给出校准依据。本项不负责产物发布机制。
- 去重 · 与 TSK-125 相关，验收目标独立。

## 目标与来源

核验远端 Verify 并校准 Linux 甘特性能预算

来源 · [工程验收](../archive/report-project-2026-12-15.md)

## 验收

记录同一提交的 Ubuntu CI 运行链接、Node 和 Chrome 版本，比较多轮三档数据与现有跨机阈值，给出保留或调整依据。

## 进展

- 2026-12-15 登记。

- 2026-12-25 · 主线 [Verify](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/runs/51586826263) 在 e10b372 成功。此记录提供运行入口，仍缺同一提交的 Ubuntu 多轮数据、环境版本、三档比较与阈值依据。
