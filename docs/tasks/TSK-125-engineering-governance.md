# TSK-125 完善任务并发保护、文档归档与验证证据

Status: ready-for-agent
Priority: P0
Area: 工程

## 目标与来源

按四阶段实施十二项改进，优先解决并发丢记录和历史缺陷误判。

来源 · 2026-12-15 工程复盘与用户确认的测试边界

## 验收

按规格逐项记录 01 至 12 的验收证据，保留未通过与未运行项，关联 TSK-124 核验远端产物。

## 进展

- 2026-12-15 登记。

- 2026-12-15 · needs-triage → ready-for-agent · 已发布[四阶段实施规格](../plans/2026-12-15-engineering-governance-spec.md)。已确认隔离仓库真实 CLI、既有行为测试及 GitHub Actions 实际产物三个边界。首项先复现并发创建撞号与追加丢失。

- 2026-12-15 · ready-for-agent → ready-for-agent · 规格核对通过，七节、30 条用户故事、12 项验收及 65 项基线均已对账。本地 verify 十步通过。尚未实施，桌面、触屏与远端 CI 本轮未运行。
